"""Centralized Veyron feature registry, incident-stage classifier, and action sanitizer."""

from dataclasses import dataclass
import re
from typing import Dict, List, Literal, Optional, Sequence
from urllib.parse import urlparse

IncidentStage = Literal[
    "PREVENTION",
    "POTENTIAL_EXPOSURE",
    "COMPROMISE",
    "CONFIRMED_INCIDENT",
    "UNCLEAR",
]

STAGE_PREVENTION: IncidentStage = "PREVENTION"
STAGE_POTENTIAL_EXPOSURE: IncidentStage = "POTENTIAL_EXPOSURE"
STAGE_COMPROMISE: IncidentStage = "COMPROMISE"
STAGE_CONFIRMED_INCIDENT: IncidentStage = "CONFIRMED_INCIDENT"
STAGE_UNCLEAR: IncidentStage = "UNCLEAR"


@dataclass(frozen=True)
class VeyronFeatureSpec:
    id: str
    route: str
    name_en: str
    name_hi: str
    cta_en: str
    cta_hi: str
    capabilities: str
    limitations: str
    when_to_recommend: str
    when_not_to_recommend: str


VEYRON_FEATURES: Dict[str, VeyronFeatureSpec] = {
    "qr_shield": VeyronFeatureSpec(
        id="qr_shield",
        route="qrshield",
        name_en="Veyron QR Shield",
        name_hi="Veyron QR शील्ड",
        cta_en="Inspect in QR Shield",
        cta_hi="QR शील्ड में जाँचें",
        capabilities="Decodes uploaded QR images, camera scans, or pasted UPI/QR strings to inspect merchant parameters and payment intent before scanning in a payment app.",
        limitations="Cannot reverse a completed UPI payment or analyze off-QR voice persuasion.",
        when_to_recommend="User received a suspicious QR code (refund/prize/KYC QR) or wants to inspect a QR before scanning.",
        when_not_to_recommend="Non-QR threats, or as the primary action after money has already been debited (freeze/1930 first).",
    ),
    "link_scanner": VeyronFeatureSpec(
        id="link_scanner",
        route="scanner",
        name_en="Veyron Link Scanner",
        name_hi="Veyron लिंक स्कैनर",
        cta_en="Scan in Link Scanner",
        cta_hi="लिंक स्कैनर में जाँचें",
        capabilities="Analyzes suspicious URLs and lookalike domains for phishing signals before opening or entering credentials.",
        limitations="Assesses URL risk indicators; cannot recover stolen passwords or cancel debits.",
        when_to_recommend="User shared a URL or received a suspicious SMS/WhatsApp/KYC/bank link to verify.",
        when_not_to_recommend="Purely conceptual phishing definitions when the user has no link to check.",
    ),
    "deepfake_detector": VeyronFeatureSpec(
        id="deepfake_detector",
        route="deepfake",
        name_en="Veyron Deepfake Detector",
        name_hi="Veyron डीपफेक डिटेक्टर",
        cta_en="Check in Deepfake Detector",
        cta_hi="डीपफेक डिटेक्टर में जाँचें",
        capabilities="Screens suspicious images and media for AI-generation or synthetic manipulation artifacts.",
        limitations="Returns probability and uncertainty cues rather than standalone legal proof.",
        when_to_recommend="User suspects a fake celebrity promo, AI-altered photo, or morphed media clip.",
        when_not_to_recommend="Active sextortion extortion crisis before calming and evidence preservation.",
    ),
    "email_breach": VeyronFeatureSpec(
        id="email_breach",
        route="spam",
        name_en="Veyron Breach Checker",
        name_hi="Veyron ईमेल लीक जाँच",
        cta_en="Check in Breach Checker",
        cta_hi="ईमेल लीक जाँचें",
        capabilities="Checks whether an email address appears in known historical data breaches.",
        limitations="Covers known breach datasets only, not live banking credentials.",
        when_to_recommend="User asks to check an email leak/pwned status or suspected account credential leak.",
        when_not_to_recommend="Pure bank OTP scam unrelated to email breach lookup.",
    ),
    "app_checker": VeyronFeatureSpec(
        id="app_checker",
        route="app",
        name_en="Veyron App Checker",
        name_hi="Veyron ऐप चेकर",
        cta_en="Verify in App Checker",
        cta_hi="ऐप चेकर में जाँचें",
        capabilities="Evaluates APK files, app names, package identifiers, and risky permission patterns before installation.",
        limitations="Metadata/signature risk check only; not a live on-device antivirus cleaner.",
        when_to_recommend="User was sent an APK file, off-store loan/earning app, or unfamiliar remote app.",
        when_not_to_recommend="General discussion of mobile apps without a suspicious app or APK.",
    ),
    "root_cause": VeyronFeatureSpec(
        id="root_cause",
        route="rootcause",
        name_en="Veyron Root Cause Analysis",
        name_hi="Veyron कारण विश्लेषण",
        cta_en="Analyze How Scam Worked",
        cta_hi="धोखाधड़ी कैसे हुई समझें",
        capabilities="Breaks down how common scams exploit loopholes and how to close that attack path.",
        limitations="Post-incident educational diagnosis, not live device forensics.",
        when_to_recommend="User asks how an attack worked or wants prevention analysis after stabilization.",
        when_not_to_recommend="Active golden-hour financial drain needing immediate bank freeze.",
    ),
    "complaint_hub": VeyronFeatureSpec(
        id="complaint_hub",
        route="complaints",
        name_en="Veyron Complaint Hub",
        name_hi="Veyron शिकायत सहायता",
        cta_en="Open Complaint Hub",
        cta_hi="शिकायत हब खोलें",
        capabilities="Prepares bilingual complaint drafts, evidence checklists, and cyber cell routing steps.",
        limitations="Drafts complaints locally; citizen submits final report via 1930 or cybercrime.gov.in.",
        when_to_recommend="Confirmed fraud, compromise, extortion, or explicit questions on how/where to report cybercrime.",
        when_not_to_recommend="Preventive verification checks where no scam transaction or compromise happened.",
    ),
    "emergency_mode": VeyronFeatureSpec(
        id="emergency_mode",
        route="emergency",
        name_en="Veyron Emergency Mode",
        name_hi="Veyron आपातकालीन सहायता",
        cta_en="Open Emergency Mode",
        cta_hi="आपातकालीन मोड खोलें",
        capabilities="Rapid stabilization workflow with 1930 helpline, bank freeze steps, and evidence protection checklist.",
        limitations="Citizen guidance tool; does not freeze bank accounts automatically.",
        when_to_recommend="Active credential compromise or confirmed fraud/extortion.",
        when_not_to_recommend="Preventive checks, hypotheticals, or non-compromised messages.",
    ),
    "awareness": VeyronFeatureSpec(
        id="awareness",
        route="awareness",
        name_en="Veyron Awareness Center",
        name_hi="Veyron जागरूकता केंद्र",
        cta_en="Explore Scam Awareness",
        cta_hi="जागरूकता केंद्र देखें",
        capabilities="Citizen guides and interactive cyber safety quiz covering phishing, UPI fraud, and digital hygiene.",
        limitations="Educational resources only.",
        when_to_recommend="Educational cyber safety concepts or hypothetical questions.",
        when_not_to_recommend="Urgent ongoing incidents.",
    ),
    "veyron_pro": VeyronFeatureSpec(
        id="veyron_pro",
        route="pro",
        name_en="Veyron Pro",
        name_hi="Veyron Pro",
        cta_en="Explore Veyron Pro",
        cta_hi="Veyron Pro देखें",
        capabilities="Optional organizational/institutional cyber resilience suite while citizen tools remain free.",
        limitations="Not needed for individual citizen protection or reporting.",
        when_to_recommend="Only when the user explicitly asks about Veyron Pro or organizational plans.",
        when_not_to_recommend="NEVER during emergencies, compromises, or standard citizen help.",
    ),
}

EXTERNAL_RESOURCES: Dict[str, Dict[str, str]] = {
    "helpline_1930": {
        "id": "helpline_1930",
        "type": "call",
        "target": "1930",
        "category": "official_helpline",
        "label_en": "Call Cyber Helpline 1930",
        "label_hi": "साइबर हेल्पलाइन 1930 कॉल करें",
    },
    "cybercrime_portal": {
        "id": "cybercrime_portal",
        "type": "link",
        "target": "https://cybercrime.gov.in",
        "category": "official_portal",
        "label_en": "cybercrime.gov.in",
        "label_hi": "cybercrime.gov.in पर रिपोर्ट करें",
    },
    "icall_helpline": {
        "id": "icall_helpline",
        "type": "call",
        "target": "9152987821",
        "category": "official_support",
        "label_en": "Call iCall Support",
        "label_hi": "iCall सहायता 9152987821",
    },
}

ALLOWLISTED_INTERNAL_ROUTES = {spec.route: spec for spec in VEYRON_FEATURES.values()}
ALLOWLISTED_EXTERNAL_TARGETS = {
    ("call", "1930"): EXTERNAL_RESOURCES["helpline_1930"],
    ("call", "9152987821"): EXTERNAL_RESOURCES["icall_helpline"],
    ("link", "https://cybercrime.gov.in"): EXTERNAL_RESOURCES["cybercrime_portal"],
}

STAGE_DESCRIPTIONS: Dict[IncidentStage, str] = {
    STAGE_PREVENTION: (
        "Stage PREVENTION: The user has NOT lost money or shared secrets. "
        "Give calm preventive advice + point to the matching Veyron verification tool. "
        "Do NOT tell them to freeze their bank account or call 1930 unless they explicitly asked how to report a crime."
    ),
    STAGE_POTENTIAL_EXPOSURE: (
        "Stage POTENTIAL_EXPOSURE: The user partially interacted (e.g., scanned a QR without entering PIN, clicked a link without entering credentials, or installed an unknown APK without debit yet). "
        "Explain calmly what exposure did or did NOT happen, advise checking statements/closing apps/scanning the artifact with the matching Veyron tool, and avoid panic bank-freeze alarm unless money is missing."
    ),
    STAGE_COMPROMISE: (
        "Stage COMPROMISE: Credentials/OTP/PIN/account control or remote-access control were exposed or hijacked. "
        "Lead immediately with containment: contact bank / block card or change password + enable 2FA, watch for unauthorized debits, and call 1930 if financial credentials were shared."
    ),
    STAGE_CONFIRMED_INCIDENT: (
        "Stage CONFIRMED_INCIDENT: Verified money loss, active extortion/blackmail, or confirmed scam harm. "
        "Lead with the single most critical protective step first (1930/bank freeze for financial fraud; DO NOT PAY + preserve evidence + report for blackmail/sextortion)."
    ),
    STAGE_UNCLEAR: (
        "Stage UNCLEAR: The situation is ambiguous. Calmly ask 1-2 short clarifying questions (did money leave, did they share an OTP/PIN, or did they only receive a link/QR/message?) instead of assuming worst-case loss."
    ),
}

# ─── Patterns for Context & Stage Analysis ────────────────────────────────────

_HYPOTHETICAL_RE = re.compile(
    r"\b(what happens if|what if|suppose someone|if someone|if a person|kya hota hai agar|agar koi)\b"
)
_EDUCATIONAL_RE = re.compile(
    r"(^\s*(explain|define|what is|what are|how does|tell me about)\b|\b(explain what phishing|phishing kya|ransomware kya|deepfake kya|2fa kya)\b|\bwhat is [a-z0-9\s-]+\??$)"
)
_REPORT_HOWTO_RE = re.compile(
    r"\b(how (do|can|should|to) i (report|file|lodge)|where (do|can|to) i report|steps to report|kaise report|kahan complaint|shikayat kaise)\b"
)
_NEGATED_SHARE_RE = re.compile(
    r"(\b(did not|didn't|do not|don't|have not|haven't|not|never|refused to|before|without)\s+(enter|entering|share|sharing|give|giving|send|sending|type|typing|put)?\s*(my|the|any)?\s*(upi\s*pin|pin|otp|password|passcode|cvv)\b"
    r"|\b(otp|pin|password)\s*(nahi|nahin|nhi)\s*(diya|bheja|dala|daala|share kiya)\b)"
)
_NEGATED_ACTION_RE = re.compile(
    r"(\b(did not|didn't|do not|don't|have not|haven't|never)\s+(scan|pay|send|transfer|click|open|install|download)\b"
    r"|\b(scan|pay|payment|click|install)\s*(nahi|nahin|nhi)\s*(kiya|ki|hua)\b)"
)
_SCANNED_QR_NO_PIN_RE = re.compile(
    r"(scanned|scan kiya|स्कैन किया).*qr.*(before entering|didn't enter|did not enter|not enter|closed.*before|pin nahi|पिन नहीं)"
    r"|qr.*(scanned|scan kiya).*(before entering|didn't enter|did not enter|closed.*app|pin nahi)"
)
_EXPLICIT_DEBIT_LOSS_RE = re.compile(
    r"(\b(debited|deducted|stolen|stole|lost money|money gone|money lost|money sent|transferred to scammer|scammed me|cheated me|took my money|unauthorized transaction)\b"
    r"|\b(?:rs\.?|inr|₹)?\s*[\d,]{2,}\s*(?:was|were|got|has been)?\s*(?:debited|deducted|cut|lost|gone|stolen|transferred)\b"
    r"|\b(?:paise|paisa|rupaye|amount)\s*(?:cut|kat|chale|gaye|loot)\b"
    r"|पैसे\s*(कट|चले|गए|लुट)"
    r"|खाते से\s*.*(कट|निकल|गए)"
    r"|\b(paise\s+(?:cut|kat)\s+gaye|cut gaye|kat gaye)\b)"
)
_EXTORTION_RE = re.compile(
    r"(\b(sextortion|blackmail|blackmailing|threatening to (share|leak|post|publish|upload)|leak my (private |nude |intimate )?(photo|photos|video|videos)|private photos? unless|nude video|morphed (photo|video).*(pay|demand|money|threat)|unless i pay)\b"
    r"|ब्लैकमेल|निजी\s*(फोटो|तस्वीर|वीडियो).*(धमकी|पैसे|वायरल)"
    r"|\b(leak karunga|viral karunga|photo.*dhamki|dhamki.*paise)\b)"
)
_ACTIVE_COMPROMISE_RE = re.compile(
    r"(\b(i|we)?\s*(accidentally\s+)?(shared|gave|told|entered|submitted|typed|disclosed)\s+(my|the|bank)?\s*(bank\s+)?(otp|upi\s*pin|pin|cvv|password|passcode)\b"
    r"|\b(maine\s+)?(bank\s+)?(otp|upi\s*pin|pin|password)\s*(de diya|bata diya|daal diya|bhej diya|share kar diya)\b"
    r"|मैंने\s*.*(ओटीपी|otp|pin|पिन|पासवर्ड)\s*(बता|दे|डाल|शेयर)\s*दिया"
    r"|\b(my\s+)?(account|instagram|facebook|gmail|whatsapp|email)\s+(is|was|got)?\s*hacked\b"
    r"|\b(someone hacked my|hacked my account|password changed by someone|someone logged in to my|locked out of my account|login nahi ho raha|mera account hack)\b"
    r"|अकाउंट हैक"
    r"|\b(installed|downloaded|opened)\b.*\b(anydesk|teamviewer|quicksupport|rustdesk)\b)"
)
_CLICKED_WITHOUT_DEBIT_RE = re.compile(
    r"\b(i\s+)?(clicked|opened|tapped|visited)\s+(the|a|an|this|that)?\s*(suspicious\s+|fake\s+|phishing\s+)?(link|url|site|website)\b"
)
_INSTALLED_APK_RE = re.compile(
    r"\b(i\s+)?(installed|sideloaded|downloaded and installed)\s+(the|a|an|this|that)?\s*(suspicious\s+|unknown\s+|fake\s+)?(apk|app|loan app)\b"
)
_QR_TOPIC_RE = re.compile(
    r"\b(qr\s*code|qr\s*shield|upi\s*qr|refund\s*qr|qr\s*scan|scanned\s*(a|this|the)?\s*qr)\b|क्यूआर|qr\s*कोड",
    re.IGNORECASE,
)
_PRO_EXPLICIT_RE = re.compile(
    r"\b(veyron\s*pro|enterprise\s*plan|organization\s*plan|team\s*plan|pricing|subscription)\b"
)
_ROOTCAUSE_TOPIC_RE = re.compile(
    r"\b(root\s*cause|how did (this|the) scam work|how was i (tricked|targeted)|loophole|attack path)\b"
)
_PREVENTIVE_RECEIPT_RE = re.compile(
    r"(\b(someone\s+(sent|is asking|asked|told|claims)|got\s+an?\s+(sms|message|whatsapp|call|email|qr)|received\s+(a|an)|saying\s+i\s+will\s+receive|to\s+receive\s+a?.*refund|can\s+i\s+verify|should\s+i\s+(scan|click|install|pay)|before\s+(i\s+)?(scan|click|pay|install|download))\b"
    r"|किसी ने\s*(कहा|भेजा)|बोल रहा है|रिफंड मिल)"
)


def build_prompt_feature_catalog() -> str:
    """Compact prompt block listing verified Veyron tools and official external resources."""
    lines = ["VEYRON CAPABILITY REGISTRY (recommend ONLY directly matching tools by product name, never include #route slugs):"]
    for spec in VEYRON_FEATURES.values():
        lines.append(
            f"- {spec.name_en}: {spec.when_to_recommend} "
            f"[Avoid when: {spec.when_not_to_recommend}]"
        )
    lines.append(
        "- Official External Channels (active harm / report guidance ONLY): "
        "Helpline 1930, cybercrime.gov.in, iCall 9152987821."
    )
    return "\n".join(lines)


def _detect_topic_signals(message: str) -> Dict[str, bool]:
    lowered = message.lower()
    has_explicit_url = bool(re.search(r"https?://|www\.[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", lowered))
    is_educational = bool(_EDUCATIONAL_RE.search(lowered)) and not has_explicit_url
    has_link_intent = bool(
        re.search(
            r"\b(check|scan|verify|test|received|got|sms with|is this)\s+(an?\s+)?(sms\s+with\s+)?(this\s+)?(suspicious\s+|fake\s+)?(link|url|website|site)\b",
            lowered,
        )
    )
    has_explicit_email = bool(re.search(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+", lowered))
    has_email_intent = bool(re.search(r"\b(check|pwned|breached|leaked|verify)\s+(if\s+)?(my\s+)?email\b", lowered))
    has_app_intent = bool(
        re.search(
            r"\b(apk|\.apk|fake\s+app|malicious\s+app|verify\s+app|check\s+app|suspicious\s+app|downloaded\s+an?\s+app|download\s+.*\s+app)\b",
            lowered,
        )
    )
    has_deepfake_intent = bool(
        re.search(
            r"\b(deepfake|ai[- ]generated\s+(photo|image|video)|synthetic\s+media|morphed\s+(photo|video|face)|fake\s+(photo|video|face)|celebrity\s+(endorsed|video|image)|verify\s+(this|an?)\s+(image|photo|video))\b",
            lowered,
        )
        or ("image" in lowered and "verify" in lowered)
    )
    has_qr_intent = bool(_QR_TOPIC_RE.search(lowered)) and not is_educational
    has_complaint_intent = bool(
        re.search(r"\b(file|lodge|register|report)\s+(a\s+)?(complaint|fir|cybercrime|report)\b|cybercrime\.gov", lowered)
    )
    is_report_howto = bool(_REPORT_HOWTO_RE.search(lowered))

    return {
        "mentions_url": has_explicit_url or has_link_intent,
        "mentions_email": has_explicit_email or has_email_intent,
        "mentions_app": has_app_intent,
        "mentions_deepfake": has_deepfake_intent,
        "mentions_qr": has_qr_intent,
        "mentions_complaint": has_complaint_intent or is_report_howto,
        "mentions_rootcause": bool(_ROOTCAUSE_TOPIC_RE.search(lowered)),
        "mentions_awareness": is_educational or bool(_HYPOTHETICAL_RE.search(lowered)),
        "mentions_pro": bool(_PRO_EXPLICIT_RE.search(lowered)),
        "is_educational": is_educational or bool(_HYPOTHETICAL_RE.search(lowered)),
        "is_report_howto": is_report_howto,
    }


def _assess_single_turn(message: str, is_greeting_or_meta: bool = False) -> Dict:
    lowered = message.lower().strip()
    topics = _detect_topic_signals(message)

    if is_greeting_or_meta:
        return {
            "stage": STAGE_PREVENTION,
            "incident": None,
            "is_emergency": False,
            "is_greeting_or_meta": True,
            "topics": topics,
        }

    if _EXTORTION_RE.search(lowered):
        return {
            "stage": STAGE_CONFIRMED_INCIDENT,
            "incident": {
                "type": "sextortion",
                "urgency": "critical",
                "label_en": "Sextortion/Image Abuse",
                "label_hi": "सेक्सटॉर्शन/छवि दुरुपयोग",
                "confidence": 0.95,
            },
            "is_emergency": True,
            "is_greeting_or_meta": False,
            "topics": topics,
        }

    is_hypothetical = bool(_HYPOTHETICAL_RE.search(lowered))
    is_edu = topics["is_educational"]
    neg_share = bool(_NEGATED_SHARE_RE.search(lowered))
    neg_action = bool(_NEGATED_ACTION_RE.search(lowered))
    scanned_qr_no_pin = bool(_SCANNED_QR_NO_PIN_RE.search(lowered))

    # 1. Explicit hypotheticals / education / reporting how-to WITHOUT realized loss
    if (is_hypothetical or is_edu) and not _EXPLICIT_DEBIT_LOSS_RE.search(lowered):
        return {
            "stage": STAGE_PREVENTION,
            "incident": None,
            "is_emergency": False,
            "is_greeting_or_meta": False,
            "topics": topics,
        }

    if topics["is_report_howto"] and not _EXPLICIT_DEBIT_LOSS_RE.search(lowered) and not _ACTIVE_COMPROMISE_RE.search(lowered):
        return {
            "stage": STAGE_PREVENTION,
            "incident": None,
            "is_emergency": False,
            "is_greeting_or_meta": False,
            "topics": topics,
        }

    # 2. Confirmed financial debit / money lost
    if _EXPLICIT_DEBIT_LOSS_RE.search(lowered) and not neg_action:
        inc_type = "investment_scam" if re.search(r"\b(investment|trading|crypto|ponzi|task scam)\b", lowered) else "upi_fraud"
        return {
            "stage": STAGE_CONFIRMED_INCIDENT,
            "incident": {
                "type": inc_type,
                "urgency": "high",
                "label_en": "UPI/Payment Fraud" if inc_type == "upi_fraud" else "Investment/Job Scam",
                "label_hi": "UPI/भुगतान धोखाधड़ी" if inc_type == "upi_fraud" else "निवेश/नौकरी धोखाधड़ी",
                "confidence": 0.9,
            },
            "is_emergency": True,
            "is_greeting_or_meta": False,
            "topics": topics,
        }

    # 3. Scanned QR but backed out / did not enter PIN
    if scanned_qr_no_pin or (topics["mentions_qr"] and neg_share and re.search(r"\b(scanned|scan)\b", lowered)):
        return {
            "stage": STAGE_POTENTIAL_EXPOSURE,
            "incident": None,
            "is_emergency": False,
            "is_greeting_or_meta": False,
            "topics": topics,
        }

    # 4. Active compromise (shared OTP/PIN/password or hacked account or remote-access install)
    if _ACTIVE_COMPROMISE_RE.search(lowered) and not neg_share:
        is_account_hack = bool(re.search(r"\b(instagram|facebook|gmail|whatsapp|email|hacked|locked out|login nahi)\b|अकाउंट हैक", lowered))
        inc_type = "account_hack" if is_account_hack else "upi_fraud"
        return {
            "stage": STAGE_COMPROMISE,
            "incident": {
                "type": inc_type,
                "urgency": "high",
                "label_en": "Account Compromise" if is_account_hack else "Credential/OTP Compromise",
                "label_hi": "अकाउंट हैक" if is_account_hack else "OTP/PIN जोखिम",
                "confidence": 0.85,
            },
            "is_emergency": True,
            "is_greeting_or_meta": False,
            "topics": topics,
        }

    # 5. Explicit non-compromise ("asked for OTP, did not share OTP")
    if neg_share or (neg_action and not _EXPLICIT_DEBIT_LOSS_RE.search(lowered)):
        return {
            "stage": STAGE_PREVENTION,
            "incident": None,
            "is_emergency": False,
            "is_greeting_or_meta": False,
            "topics": topics,
        }

    # 6. Potential exposure (clicked suspicious link / installed APK without confirmed loss)
    if (_CLICKED_WITHOUT_DEBIT_RE.search(lowered) or _INSTALLED_APK_RE.search(lowered)) and not _PREVENTIVE_RECEIPT_RE.search(lowered):
        return {
            "stage": STAGE_POTENTIAL_EXPOSURE,
            "incident": {
                "type": "phishing" if _CLICKED_WITHOUT_DEBIT_RE.search(lowered) else "app_exposure",
                "urgency": "medium",
                "label_en": "Potential Link/App Exposure",
                "label_hi": "संभावित लिंक/ऐप जोखिम",
                "confidence": 0.65,
            },
            "is_emergency": False,
            "is_greeting_or_meta": False,
            "topics": topics,
        }

    # 7. Preventive receipt / verification prompt (QR refund offer, SMS link, APK request, email check, deepfake check)
    if _PREVENTIVE_RECEIPT_RE.search(lowered) or any(
        topics[k] for k in ("mentions_qr", "mentions_url", "mentions_email", "mentions_app", "mentions_deepfake", "mentions_pro")
    ):
        return {
            "stage": STAGE_PREVENTION,
            "incident": None,
            "is_emergency": False,
            "is_greeting_or_meta": False,
            "topics": topics,
        }

    # 8. Investment/cyberbullying keywords without confirmed debit yet
    if re.search(r"\b(investment|trading|crypto scam|ponzi|task scam)\b", lowered):
        return {
            "stage": STAGE_UNCLEAR,
            "incident": {
                "type": "investment_scam",
                "urgency": "medium",
                "label_en": "Investment/Job Scam",
                "label_hi": "निवेश/नौकरी धोखाधड़ी",
                "confidence": 0.5,
            },
            "is_emergency": False,
            "is_greeting_or_meta": False,
            "topics": topics,
        }

    return {
        "stage": STAGE_UNCLEAR,
        "incident": None,
        "is_emergency": False,
        "is_greeting_or_meta": False,
        "topics": topics,
    }


def assess_incident_context(
    message: str,
    history: Optional[Sequence] = None,
    is_greeting_or_meta: bool = False,
) -> Dict:
    """Assess incident stage, type, urgency, and tool topics across current turn + history."""
    curr = _assess_single_turn(message, is_greeting_or_meta=is_greeting_or_meta)
    topics = dict(curr["topics"])

    # Do not escalate explicit greetings, educational/hypothetical questions, or explicit preventive non-share statements
    if is_greeting_or_meta or topics["is_educational"]:
        return curr

    neg_share = bool(_NEGATED_SHARE_RE.search(message.lower()))
    if neg_share and curr["stage"] == STAGE_PREVENTION:
        return curr

    if not history:
        return curr

    # Aggregate user turns from history for multi-turn continuity & escalation
    recent_user_msgs = [t.content for t in history[-6:] if getattr(t, "role", "") == "user" and getattr(t, "content", "")]
    if not recent_user_msgs:
        return curr

    prev_assessment = None
    for past_msg in reversed(recent_user_msgs):
        past = _assess_single_turn(past_msg, is_greeting_or_meta=False)
        if past["stage"] in (STAGE_CONFIRMED_INCIDENT, STAGE_COMPROMISE, STAGE_POTENTIAL_EXPOSURE):
            prev_assessment = past
            break
        # Inherit primary topic if follow-up is short/ambiguous
        if prev_assessment is None and past["stage"] == STAGE_PREVENTION:
            prev_assessment = past

    # Escalate when current turn is ambiguous/follow-up OR adds loss on top of prior QR/link thread
    stage_rank = {
        STAGE_UNCLEAR: 0,
        STAGE_PREVENTION: 1,
        STAGE_POTENTIAL_EXPOSURE: 2,
        STAGE_COMPROMISE: 3,
        STAGE_CONFIRMED_INCIDENT: 4,
    }

    if curr["stage"] == STAGE_UNCLEAR and prev_assessment is not None:
        merged_topics = {k: topics[k] or prev_assessment["topics"].get(k, False) for k in topics}
        return {
            **prev_assessment,
            "topics": merged_topics,
        }

    # Combine recent history + current message for escalation (e.g. Turn 1 QR -> Turn 2 "I entered PIN and money gone")
    combined_text = " ".join(recent_user_msgs[-2:] + [message])
    combined = _assess_single_turn(combined_text, is_greeting_or_meta=False)
    if stage_rank[combined["stage"]] > stage_rank[curr["stage"]] and curr["stage"] != STAGE_PREVENTION:
        return combined

    # Inherit earlier tool context on secondary follow-ups within an incident
    if curr["stage"] in (STAGE_CONFIRMED_INCIDENT, STAGE_COMPROMISE) and prev_assessment:
        for tk in ("mentions_qr", "mentions_url", "mentions_email", "mentions_app", "mentions_deepfake"):
            topics[tk] = topics[tk] or prev_assessment["topics"].get(tk, False)
        curr["topics"] = topics

    return curr


# ─── Action Selection & Allowlist Sanitization ───────────────────────────────


def _make_feature_action(feature_id: str, language: str) -> Optional[dict]:
    spec = VEYRON_FEATURES.get(feature_id)
    if not spec:
        return None
    return {
        "type": "navigate",
        "featureId": spec.id,
        "target": spec.route,
        "label": spec.cta_hi if language == "हिंदी" else spec.cta_en,
        "category": "veyron_tool",
    }


def _make_external_action(resource_id: str, language: str) -> Optional[dict]:
    res = EXTERNAL_RESOURCES.get(resource_id)
    if not res:
        return None
    return {
        "type": res["type"],
        "featureId": res["id"],
        "target": res["target"],
        "label": res["label_hi"] if language == "हिंदी" else res["label_en"],
        "category": res["category"],
    }


def sanitize_recommended_actions(
    raw_actions: Sequence[dict],
    language: str = "English",
    stage: IncidentStage = STAGE_UNCLEAR,
    is_emergency: bool = False,
    explicit_pro_request: bool = False,
    max_items: int = 4,
) -> List[dict]:
    """
    Validate and normalize actions against Veyron's strict backend allowlist.
    Rejects unknown routes, unsafe URL schemes, duplicate targets, and promotional Pro cards during emergencies.
    """
    sanitized: List[dict] = []
    seen_targets = set()

    for item in raw_actions:
        if not isinstance(item, dict):
            continue
        raw_type = str(item.get("type", "")).strip().lower()
        raw_target = str(item.get("target", "")).strip()
        raw_feature_id = str(item.get("featureId", "") or item.get("feature_id", "")).strip()

        resolved: Optional[dict] = None

        if raw_feature_id and raw_feature_id in VEYRON_FEATURES:
            resolved = _make_feature_action(raw_feature_id, language)
        elif raw_feature_id and raw_feature_id in EXTERNAL_RESOURCES:
            resolved = _make_external_action(raw_feature_id, language)
        elif raw_type == "navigate":
            norm_route = raw_target.lstrip("#/").lower()
            spec = ALLOWLISTED_INTERNAL_ROUTES.get(norm_route)
            if spec:
                resolved = _make_feature_action(spec.id, language)
        elif raw_type in ("call", "link"):
            check_target = raw_target
            if raw_type == "link":
                parsed = urlparse(raw_target)
                if parsed.scheme != "https":
                    continue
                check_target = f"https://{parsed.netloc}".rstrip("/")
            match = ALLOWLISTED_EXTERNAL_TARGETS.get((raw_type, check_target))
            if match:
                resolved = _make_external_action(match["id"], language)

        if not resolved:
            continue

        # Never promote Veyron Pro during emergencies or without explicit user request
        if resolved.get("featureId") == "veyron_pro" and (is_emergency or not explicit_pro_request):
            continue

        # Never trigger helpline 1930 / Complaint Hub for pure prevention unless explicitly requested
        dedupe_key = (resolved["type"], resolved["target"])
        if dedupe_key in seen_targets:
            continue
        seen_targets.add(dedupe_key)
        sanitized.append(resolved)

        if len(sanitized) >= max_items:
            break

    return sanitized


def select_recommended_actions(
    assessment: Dict,
    language: str,
    candidate_actions: Optional[Sequence[dict]] = None,
) -> List[dict]:
    """Build prioritized, stage-appropriate, allowlisted actions for CyberSaathi responses."""
    stage: IncidentStage = assessment["stage"]
    incident: Optional[Dict] = assessment.get("incident")
    is_emergency: bool = bool(assessment.get("is_emergency"))
    topics: Dict[str, bool] = assessment.get("topics") or {}
    is_greeting = bool(assessment.get("is_greeting_or_meta"))

    raw: List[dict] = []

    if is_greeting and not incident:
        for fid in ("link_scanner", "qr_shield", "deepfake_detector"):
            act = _make_feature_action(fid, language)
            if act:
                raw.append(act)
        return sanitize_recommended_actions(raw, language, stage, False, topics.get("mentions_pro", False))

    if stage in (STAGE_CONFIRMED_INCIDENT, STAGE_COMPROMISE):
        inc_type = (incident or {}).get("type", "")
        if inc_type == "sextortion":
            for ext in ("icall_helpline", "cybercrime_portal"):
                act = _make_external_action(ext, language)
                if act:
                    raw.append(act)
            for fid in ("complaint_hub", "emergency_mode"):
                act = _make_feature_action(fid, language)
                if act:
                    raw.append(act)
        else:
            helpline = _make_external_action("helpline_1930", language)
            if helpline:
                raw.append(helpline)
            emerg = _make_feature_action("emergency_mode", language)
            if emerg:
                raw.append(emerg)
            comp = _make_feature_action("complaint_hub", language)
            if comp:
                raw.append(comp)
            if inc_type == "account_hack" or topics.get("mentions_email"):
                breach = _make_feature_action("email_breach", language)
                if breach:
                    raw.append(breach)
            else:
                portal = _make_external_action("cybercrime_portal", language)
                if portal:
                    raw.append(portal)
    elif stage == STAGE_POTENTIAL_EXPOSURE:
        if topics.get("mentions_qr"):
            act = _make_feature_action("qr_shield", language)
            if act:
                raw.append(act)
        if topics.get("mentions_url"):
            act = _make_feature_action("link_scanner", language)
            if act:
                raw.append(act)
        if topics.get("mentions_app"):
            act = _make_feature_action("app_checker", language)
            if act:
                raw.append(act)
        if topics.get("mentions_email"):
            act = _make_feature_action("email_breach", language)
            if act:
                raw.append(act)
    elif stage == STAGE_PREVENTION:
        if topics.get("mentions_qr"):
            raw.append(_make_feature_action("qr_shield", language))
        if topics.get("mentions_url"):
            raw.append(_make_feature_action("link_scanner", language))
        if topics.get("mentions_deepfake"):
            raw.append(_make_feature_action("deepfake_detector", language))
        if topics.get("mentions_app"):
            raw.append(_make_feature_action("app_checker", language))
        if topics.get("mentions_email"):
            raw.append(_make_feature_action("email_breach", language))
        if topics.get("mentions_rootcause"):
            raw.append(_make_feature_action("root_cause", language))
        if topics.get("is_report_howto") or (topics.get("mentions_complaint") and not any(
            topics.get(k) for k in ("mentions_qr", "mentions_url", "mentions_app", "mentions_deepfake")
        )):
            raw.append(_make_feature_action("complaint_hub", language))
            raw.append(_make_external_action("cybercrime_portal", language))
            raw.append(_make_external_action("helpline_1930", language))
        if topics.get("mentions_awareness") and not any(
            topics.get(k) for k in ("mentions_qr", "mentions_url", "mentions_app", "mentions_deepfake", "mentions_email", "is_report_howto")
        ):
            raw.append(_make_feature_action("awareness", language))
        if topics.get("mentions_pro"):
            raw.append(_make_feature_action("veyron_pro", language))

    if candidate_actions:
        raw.extend(candidate_actions)

    filtered = [r for r in raw if r]
    return sanitize_recommended_actions(
        filtered,
        language=language,
        stage=stage,
        is_emergency=is_emergency,
        explicit_pro_request=bool(topics.get("mentions_pro")),
        max_items=4,
    )
