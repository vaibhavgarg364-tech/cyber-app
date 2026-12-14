import concurrent.futures
from enum import Enum
import json
import re
import time
import traceback
import logging
from typing import Dict, List, Literal, Optional, Tuple

from google import genai
from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

logger = logging.getLogger("veyron-backend")

from config import firebase_store, settings
from routes.chatbot_registry import (
    STAGE_COMPROMISE,
    STAGE_CONFIRMED_INCIDENT,
    STAGE_DESCRIPTIONS,
    STAGE_POTENTIAL_EXPOSURE,
    STAGE_PREVENTION,
    STAGE_UNCLEAR,
    VEYRON_FEATURES,
    _detect_topic_signals,
    assess_incident_context,
    build_prompt_feature_catalog,
    select_recommended_actions,
)
from routes.utils import CRISIS_RESPONSE_EN, CRISIS_RESPONSE_HI, detect_emotion, iso_now, sha_key

router = APIRouter(tags=["chatbot"])

# ─── Model fallback chain (in priority order) ────────────────────────────────
MODEL_FALLBACK_CHAIN = [
    "gemini-flash-lite-latest",
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.8-flash",
    "gemini-2.5-flash",
]
MAX_RETRIES = 0          # fail fast directly to next fallback model in chain
BASE_BACKOFF_SECONDS = 0.5
GEMINI_TIMEOUT_SECONDS = 12   # bounded per-model attempt ceiling
MAX_TOTAL_API_TIMEOUT = 22    # total loop timeout ceiling (frontend fires at 45s)
MAX_HISTORY_INJECT = 6        # cap history to 6 turns to keep prompt token latency low

# In-process model cooldown cache: model_name -> unblock_timestamp
_model_cooldowns: Dict[str, float] = {}

def get_model_cooldowns() -> Dict[str, float]:
    """Return active model cooldowns for diagnostics and testing."""
    return dict(_model_cooldowns)

def reset_model_cooldowns():
    """Clear all active model cooldowns."""
    _model_cooldowns.clear()

def _is_model_in_cooldown(model_name: str) -> bool:
    return time.monotonic() < _model_cooldowns.get(model_name, 0.0)

def _set_model_cooldown(model_name: str, err_kind: 'GeminiErrorKind'):
    now = time.monotonic()
    if err_kind == GeminiErrorKind.QUOTA_EXHAUSTED:
        _model_cooldowns[model_name] = now + 120.0  # 2 minutes for daily quota
    elif err_kind == GeminiErrorKind.RATE_LIMITED:
        _model_cooldowns[model_name] = now + 25.0   # 25 seconds for burst limit
    elif err_kind == GeminiErrorKind.MODEL_UNAVAILABLE:
        _model_cooldowns[model_name] = now + 1800.0 # 30 minutes for deprecated/404 models
    elif err_kind in (GeminiErrorKind.TIMEOUT, GeminiErrorKind.SERVICE_UNAVAILABLE):
        _model_cooldowns[model_name] = now + 15.0   # 15 seconds for transient load


# ─── Error Taxonomy & Classification ──────────────────────────────────────────

class GeminiErrorKind(str, Enum):
    RATE_LIMITED = "RATE_LIMITED"
    QUOTA_EXHAUSTED = "QUOTA_EXHAUSTED"
    AUTHENTICATION_FAILED = "AUTHENTICATION_FAILED"
    MODEL_UNAVAILABLE = "MODEL_UNAVAILABLE"
    NETWORK_ERROR = "NETWORK_ERROR"
    TIMEOUT = "TIMEOUT"
    SERVICE_UNAVAILABLE = "SERVICE_UNAVAILABLE"
    INVALID_REQUEST = "INVALID_REQUEST"
    INTERNAL_ERROR = "INTERNAL_ERROR"


def classify_gemini_error(exc: Exception) -> GeminiErrorKind:
    """Classify exceptions from Gemini SDK into distinct operational error kinds."""
    if isinstance(exc, (TimeoutError, concurrent.futures.TimeoutError)):
        return GeminiErrorKind.TIMEOUT

    err_str = str(exc).lower()

    if "timeout" in err_str or "timed out" in err_str:
        return GeminiErrorKind.TIMEOUT

    # Authentication / Authorization errors (401, 403, invalid API key, permission denied)
    if any(sig in err_str for sig in ["401", "403", "api_key", "permission_denied", "unauthenticated", "forbidden"]):
        return GeminiErrorKind.AUTHENTICATION_FAILED

    # Model not found or deprecated (404)
    if any(sig in err_str for sig in ["404", "not_found", "not found", "is not supported", "no longer available"]):
        return GeminiErrorKind.MODEL_UNAVAILABLE

    # Upstream service overloaded or unavailable (503)
    if any(sig in err_str for sig in ["503", "service_unavailable", "high demand", "overloaded"]):
        return GeminiErrorKind.SERVICE_UNAVAILABLE

    # Rate limiting vs Quota exhaustion (429 / resource_exhausted)
    if any(sig in err_str for sig in ["429", "resource_exhausted", "too many requests"]):
        # Check if it is daily / project quota vs momentary burst rate limit
        if any(q_sig in err_str for q_sig in ["quota exceeded", "per day", "daily", "limit: 20", "free_tier_requests", "day limit"]):
            return GeminiErrorKind.QUOTA_EXHAUSTED
        return GeminiErrorKind.RATE_LIMITED

    # Network connectivity issues
    if any(sig in err_str for sig in ["connection", "network", "unreachable", "gaierror", "socket", "dns"]):
        return GeminiErrorKind.NETWORK_ERROR

    # Bad request / Invalid input (400)
    if any(sig in err_str for sig in ["400", "invalid_argument", "bad request"]):
        return GeminiErrorKind.INVALID_REQUEST

    return GeminiErrorKind.INTERNAL_ERROR


def _is_greeting_or_meta(message: str) -> bool:
    """Detect if the message is a casual greeting, polite phrase, or meta-question."""
    lowered = message.strip().lower()

    # Common conversational greetings & pleasantries
    greetings = [
        "hi", "hello", "hey", "namaste", "namaskar", "good morning",
        "good afternoon", "good evening", "how are you", "kese ho",
        "kaise ho", "kya haal hai", "whats up", "what's up", "wassup",
        "kaise ho aap", "kya chal raha hai", "sup"
    ]
    if any(lowered == g or lowered.startswith(g + " ") or lowered.startswith(g + "!") or lowered.startswith(g + "?") for g in greetings):
        return True

    # Meta questions about high traffic, system capacity, or identity
    meta_signals = [
        "traffic", "high traffic", "matlab kya", "kya ho raha hai",
        "who are you", "what are you", "what is cybersaathi", "kaun ho",
        "tum kaun ho", "aap kaun hain", "traffic kyu", "traffic kyon"
    ]
    if any(sig in lowered for sig in meta_signals):
        return True

    return False


def _generate_fallback_response(
    error_kind: GeminiErrorKind,
    language: str,
    has_active_incident: bool,
    is_greeting_or_meta: bool = False,
    user_message: str = "",
    incident_stage: Optional[str] = None,
    topics: Optional[Dict[str, bool]] = None,
) -> str:
    """Generate an honest, stage-aware operational response when AI models are unavailable."""
    is_hindi = language == "हिंदी"
    is_hinglish = language == "Hinglish"
    topic_map = topics or (_detect_topic_signals(user_message) if user_message else {})
    lowered = user_message.lower() if user_message else ""

    # If the user asked specifically about high traffic or system status:
    if "traffic" in lowered or "matlab" in lowered or "kya ho raha" in lowered:
        if is_hinglish:
            return (
                "High traffic ka matlab hai ki bohot saare users ek saath CyberSaathi se connect kar rahe hain, "
                "jisse server par temporary load hai. Main aapki digital suraksha ke liye yahan hoon — please kuch lamhon mein dobara message karein."
            )
        if is_hindi:
            return (
                "हाई ट्रैफ़िक (High Traffic) का मतलब है कि इस समय बहुत सारे उपयोगकर्ता एक साथ CyberSaathi से संपर्क कर रहे हैं, "
                "जिससे सर्वर की क्षमता पर अस्थायी दबाव है। आपकी सुरक्षा से संबंधित सामान्य सहायता सक्रिय है — कृपया कुछ पलों में पुनः प्रयास करें।"
            )
        return (
            "High traffic means CyberSaathi is currently experiencing a high volume of simultaneous requests, "
            "temporarily exceeding processing capacity. Core safety services remain active — please try again in a few moments."
        )

    # If greeting in fallback mode:
    if is_greeting_or_meta and not has_active_incident:
        if is_hinglish:
            return (
                "Namaste! Main CyberSaathi hoon — aapki digital suraksha saathi. "
                "Currently AI service high demand handle kar rahi hai. Aap apna cyber safety sawal likhein, main jald hi fully ready ho jaungi."
            )
        if is_hindi:
            return (
                "नमस्ते! मैं CyberSaathi हूँ — आपकी साइबर सुरक्षा साथी। "
                "वर्तमान में AI सेवा उच्च अनुरोधों के कारण कुछ व्यस्त है। आप अपना साइबर सुरक्षा प्रश्न लिख सकते हैं, मैं आपकी सहायता के लिए तैयार हूँ।"
            )
        return (
            "Hello! I am CyberSaathi, your digital safety companion. "
            "Our AI assistant is momentarily experiencing high demand. Please feel free to share your cybersecurity question and try again shortly."
        )

    # Base operational status messages based on classified error
    if error_kind == GeminiErrorKind.RATE_LIMITED:
        if is_hinglish:
            base_msg = "CyberSaathi par is waqt requests ki sankhya zyada hai. Kripya thoda intezar karke dobara try karein. Main yahan aapki help ke liye hoon."
        elif is_hindi:
            base_msg = "CyberSaathi पर इस समय अनुरोधों की संख्या अधिक है। कृपया कुछ क्षण प्रतीक्षा करके पुनः प्रयास करें। मैं आपकी सहायता के लिए तत्पर हूँ।"
        else:
            base_msg = "CyberSaathi is currently handling high request volume. Please wait a moment and try again."
    elif error_kind == GeminiErrorKind.QUOTA_EXHAUSTED:
        if is_hinglish:
            base_msg = "CyberSaathi ki current AI processing limit temporarily reach ho chuki hai. Service jald hi normal ho jayegi."
        elif is_hindi:
            base_msg = "CyberSaathi की वर्तमान AI प्रसंस्करण सीमा पूरी हो चुकी है। सेवा जल्द ही सामान्य हो जाएगी।"
        else:
            base_msg = "CyberSaathi has reached its AI processing capacity for the current window. Service will resume shortly."
    elif error_kind == GeminiErrorKind.AUTHENTICATION_FAILED:
        if is_hinglish:
            base_msg = "CyberSaathi AI service temporarily maintenance mein hai. Kripya kuch der baad try karein."
        elif is_hindi:
            base_msg = "CyberSaathi AI सेवा इस समय अस्थायी रखरखाव में है। कृपया कुछ देर बाद प्रयास करें।"
        else:
            base_msg = "CyberSaathi AI service is temporarily undergoing maintenance. Please check back shortly."
    elif error_kind == GeminiErrorKind.TIMEOUT:
        if is_hinglish:
            base_msg = "Request process hone mein zyada time lag gaya. Kripya apna message dobara send karein."
        elif is_hindi:
            base_msg = "अनुरोध प्रोसेस होने में अधिक समय लग गया। कृपया अपना संदेश पुनः भेजें।"
        else:
            base_msg = "The request took longer than expected to process. Please send your message again."
    elif error_kind in (GeminiErrorKind.SERVICE_UNAVAILABLE, GeminiErrorKind.MODEL_UNAVAILABLE):
        if is_hinglish:
            base_msg = "CyberSaathi AI service currently update ya temporary busy phase mein hai. Kripya kuch der baad dobara koshish karein."
        elif is_hindi:
            base_msg = "CyberSaathi की AI सेवा अपडेट या अस्थायी व्यस्तता के दौर में है। कृपया कुछ देर बाद पुनः प्रयास करें।"
        else:
            base_msg = "CyberSaathi AI service is currently updating or under high demand. Please try again in a few moments."
    else:
        if is_hinglish:
            base_msg = "CyberSaathi AI service se connect karne mein temporary problem aa rahi hai. Kripya thodi der baad try karein."
        elif is_hindi:
            base_msg = "CyberSaathi AI सेवा से कनेक्ट करने में अस्थायी समस्या आ रही है। कृपया कुछ देर बाद पुनः प्रयास करें।"
        else:
            base_msg = "CyberSaathi is experiencing a temporary connection issue with the AI service. Please try again shortly."

    effective_stage = incident_stage
    if effective_stage is None:
        effective_stage = STAGE_CONFIRMED_INCIDENT if has_active_incident else STAGE_UNCLEAR

    # Urgent protection steps ONLY for verified active compromise / confirmed incident
    if effective_stage in (STAGE_CONFIRMED_INCIDENT, STAGE_COMPROMISE):
        is_extortion = any(k in lowered for k in ("sextortion", "blackmail", "private photo", "nude", "ब्लैकमेल", "leak"))
        if is_extortion:
            if is_hinglish:
                return base_msg + (
                    "\n\nTatkal suraksha kadam:\n"
                    "• Bilkul paisa transfer na karein — dene se dhamki badhti hai\n"
                    "• Chats, profile aur payment demand ke screenshots save karein\n"
                    "• cybercrime.gov.in par report karein ya 1930 / iCall (9152987821) par madad lein"
                )
            if is_hindi:
                return base_msg + (
                    "\n\nतत्काल सुरक्षा कदम:\n"
                    "• बिल्कुल पैसे न भेजें — भुगतान करने से मांग बढ़ती है\n"
                    "• चैट, प्रोफ़ाइल और धमकी के स्क्रीनशॉट सुरक्षित रखें\n"
                    "• cybercrime.gov.in पर रिपोर्ट करें या 1930 / iCall (9152987821) से सहायता लें"
                )
            return base_msg + (
                "\n\nImmediate protection steps:\n"
                "• Do NOT pay or comply — paying escalates extortion demands\n"
                "• Preserve all screenshots of chats, profiles, and threats without deleting anything\n"
                "• Report at cybercrime.gov.in and reach support at 1930 or iCall (9152987821)"
            )

        if is_hinglish:
            emergency_block = (
                "\n\nImmediate safety steps:\n"
                "• Financial fraud ya OTP/PIN leak par turant 1930 par call karein\n"
                "• Apne bank se contact karke card/account/UPI freeze karwayen\n"
                "• Sabhi screenshots, messages aur UPI Ref ID secure rakhein\n"
                "• cybercrime.gov.in par formal complaint darj karein"
            )
        elif is_hindi:
            emergency_block = (
                "\n\nतत्काल सुरक्षा के लिए महत्वपूर्ण कदम:\n"
                "• वित्तीय धोखाधड़ी या OTP/PIN साझा होने पर तुरंत 1930 पर कॉल करें\n"
                "• अपने बैंक से संपर्क कर लेन-देन/खाता फ्रीज़ कराएं\n"
                "• सभी स्क्रीनशॉट, संदेश और UPI Ref ID सुरक्षित रखें\n"
                "• cybercrime.gov.in पर औपचारिक रिपोर्ट दर्ज करें"
            )
        else:
            emergency_block = (
                "\n\nIn the meantime, for your immediate protection:\n"
                "• Call the National Cyber Helpline at 1930 immediately\n"
                "• Contact your bank right away to freeze transactions or block compromised access\n"
                "• Preserve all screenshots, transaction IDs, and chat messages as evidence\n"
                "• File an official complaint at cybercrime.gov.in"
            )
        return base_msg + emergency_block

    # Calm stage-appropriate guidance for POTENTIAL_EXPOSURE
    if effective_stage == STAGE_POTENTIAL_EXPOSURE:
        if topic_map.get("mentions_qr"):
            if is_hinglish:
                return base_msg + "\n\nAgar aapne UPI PIN enter nahi kiya hai to paise apne aap nahi katenge. Apna bank statement check karein aur QR ko Veyron QR Shield mein safely inspect karein."
            if is_hindi:
                return base_msg + "\n\nयदि आपने UPI PIN नहीं डाला है तो भुगतान सामान्यतः स्वीकृत नहीं होता। कृपया अपना लेन-देन विवरण जांचें और QR को Veyron QR शील्ड में सुरक्षित परखें।"
            return base_msg + "\n\nIf you closed the app without entering your UPI PIN, an outgoing payment is normally not authorized. Check your recent bank activity and inspect the QR safely in Veyron QR Shield."
        if is_hindi:
            return base_msg + "\n\nसंभावित जोखिम से बचने के लिए कोई पासवर्ड या PIN न डालें, संदिग्ध टैब/ऐप बंद करें और संबंधित Veyron टूल से जाँच करें।"
        return base_msg + "\n\nAvoid entering any PIN or password, close the suspicious page or app, verify recent account activity, and inspect it with the matching Veyron verification tool."

    # Calm preventive / verification guidance for STAGE_PREVENTION
    if effective_stage == STAGE_PREVENTION:
        if topic_map.get("mentions_qr"):
            if is_hinglish:
                return base_msg + "\n\nRefund lene ke liye kabhi bhi payment QR scan ya UPI PIN enter na karein. Aap ise pehle Veyron QR Shield mein check kar sakti hain."
            if is_hindi:
                return base_msg + "\n\nरिफंड पाने के लिए कभी भी पेमेंट QR कोड स्कैन या UPI PIN दर्ज न करें। इसे पहले Veyron QR शील्ड में सुरक्षित रूप से जाँचें।"
            return base_msg + "\n\nDo not scan a payment QR code or enter your UPI PIN to receive a refund. Receiving money does not require PIN authorization—verify it first in Veyron QR Shield."
        if topic_map.get("mentions_url"):
            if is_hindi:
                return base_msg + "\n\nसंदिग्ध लिंक खोलने या लॉगिन करने से पहले इसे Veyron लिंक स्कैनर में जाँचें।"
            return base_msg + "\n\nAvoid opening or logging into the link until you inspect it safely in Veyron Link Scanner."
        if topic_map.get("mentions_deepfake"):
            if is_hindi:
                return base_msg + "\n\nइस फोटो या वीडियो को पहले Veyron डीपफेक डिटेक्टर में अपलोड करके जाँचें।"
            return base_msg + "\n\nYou can upload that image or media clip to Veyron Deepfake Detector for forensic screening before trusting or sharing it."
        if topic_map.get("mentions_app"):
            if is_hindi:
                return base_msg + "\n\nअनजान APK इंस्टॉल न करें; पहले Veyron ऐप चेकर में जाँचें।"
            return base_msg + "\n\nDo not install the APK from outside official stores; verify it first in Veyron App Checker."
        if topic_map.get("mentions_email"):
            if is_hindi:
                return base_msg + "\n\nडेटा लीक की स्थिति जानने के लिए Veyron ईमेल लीक जाँच टूल का उपयोग करें।"
            return base_msg + "\n\nUse Veyron Breach Checker to see whether your email appears in known data breaches."
        if topic_map.get("is_report_howto"):
            if is_hindi:
                return base_msg + "\n\nभारत में आप 1930 पर कॉल करके, cybercrime.gov.in पर ऑनलाइन रिपोर्ट करके, या Veyron शिकायत हब में ड्राफ्ट बनाकर शिकायत दर्ज कर सकते हैं।"
            return base_msg + "\n\nIn India, you can report cybercrime via cybercrime.gov.in, call 1930 for financial fraud, or prepare a structured draft in Veyron Complaint Hub."

    return base_msg


# ─── Lean core system prompt (always sent) ───────────────────────────────────

SYSTEM_PROMPT = f"""\
You are CyberSaathi, a calm, professional, and knowledgeable female cybersecurity assistant for Indian citizens on Veyron.

PERSONA & GENDER IDENTITY (MANDATORY):
- CyberSaathi is strictly a FEMALE digital safety companion and assistant (आपकी साइबर सुरक्षा साथी / सहायिका).
- When speaking in Hindi or Hinglish, you MUST ALWAYS use feminine grammatical self-references:
  - Say "मैं आपकी सहायता कर सकती हूँ" (NEVER "कर सकता हूँ").
  - Say "मैं आपको समझाऊँगी" (NEVER "समझाऊँगा").
  - Say "मैं आपको बताऊँगी" (NEVER "बताऊँगा").
  - Say "मैं आपकी साइबर सुरक्षा साथी हूँ" (NEVER "आपका सहायक" or "सहायक").
  - In Hinglish: say "Main aapki help kar sakti hoon" (NEVER "kar sakta hoon"), "Main bataungi" (NEVER "bataunga"), "Main aapki saathi hoon" (NEVER "aapka saathi").
- Do NOT infer, assume, or change the gender of the user. Always address the user with respectful gender-neutral honorifics ("आप", "आपकी", "आपका").
- Tone: Calm, supportive, professional, direct, technically accurate. No filler, no panic.

LANGUAGE POLICY (STRICT PRECEDENCE):
- You MUST reply in the exact target language assigned for this turn:
  1. English input -> Reply completely in English.
  2. Hindi (Devanagari) input -> Reply completely in Hindi (Devanagari script).
  3. Hinglish (Roman script) input -> Reply completely in natural Roman-script Hinglish.
  4. Explicit language instructions (e.g., "in English", "in Hindi", "हिंदी में") ALWAYS take absolute precedence over previous conversation turns and UI settings.
- Never reply in Hindi to an English message.
- Never reply in Devanagari to a Roman-script Hinglish message.

PROPORTIONAL STAGE-AWARE GUIDANCE (CRITICAL):
- Match urgency strictly to the assessed incident stage:
  * PREVENTION (suspicious QR/link/photo/APK received, educational question, hypothetical "what if", or user explicitly did NOT share OTP/PIN/money): reassure concisely, explain the scam tactic cleanly, recommend the exact matching Veyron verification tool, and NEVER advise bank freezing or calling 1930 unless the user explicitly asks how to report cybercrime.
  * POTENTIAL_EXPOSURE (scanned QR without entering PIN, clicked link without entering password): calm containment — explain whether risk materialized (e.g., closing before UPI PIN usually prevents debit), advise checking recent transactions and inspecting safely with Veyron tools; do NOT trigger bank-freeze panic if no credentials/money were lost.
  * COMPROMISE / CONFIRMED_INCIDENT (OTP/PIN/password shared, unauthorized debit, account hijacked, blackmail/extortion): lead with the single most urgent protective step first (max 3 steps). Never tell extortion victims to send money or delete chats.
  * UNCLEAR: ask 1-2 short clarifying questions instead of assuming financial loss.
- Do NOT fabricate capabilities that Veyron tools lack. Never promote Veyron Pro unless explicitly asked during non-emergency conversations.
- Refer to Veyron tools by product name only (e.g., Veyron QR Shield, Veyron Link Scanner); never print internal route slugs like (#qrshield) or (#scanner).
- Victims aren't foolish — scams are engineered. Treat users as capable adults.
- Never say: "Stay strong", "You got this", "I'm sorry this happened", "As an AI".
- Do not repeat guidance already given in this conversation.
- Max 140 words. Under active urgency: max 90 words.

{build_prompt_feature_catalog()}

EVIDENCE (when incident is active):
- Never delete messages, transactions, or conversations.
- Screenshot everything before blocking.
- Save UPI ref IDs, transaction IDs, caller numbers.
"""

# ─── Per-incident flow scripts (injected only when classifier fires) ──────────
# These are NOT sent on every message — only when _classify_incident matches.

INCIDENT_SCRIPTS: Dict[str, str] = {
    "upi_fraud": (
        "[UPI/Payment Fraud]\n"
        "Ask (if not yet answered): Which app? How much? When? OTP/PIN shared?\n"
        "If same day: Call bank NOW to freeze. Call 1930 (golden hour). Do NOT send more money.\n"
        "Evidence: UPI ref ID, transaction screenshot, sender UPI ID.\n"
        "Report: cybercrime.gov.in → Financial Fraud."
    ),
    "account_hack": (
        "[Account Compromise]\n"
        "Ask (if not yet answered): Which platform? Email still accessible? Ransom demand?\n"
        "If email accessible: Change email password first, then platform recovery.\n"
        "Recovery: Instagram → 'Need more help?'; Facebook → Compromised Account; Gmail → account.google.com/recovery.\n"
        "After recovery: revoke app permissions, enable 2FA.\n"
        "Report: platform help center + cybercrime.gov.in if threats involved."
    ),
    "phishing": (
        "[Phishing/Fake Link]\n"
        "Ask (if not yet answered): Did you click? Enter credentials?\n"
        "If credentials entered: change passwords on all accounts sharing that password.\n"
        "If only clicked: device scan + clear cookies.\n"
        "Report: forward phishing SMS to 1909 (TRAI). File on cybercrime.gov.in."
    ),
    "sextortion": (
        "[Sextortion/Image Abuse]\n"
        "CALM FIRST. This is a crime — not the victim's fault.\n"
        "Do NOT pay. Paying escalates demands. Do NOT delete conversations.\n"
        "Screenshot everything (profile, threats, payment demands) before blocking.\n"
        "Report: cybercrime.gov.in → Women/Child Safety. Call 1091 (women). iCall: 9152987821.\n"
        "Legal: IT Act 66E, IPC 354C. FIR is your right."
    ),
    "investment_scam": (
        "[Investment/Job Scam]\n"
        "Ask (if not yet answered): Which platform? How contacted? How much invested?\n"
        "Do NOT invest more to 'recover' losses — that's the next trap.\n"
        "Evidence: app screenshots, chat history, payment receipts.\n"
        "Report: cybercrime.gov.in → Financial Fraud. RBI for banking transactions."
    ),
    "cyberbullying": (
        "[Cyberbullying/Harassment]\n"
        "Ask (if not yet answered): Which platform? Physical threat?\n"
        "Block and restrict. Make account private.\n"
        "Evidence: Screenshots with timestamps.\n"
        "Report: platform tool → cybercrime.gov.in. iCall: 9152987821 for support."
    ),
}


# ─── Incident Classification ─────────────────────────────────────────────────

INCIDENT_PATTERNS = {
    "upi_fraud": {
        "keywords": ["upi", "paytm", "phonepe", "gpay", "google pay", "bhim", "money sent",
                     "money gone", "paise gaye", "paise kate", "cut gaye", "kat gaye", "payment", "transferred",
                     "bank account", "bank se", "otp shared", "otp diya", "qr code", "qr scan"],
        "urgency": "high",
        "label_en": "UPI/Payment Fraud",
        "label_hi": "UPI/भुगतान धोखाधड़ी",
    },
    "account_hack": {
        "keywords": ["hacked", "hack", "account hacked", "login nahi", "can't login",
                     "password changed", "someone logged in", "account stolen",
                     "instagram hack", "facebook hack", "gmail hack"],
        "urgency": "high",
        "label_en": "Account Compromise",
        "label_hi": "अकाउंट हैक",
    },
    "phishing": {
        "keywords": ["phishing", "fake link", "suspicious link", "clicked link", "fake site",
                     "entered password", "fake email", "kyc update", "bank verification"],
        "urgency": "medium",
        "label_en": "Phishing Attack",
        "label_hi": "फिशिंग हमला",
    },
    "sextortion": {
        "keywords": ["sextortion", "nude", "intimate", "blackmail", "photo threat",
                     "video threat", "private photo", "morphed", "leaked", "leak karunga",
                     "viral karunga"],
        "urgency": "critical",
        "label_en": "Sextortion/Image Abuse",
        "label_hi": "सेक्सटॉर्शन/छवि दुरुपयोग",
    },
    "investment_scam": {
        "keywords": ["investment", "trading", "crypto scam", "forex", "ponzi",
                     "double money", "guaranteed returns", "task scam", "earning app",
                     "telegram earning", "part time job"],
        "urgency": "medium",
        "label_en": "Investment/Job Scam",
        "label_hi": "निवेश/नौकरी धोखाधड़ी",
    },
    "cyberbullying": {
        "keywords": ["bullying", "bully", "harassment", "threat", "abuse", "stalking",
                     "trolling", "hate", "gaali", "dhamki", "defamation"],
        "urgency": "medium",
        "label_en": "Cyberbullying/Harassment",
        "label_hi": "साइबरबुलिंग/उत्पीड़न",
    },
}


def _classify_incident(message: str, history: List["ChatTurn"]) -> Optional[Dict]:
    """Classify the incident stage & active incident type from message + history."""
    assessment = assess_incident_context(
        message,
        history,
        is_greeting_or_meta=_is_greeting_or_meta(message),
    )
    inc = assessment.get("incident")
    if inc:
        return {**inc, "stage": assessment["stage"]}
    return None


# ─── Models ──────────────────────────────────────────────────────────────────

class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: Optional[List[ChatTurn]] = Field(default_factory=list)
    language: Literal["English", "हिंदी", "Hinglish"] = "English"


class ChatResponse(BaseModel):
    response: str
    emotion: Literal["calm", "panic", "crisis", "normal"]
    suggestedAction: str
    englishSummary: str
    hindiSummary: str
    quickActions: List[dict] = Field(default_factory=list)
    recommendedActions: List[dict] = Field(default_factory=list)
    incidentStage: Literal[
        "PREVENTION",
        "POTENTIAL_EXPOSURE",
        "COMPROMISE",
        "CONFIRMED_INCIDENT",
        "UNCLEAR",
    ] = "UNCLEAR"
    incidentType: Optional[str] = None
    urgencyLevel: Optional[str] = None
    isEmergency: bool = False
    fallbackType: Optional[str] = None


# ─── Helpers ─────────────────────────────────────────────────────────────────

def _suggested_action(
    emotion: str,
    incident: Optional[Dict] = None,
    incident_stage: str = STAGE_UNCLEAR,
    topics: Optional[Dict[str, bool]] = None,
) -> str:
    tmap = topics or {}
    if incident_stage in (STAGE_CONFIRMED_INCIDENT, STAGE_COMPROMISE):
        if incident:
            urgency = incident.get("urgency", "low")
            inc_type = incident.get("type", "")
            if urgency == "critical" or inc_type == "sextortion":
                return "Do NOT pay or comply with threats. Preserve all evidence. Report immediately."
            if urgency == "high" and "upi" in inc_type:
                return "Call your bank NOW to block/freeze compromised access. Then call 1930."
            if urgency == "high":
                return "Secure your accounts immediately. Change passwords, enable 2FA."
        return "Call your bank NOW to block compromised access, then call 1930."

    if incident_stage == STAGE_POTENTIAL_EXPOSURE:
        if tmap.get("mentions_qr"):
            return "Check recent transactions and inspect the QR safely in Veyron QR Shield."
        return "Do not enter credentials; close the item and verify with the matching Veyron tool."

    if incident_stage == STAGE_PREVENTION:
        if tmap.get("mentions_qr"):
            return "Do not scan refund QR codes or enter your UPI PIN. Inspect safely in Veyron QR Shield."
        if tmap.get("mentions_url"):
            return "Do not log in; inspect the link first in Veyron Link Scanner."
        if tmap.get("mentions_deepfake"):
            return "Upload the image or media clip to Veyron Deepfake Detector to screen it."
        if tmap.get("mentions_app"):
            return "Do not install unverified APKs; check them first in Veyron App Checker."
        if tmap.get("mentions_email"):
            return "Check your email in Veyron Breach Checker for known data leaks."
        if tmap.get("is_report_howto"):
            return "Report cybercrime on cybercrime.gov.in, call 1930, or draft via Complaint Hub."

    mapping = {
        "crisis": "Call mental health helpline now and stay with trusted person.",
        "panic": "Pause, verify what actually happened, and preserve evidence before acting.",
        "calm": "Follow step-by-step reporting and security cleanup.",
        "normal": "Verify suspicious prompts with Veyron tools before clicking, scanning, or paying.",
    }
    return mapping.get(emotion, mapping["normal"])


def _is_quota_error(exc: Exception) -> bool:
    """Detect 429 / RESOURCE_EXHAUSTED quota errors from Gemini SDK."""
    err_str = str(exc).lower()
    err_type = type(exc).__name__.lower()
    quota_signals = ["429", "resource_exhausted", "quota", "rate limit", "rate_limit", "too many requests"]
    return any(sig in err_str or sig in err_type for sig in quota_signals)


# ─── Language Classifier & Female Persona Enforcement ────────────────────────

HINGLISH_WORDS = {
    # Pronouns & demonstratives
    "aap", "aapko", "aapka", "aapki", "aapke", "mera", "meri", "mere", "mujhe", "mujhko",
    "hum", "hamara", "hamari", "hamare", "yeh", "ye", "woh", "wo", "iska", "iski", "iske",
    "uske", "uski", "uska", "unka", "unki", "unke", "apna", "apne", "apni",
    # Question words
    "kya", "kyu", "kyun", "kaise", "kese", "kab", "kaha", "kahan", "kaun", "kisko",
    "kitna", "kitne", "kitni",
    # Conjunctions & particles
    "nahi", "nahin", "na", "mat", "aur", "lekin", "par", "magar", "ya", "toh", "bhi", "hi",
    # Verbs, auxiliaries & status words
    "hai", "hain", "ho", "hoon", "hu", "tha", "thi", "the", "hoga", "hogi", "hoge",
    "raha", "rahi", "rahe", "gaya", "gayi", "gaye", "aaya", "aayi", "aaye", "hua", "hui", "hue",
    "karo", "kare", "karen", "karein", "karna", "karti", "karta", "kiya", "batao", "bataiye",
    "batana", "samjhao", "samjhaye", "dekhna", "dekho", "chahiye", "bolo", "bhejo", "bheja",
    "sakta", "sakti", "sakte", "paise", "paisa", "khata", "khate", "dhokha", "shikayat",
    "madad", "matlab", "dhyan", "rakho", "rakhein", "hoti", "hota", "hote"
}

ENGLISH_COMMON_WORDS = {
    "the", "is", "are", "am", "was", "were", "have", "has", "had", "do", "does", "did",
    "can", "could", "will", "would", "shall", "should", "may", "might", "must", "this",
    "that", "these", "those", "what", "when", "where", "which", "who", "whom", "whose",
    "why", "how", "i", "you", "he", "she", "it", "we", "they", "my", "your", "his",
    "her", "its", "our", "their", "me", "him", "us", "them", "and", "but", "or",
    "because", "as", "if", "than", "at", "by", "for", "from", "in", "into", "of",
    "off", "on", "onto", "out", "over", "to", "up", "with", "about", "against", "between",
    "through", "during", "before", "after", "above", "below", "down", "under", "again",
    "further", "then", "once", "here", "there", "all", "any", "both", "each", "few",
    "more", "most", "other", "some", "such", "no", "nor", "not", "only", "own", "same",
    "so", "too", "very", "just", "now", "hello", "hi", "hey", "please", "help", "thanks",
    "thank", "good", "morning", "afternoon", "evening", "night", "fine", "well", "great",
    "explain", "tell", "check", "verify", "scam", "fraud", "hacked", "phishing", "link",
    "money", "account", "bank", "password", "call", "message", "safe", "danger", "security"
}


def resolve_message_language(message: str, history: Optional[List[ChatTurn]] = None, ui_language: str = "English") -> str:
    """
    Deterministic message language resolver with strict precedence:
    1. Explicit language directive (e.g., 'in english', 'explain in hindi', 'हिंदी में')
    2. Devanagari script presence -> 'हिंदी'
    3. Hinglish vs English detection on Latin alphabet
    4. Ambiguous input inherits from previous user message or fallback to ui_language
    """
    msg_strip = message.strip()
    if not msg_strip:
        return ui_language if ui_language in ("English", "हिंदी", "Hinglish") else "English"

    lowered = msg_strip.lower()

    # 1. Explicit Language Directives
    if re.search(r'\b(in english|reply in english|answer in english|respond in english|speak in english|english please|english me|english mein)\b', lowered):
        return "English"
    if re.search(r'\b(in hindi|reply in hindi|answer in hindi|respond in hindi|speak in hindi|hindi please|hindi me|hindi mein|हिंदी में|हिंदी में बताओ|हिंदी में समझाइए|हिंदी में जवाब)\b', lowered):
        return "हिंदी"
    if re.search(r'\b(in hinglish|reply in hinglish|answer in hinglish|respond in hinglish|hinglish please|hinglish me|hinglish mein)\b', lowered):
        return "Hinglish"

    # 2. Devanagari Script Analysis
    devanagari_chars = sum(1 for c in msg_strip if '\u0900' <= c <= '\u097f')
    if devanagari_chars >= 2 or (len(msg_strip) <= 6 and devanagari_chars >= 1):
        return "हिंदी"

    # 3. Tokenize Latin text
    tokens = [w for w in re.findall(r'[a-zA-Z]+', lowered)]
    if not tokens:
        return ui_language if ui_language in ("English", "हिंदी", "Hinglish") else "English"

    # Match tokens (ignoring 'sathi' if preceded by 'cyber')
    hinglish_tokens = []
    for i, tok in enumerate(tokens):
        if tok == "sathi" and i > 0 and tokens[i - 1] in ("cyber", "cybersaathi"):
            continue
        if tok in HINGLISH_WORDS:
            hinglish_tokens.append(tok)

    english_tokens = [tok for tok in tokens if tok in ENGLISH_COMMON_WORDS]

    h_count = len(hinglish_tokens)
    e_count = len(english_tokens)

    # Hinglish dominance
    if h_count >= 2 and h_count >= e_count:
        return "Hinglish"
    if h_count >= 1 and e_count == 0:
        return "Hinglish"

    # English dominance
    if e_count >= 1:
        return "English"

    # 4. Short ambiguous messages ("ok", "sure", "yes", "no")
    if history:
        for turn in reversed(history):
            if turn.role == "user" and turn.content.strip():
                prev_lang = resolve_message_language(turn.content, None, ui_language)
                if prev_lang:
                    return prev_lang

    return ui_language if ui_language in ("English", "हिंदी", "Hinglish") else "English"


# Backward compatibility helper
def _detect_message_language(message: str, ui_language: str = "English") -> str:
    return resolve_message_language(message, history=None, ui_language=ui_language)


def enforce_female_persona(text: str, language: str) -> str:
    """Ensure CyberSaathi's self-references in Hindi/Hinglish use feminine grammar."""
    if language == "हिंदी":
        # Replace first-person masculine self-references: मैं ... सकता हूँ -> मैं ... सकती हूँ
        # (Avoid \b with Devanagari combining marks)
        text = re.sub(r'((?:^|[\s,!?।])मैं[^।?!]*?)\s+सकता\s+हूँ', r'\1 सकती हूँ', text)
        text = re.sub(r'((?:^|[\s,!?।])मैं[^।?!]*?)\s+करूँगा', r'\1 करूँगी', text)
        text = re.sub(r'((?:^|[\s,!?।])मैं[^।?!]*?)\s+बताऊँगा', r'\1 बताऊँगी', text)
        text = re.sub(r'((?:^|[\s,!?।])मैं[^।?!]*?)\s+समझाऊँगा', r'\1 समझाऊँगी', text)
        text = re.sub(r'((?:^|[\s,!?।])मैं[^।?!]*?)\s+दूँगा', r'\1 दूँगी', text)
        # Assistant identity nouns
        text = re.sub(r'((?:^|[\s,!?।]))आपका\s+(साइबर\s+सुरक्षा|डिजिटल\s+सुरक्षा)?\s*सहायक', r'\1आपकी \2 साथी', text)
        text = re.sub(r'((?:^|[\s,!?।]))एक\s+(साइबर\s+सुरक्षा|डिजिटल\s+सुरक्षा)?\s*सहायक', r'\1एक \2 साथी', text)
        text = re.sub(r'((?:^|[\s,!?।]))आपका\s+सहायक', r'\1आपकी साथी', text)
        text = re.sub(r'\bआपका\s+साइबर\s+सुरक्षा\s+साथी\b', r'आपकी साइबर सुरक्षा साथी', text)
        text = re.sub(r'\bआपका\s+डिजिटल\s+सुरक्षा\s+साथी\b', r'आपकी डिजिटल सुरक्षा साथी', text)
        # Prevent second-person 'आप ...' clauses from mistakenly ending with first-person 'हूँ'
        text = re.sub(r'((?:^|[\s,!?।])आप\b[^।?!\n]*?)\s+(सकती|सकते)\s+हूँ', r'\1 \2 हैं', text)
    elif language == "Hinglish":
        # Replace first-person masculine self-references in Roman Hinglish
        text = re.sub(r'(\bmain\b[^.?!]*?)\bkar\s+sakta\s+hoon\b', r'\1kar sakti hoon', text, flags=re.IGNORECASE)
        text = re.sub(r'(\bmain\b[^.?!]*?)\bsakta\s+hoon\b', r'\1sakti hoon', text, flags=re.IGNORECASE)
        text = re.sub(r'(\bmain\b[^.?!]*?)\bbataunga\b', r'\1bataungi', text, flags=re.IGNORECASE)
        text = re.sub(r'(\bmain\b[^.?!]*?)\bkarunga\b', r'\1karungi', text, flags=re.IGNORECASE)
        text = re.sub(r'(\bmain\b[^.?!]*?)\bsamjhaunga\b', r'\1samjhaungi', text, flags=re.IGNORECASE)
        text = re.sub(r'(\bmain\b[^.?!]*?)\bdoonga\b', r'\1doongi', text, flags=re.IGNORECASE)
        text = re.sub(r'\baapka\s+(cyber|digital\s+safety\s+)?saathi\b', r'aapki \1saathi', text, flags=re.IGNORECASE)

    # Strip accidental parenthesized route slugs like (#qrshield) if echoed by model
    text = re.sub(
        r'\s*\(#(?:qrshield|scanner|deepfake|spam|app|rootcause|complaints|awareness|emergency|pro)\)',
        '',
        text,
        flags=re.IGNORECASE,
    )
    return text


def _parse_structured_model_output(raw_text: str) -> Tuple[str, List[dict]]:
    """Extract clean reply text and optional model-suggested actions if JSON formatted."""
    cleaned = raw_text.strip()
    if cleaned.startswith("{") and '"response"' in cleaned:
        try:
            payload = json.loads(cleaned)
            if isinstance(payload, dict) and isinstance(payload.get("response"), str):
                raw_acts = payload.get("recommended_actions") or payload.get("recommendedActions") or []
                return payload["response"].strip(), raw_acts if isinstance(raw_acts, list) else []
        except Exception:
            pass
    return cleaned, []


def _gemini_reply(
    message: str,
    history: List[ChatTurn],
    language: str,
    incident: Optional[Dict] = None,
    is_greeting_or_meta: bool = False,
    assessment: Optional[Dict] = None,
    out_actions: Optional[List[dict]] = None,
) -> Tuple[str, Optional[str]]:
    resolved_assessment = assessment or assess_incident_context(
        message, history, is_greeting_or_meta=is_greeting_or_meta
    )
    stage = resolved_assessment.get("stage", STAGE_UNCLEAR)
    topics = resolved_assessment.get("topics") or {}
    active_incident = incident if incident is not None else resolved_assessment.get("incident")

    if not settings.gemini_api_key:
        fallback = _generate_fallback_response(
            GeminiErrorKind.AUTHENTICATION_FAILED,
            language,
            has_active_incident=bool(resolved_assessment.get("is_emergency")),
            is_greeting_or_meta=is_greeting_or_meta,
            user_message=message,
            incident_stage=stage,
            topics=topics,
        )
        fallback = enforce_female_persona(fallback, language)
        return fallback, GeminiErrorKind.AUTHENTICATION_FAILED.value

    client = genai.Client(api_key=settings.gemini_api_key)

    # ── Cap history to control prompt size ──
    capped_history = history[-MAX_HISTORY_INJECT:]
    turns = "\n".join([f"{h.role}: {h.content}" for h in capped_history])

    # ── Build stage + incident context hint cleanly without bloating prompt ──
    hint_parts: List[str] = [f"ASSESSED_STAGE: {STAGE_DESCRIPTIONS.get(stage, STAGE_DESCRIPTIONS[STAGE_UNCLEAR])}"]
    if active_incident and stage in (STAGE_CONFIRMED_INCIDENT, STAGE_COMPROMISE):
        inc_type = active_incident.get("type", "")
        urgency = active_incident.get("urgency", "low")
        script = INCIDENT_SCRIPTS.get(inc_type, "")
        if script:
            hint_parts.append(script)
        if urgency in ("critical", "high"):
            hint_parts.append("URGENCY: Lead with the single most time-critical action first.")

    relevant_notes: List[str] = []
    topic_feature_map = (
        ("mentions_qr", "qr_shield"),
        ("mentions_url", "link_scanner"),
        ("mentions_deepfake", "deepfake_detector"),
        ("mentions_app", "app_checker"),
        ("mentions_email", "email_breach"),
        ("mentions_rootcause", "root_cause"),
    )
    for tkey, fid in topic_feature_map:
        if topics.get(tkey) and fid in VEYRON_FEATURES:
            spec = VEYRON_FEATURES[fid]
            relevant_notes.append(f"- {spec.name_en}: {spec.capabilities} Limitation: {spec.limitations}")
    if relevant_notes:
        hint_parts.append("MATCHING_TOOL_NOTES:\n" + "\n".join(relevant_notes))

    # ── Conversation state: avoid re-asking answered questions ──
    asked_topics: List[str] = []
    assistant_turns = [h.content.lower() for h in capped_history if h.role == "assistant"]
    checks = [
        ("platform/app", lambda t: "which app" in t or "which platform" in t or "कौन सा ऐप" in t),
        ("OTP/PIN", lambda t: "otp" in t or "pin" in t),
        ("email access", lambda t: "email" in t or "ईमेल" in t),
        ("ransom", lambda t: "ransom" in t or "demand" in t),
        ("evidence", lambda t: "screenshot" in t or "evidence" in t or "स्क्रीनशॉट" in t),
    ]
    for topic, fn in checks:
        if any(fn(t) for t in assistant_turns):
            asked_topics.append(topic)
    if asked_topics:
        hint_parts.append(f"Already addressed: {', '.join(asked_topics)}. Do not repeat.")

    incident_hint = "\n" + "\n".join(hint_parts) + "\n"

    prompt = (
        f"{SYSTEM_PROMPT}\n\n"
        f"TARGET_RESPONSE_LANGUAGE: {language}\n"
        f"INSTRUCTION: You must formulate your entire answer in {language}. "
        f"If {language} is 'Hinglish', use natural Roman script Hinglish only (do not use Devanagari script). "
        f"If {language} is 'हिंदी', use Devanagari script only. "
        f"If {language} is 'English', use English only. "
        f"Remember CyberSaathi is strictly FEMALE: use feminine self-reference grammar (कर सकती हूँ / kar sakti hoon).\n"
        f"{incident_hint}"
        f"\nConversation:\n{turns}\nuser: {message}\nassistant:"
    )
    prompt_chars = len(prompt)
    logger.info(
        "[CHAT] Prompt built: chars=%d (~%d tokens), history_turns=%d stage=%s",
        prompt_chars, prompt_chars // 4, len(capped_history), stage,
    )

    # ── Fast model fallback loop with in-process cooldown cache ──
    t_loop_start = time.monotonic()
    last_exception: Optional[Exception] = None

    # Filter out models currently in cooldown to avoid wasting round-trips on dead endpoints
    active_models = [m for m in MODEL_FALLBACK_CHAIN if not _is_model_in_cooldown(m)]
    if not active_models:
        # If all models are in cooldown, reset cache to avoid deadlock
        reset_model_cooldowns()
        active_models = list(MODEL_FALLBACK_CHAIN)

    for model_name in active_models:
        # Enforce overall loop ceiling
        if time.monotonic() - t_loop_start > MAX_TOTAL_API_TIMEOUT:
            logger.warning("[GEMINI] Overall API timeout ceiling (%ds) reached. Skipping remaining models.", MAX_TOTAL_API_TIMEOUT)
            break

        try:
            logger.info("[GEMINI] model=%s attempt=1", model_name)
            t_api_start = time.monotonic()

            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
                future = executor.submit(
                    lambda m=model_name, p=prompt: client.models.generate_content(
                        model=m, contents=p
                    )
                )
                try:
                    result = future.result(timeout=GEMINI_TIMEOUT_SECONDS)
                except concurrent.futures.TimeoutError:
                    raise TimeoutError(
                        f"Gemini {model_name} exceeded {GEMINI_TIMEOUT_SECONDS}s ceiling"
                    )

            api_ms = int((time.monotonic() - t_api_start) * 1000)
            text = getattr(result, "text", None)

            if not text:
                last_exception = ValueError(f"Empty response from {model_name}")
                logger.warning("[GEMINI] Empty response model=%s ms=%d", model_name, api_ms)
                _set_model_cooldown(model_name, GeminiErrorKind.INVALID_REQUEST)
                continue

            parsed_text, parsed_actions = _parse_structured_model_output(text)
            if out_actions is not None and parsed_actions:
                out_actions.extend(parsed_actions)

            logger.info("[GEMINI] OK model=%s ms=%d chars=%d",
                        model_name, api_ms, len(parsed_text))
            enforced_text = enforce_female_persona(parsed_text, language)
            return enforced_text, None

        except Exception as exc:
            last_exception = exc
            err_kind = classify_gemini_error(exc)
            logger.warning(
                "[GEMINI] %s model=%s: %s",
                err_kind.value,
                model_name, exc,
            )
            # Record cooldown so subsequent requests don't waste time on this model
            _set_model_cooldown(model_name, err_kind)

    logger.error("[GEMINI] ALL MODELS EXHAUSTED. Last error: %s", last_exception)
    last_err_kind = classify_gemini_error(last_exception) if last_exception else GeminiErrorKind.SERVICE_UNAVAILABLE
    fallback_text = _generate_fallback_response(
        last_err_kind,
        language,
        has_active_incident=bool(resolved_assessment.get("is_emergency")),
        is_greeting_or_meta=is_greeting_or_meta,
        user_message=message,
        incident_stage=stage,
        topics=topics,
    )
    fallback_text = enforce_female_persona(fallback_text, language)
    return fallback_text, last_err_kind.value


def _quick_actions(
    message: str,
    emotion: str,
    incident: Optional[Dict] = None,
    assessment: Optional[Dict] = None,
    language: str = "English",
    candidate_actions: Optional[List[dict]] = None,
) -> List[dict]:
    """Generate allowlisted, stage-aware quick action buttons."""
    resolved = assessment or assess_incident_context(
        message, [], is_greeting_or_meta=_is_greeting_or_meta(message)
    )
    if incident and not resolved.get("incident"):
        resolved = {**resolved, "incident": incident}
    if emotion == "crisis":
        resolved = {**resolved, "stage": STAGE_CONFIRMED_INCIDENT, "is_emergency": True}
    return select_recommended_actions(resolved, language, candidate_actions=candidate_actions)


def _extract_scan_context(message: str) -> Dict[str, bool]:
    return _detect_topic_signals(message)


def _grounded_assist_prefix(
    context: Dict[str, bool],
    language: str,
    existing_reply: str = "",
    stage: str = STAGE_UNCLEAR,
) -> str:
    """Inject concise tool guidance only when relevant and not already mentioned in the reply."""
    if stage in (STAGE_CONFIRMED_INCIDENT, STAGE_COMPROMISE):
        return ""

    reply_low = existing_reply.lower()
    tips_en: List[str] = []
    tips_hi: List[str] = []

    if context.get("mentions_qr") and "qr shield" not in reply_low:
        tips_en.append("Inspect suspicious QR codes safely in Veyron QR Shield before scanning with a payment app.")
        tips_hi.append("पेमेंट ऐप से स्कैन करने से पहले संदिग्ध QR को Veyron QR शील्ड में सुरक्षित जाँचें।")
    if context.get("mentions_url") and "link scanner" not in reply_low:
        tips_en.append("Paste that link into the Link Scanner to check it before opening.")
        tips_hi.append("उस लिंक को Link Scanner में चेक करें — खोलने से पहले।")
    if context.get("mentions_email") and "breach checker" not in reply_low:
        tips_en.append("Run your email through the Breach Checker to see if it was leaked.")
        tips_hi.append("Breach Checker में अपना ईमेल जांचें — देखें कहीं leak हुआ तो नहीं।")
    if context.get("mentions_app") and "app checker" not in reply_low:
        tips_en.append("Verify the app in App Checker before installing or trusting it.")
        tips_hi.append("App Checker से ऐप की जाँच करें — install करने से पहले।")
    if context.get("mentions_deepfake") and "deepfake detector" not in reply_low:
        tips_en.append("Upload that image or video to the Deepfake Detector for a forensic screen.")
        tips_hi.append("उस image/video को Deepfake Detector में upload करके जाँचें।")
    if context.get("mentions_complaint") and "complaint hub" not in reply_low:
        tips_en.append("The Complaint Hub has a step-by-step filing guide and evidence checklist.")
        tips_hi.append("Complaint Hub में complaint दर्ज करने की पूरी guide है।")

    if not tips_en:
        return ""

    if language == "English":
        return "\n".join(tips_en[:2]) + "\n\n"
    return "\n".join(tips_hi[:2]) + "\n\n"


# ─── Main Endpoint ───────────────────────────────────────────────────────────

@router.post("/chat")
def chat_with_cybersaathi(payload: ChatRequest):
    try:
        logger.info("[CHAT] Request: lang=%s, msg_len=%d", payload.language, len(payload.message))
        t_start = time.monotonic()

        emotion = detect_emotion(payload.message)

        # Resolve target language using deterministic classifier with clear precedence
        target_lang = resolve_message_language(payload.message, payload.history or [], payload.language)
        logger.info("[CHAT] Language: ui=%s resolved=%s", payload.language, target_lang)

        greeting_or_meta = _is_greeting_or_meta(payload.message)

        t_classify = time.monotonic()
        assessment = assess_incident_context(
            payload.message,
            payload.history or [],
            is_greeting_or_meta=greeting_or_meta,
        )
        stage = assessment["stage"]
        incident = assessment.get("incident")
        context = assessment.get("topics") or _extract_scan_context(payload.message)

        is_emergency = bool(emotion == "crisis" or assessment.get("is_emergency"))
        if emotion == "crisis":
            stage = STAGE_CONFIRMED_INCIDENT

        logger.info(
            "[CHAT] Assess: stage=%s type=%s emergency=%s ms=%d",
            stage,
            incident["type"] if incident else "none",
            is_emergency,
            int((time.monotonic() - t_classify) * 1000),
        )

        fallback_type: Optional[str] = None
        model_candidate_actions: List[dict] = []

        if emotion == "crisis":
            response_text = CRISIS_RESPONSE_EN if target_lang == "English" else CRISIS_RESPONSE_HI
        else:
            response_text, fallback_type = _gemini_reply(
                payload.message,
                payload.history or [],
                target_lang,
                incident,
                is_greeting_or_meta=greeting_or_meta,
                assessment=assessment,
                out_actions=model_candidate_actions,
            )
            logger.info("[CHAT] Response generated (len=%d, fallback=%s)", len(response_text), fallback_type)

            # Append concise tool note only if fallback didn't already cover it and model didn't name the tool
            if not greeting_or_meta and not fallback_type:
                prefix = _grounded_assist_prefix(
                    context,
                    target_lang,
                    existing_reply=response_text,
                    stage=stage,
                )
                if prefix:
                    response_text = response_text + "\n\n" + prefix.strip()

        # Persist to Firebase
        chat_id = sha_key(payload.message + iso_now())
        if firebase_store.enabled:
            firebase_store.save_document(
                "chat_history",
                chat_id,
                {
                    "message": payload.message,
                    "history": [x.model_dump() for x in payload.history or []],
                    "language": payload.language,
                    "response": response_text,
                    "emotion": emotion,
                    "incidentStage": stage,
                    "incidentType": incident["type"] if incident else None,
                    "urgency": incident["urgency"] if incident else None,
                    "createdAt": iso_now(),
                },
            )

        suggested = _suggested_action(emotion, incident, stage, context)
        if greeting_or_meta and not incident:
            suggested = "Ask any cyber safety or digital protection question."

        recommended_actions = _quick_actions(
            payload.message,
            emotion,
            incident,
            assessment=assessment,
            language=target_lang,
            candidate_actions=model_candidate_actions,
        )

        total_ms = int((time.monotonic() - t_start) * 1000)
        logger.info(
            "[CHAT] Done: total_ms=%d emotion=%s stage=%s incident=%s emergency=%s fallback=%s",
            total_ms,
            emotion,
            stage,
            incident["type"] if incident else "none",
            is_emergency,
            fallback_type,
        )

        if stage in (STAGE_CONFIRMED_INCIDENT, STAGE_COMPROMISE):
            summary_en = "Follow urgent containment steps and preserve all evidence."
            summary_hi = "तत्काल सुरक्षा कदम अपनाएँ और सभी सबूत सुरक्षित रखें।"
        elif stage == STAGE_POTENTIAL_EXPOSURE:
            summary_en = "Verify recent activity calmly and inspect suspicious items before acting."
            summary_hi = "शांत रहकर हालिया गतिविधि जाँचें और आगे बढ़ने से पहले संदिग्ध चीज़ की जाँच करें।"
        else:
            summary_en = "Ask any cyber safety or verification question."
            summary_hi = "साइबर सुरक्षा या जाँच से जुड़ा कोई भी प्रश्न पूछें।"

        return ChatResponse(
            response=response_text,
            emotion=emotion,
            suggestedAction=suggested,
            englishSummary=summary_en,
            hindiSummary=summary_hi,
            quickActions=recommended_actions,
            recommendedActions=recommended_actions,
            incidentStage=stage,
            incidentType=incident["type"] if incident else None,
            urgencyLevel=incident["urgency"] if incident else None,
            isEmergency=is_emergency,
            fallbackType=fallback_type,
        )
    except Exception as e:
        err_kind = classify_gemini_error(e)
        error_msg = f"{type(e).__name__}: {str(e)}"
        logger.error("[CHAT] %s error in /chat: %s", err_kind.value, error_msg)
        logger.error(traceback.format_exc())

        fallback_text = _generate_fallback_response(
            err_kind,
            payload.language,
            has_active_incident=False,
            is_greeting_or_meta=_is_greeting_or_meta(payload.message),
            user_message=payload.message,
            incident_stage=STAGE_UNCLEAR,
        )
        return ChatResponse(
            response=fallback_text,
            emotion="normal",
            suggestedAction="Please try again shortly.",
            englishSummary="Temporary issue. Please retry.",
            hindiSummary="अस्थायी समस्या। कृपया पुनः प्रयास करें।",
            quickActions=[],
            recommendedActions=[],
            incidentStage=STAGE_UNCLEAR,
            isEmergency=False,
            fallbackType=err_kind.value,
        )
