import { useState } from 'react';
import { TrendingUp, Brain, Heart, Shield, ChevronRight, Info } from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { ActionButton, NoticeBanner, PageHeader, PageShell, Surface } from '../components/ui/DesignSystem';

interface Analysis {
  entryPoint: string;
  mechanism: string;
  psychTrick: string;
  validation: string;
  prevention: string[];
}

const scamPatterns: { keywords: string[]; result: Analysis }[] = [
  {
    keywords: ['upi', 'qr', 'paytm', 'gpay', 'phonepe', 'money', 'transfer', 'scan'],
    result: {
      entryPoint: 'UPI / QR Code Entry Point',
      mechanism: 'The scammer sent you a payment request disguised as a "receive money" QR code. Scanning it authorized a debit from your account instead of a credit. Many apps show a similar UI for both sending and receiving.',
      psychTrick: 'GREED + URGENCY — "Scan this QR to receive your refund/prize/payment." The promise of free money combined with time pressure disabled your critical thinking.',
      validation: 'Ye aapki galti nahi thi. Ye ek professionally engineered trap tha. Fraudsters practice these conversations hundreds of times before targeting you.',
      prevention: [
        'QR codes can ONLY debit money — never use them to "receive" payments',
        'Always verify payment requests by calling back on official numbers',
        'Use UPI PIN only when YOU initiate a payment',
        'Enable transaction SMS alerts from your bank',
        'Keep a low UPI transaction limit',
      ],
    },
  },
  {
    keywords: ['otp', 'call', 'bank', 'kyc', 'verify', 'account', 'block', 'update'],
    result: {
      entryPoint: 'Vishing (Voice Phishing) — Phone Call Attack',
      mechanism: 'A trained fraudster called posing as your bank official. They created a false emergency (KYC expiry, account block) and guided you to "resolve" it by sharing an OTP — which actually authorized a transaction.',
      psychTrick: 'AUTHORITY + FEAR — Fake official identity + fear of losing access to your money. Urgency ("you have 30 minutes") prevents you from thinking or verifying.',
      validation: 'Banks never call to ask for OTPs. This was a professionally designed social engineering attack. The scammer knew your name, possibly partial account details — making it seem legitimate.',
      prevention: [
        'Banks NEVER ask for OTP, CVV, or PIN over the phone — never',
        'Hang up and call back on the number on the back of your card',
        'Register on DND to reduce spam calls: 1909',
        'Add a mental rule: anyone asking for OTP = SCAMMER',
        'Use call recording to have evidence if scammed',
      ],
    },
  },
  {
    keywords: ['job', 'work', 'salary', 'earn', 'task', 'commission', 'investment', 'crypto', 'trading', 'profit', 'return'],
    result: {
      entryPoint: 'Fake Job / Investment Platform',
      mechanism: 'The scam worked in stages: first you were shown small real earnings to build trust. Then larger "investment" amounts were requested. The platform is fake — your "balance" exists only as numbers on a fraudulent website.',
      psychTrick: 'GREED + SOCIAL PROOF — "Others are making lakhs." Small initial payouts build trust. Once invested heavily, the platform disappears or demands more money for "withdrawal fees."',
      validation: 'Scammers invest months building your trust. They use professional websites, fake testimonials, and manipulated screenshots. This was not foolishness — it was sophisticated fraud.',
      prevention: [
        'Any scheme promising guaranteed returns above 2% monthly is likely a scam',
        'Verify company registration on MCA Portal before investing',
        'Never pay a "fee" to withdraw your own money',
        'Check SEBI and RBI registered entity lists',
        'Consult a SEBI-registered financial advisor',
      ],
    },
  },
  {
    keywords: ['video', 'nude', 'photo', 'blackmail', 'threat', 'share', 'intimate', 'sextortion', 'whatsapp call', 'nude call'],
    result: {
      entryPoint: 'Sextortion / Deepfake Blackmail',
      mechanism: 'An unknown contact initiated a video call. Screenshots were captured or deepfake was created. Threatening messages demand money to prevent sharing. This is a scripted, organized crime operation.',
      psychTrick: 'SHAME + FEAR — The scammer exploits social stigma. They claim to have your contacts and threaten viral exposure. The shame often prevents victims from reporting — exactly what scammers count on.',
      validation: 'You are one of thousands of victims of organized crime. Paying does NOT stop them — it signals you will pay more. The video/image may not even exist. You did nothing illegal. Reporting is the correct step.',
      prevention: [
        'Never accept video calls from unknown numbers',
        'Cover your camera for unknown calls',
        'If threatened — do NOT pay, do NOT respond',
        'Report immediately on cybercrime.gov.in',
        'Call iCall: 9152987821 for support — judgment-free',
        'Evidence: screenshot all messages before blocking',
      ],
    },
  },
  {
    keywords: ['app', 'install', 'apk', 'remote', 'anydesk', 'teamviewer', 'screen share', 'customer care'],
    result: {
      entryPoint: 'Remote Access Trojan / Fake Customer Care',
      mechanism: 'You were directed to install a "customer care" or "screen sharing" app. This gave the fraudster full control of your phone — they could see your banking apps, read OTPs, and authorize transactions without your knowledge.',
      psychTrick: 'AUTHORITY + HELPFULNESS — Posing as customer care, they "helped" you with a problem. Accepting screen share feels natural when you need support. The help is the trap.',
      validation: 'Legitimate customer care never asks you to install apps or share screens. This was a sophisticated impersonation attack. The fraudster likely had your number from a data breach.',
      prevention: [
        'Real customer care never asks to install any app',
        "Find official helpline numbers only from bank's official website",
        'Never share your screen with anyone for financial support',
        'Uninstall any screen-sharing apps immediately',
        'After such incident, factory reset your device',
      ],
    },
  },
];

function analyzeScam(desc: string): Analysis {
  const lower = desc.toLowerCase();
  for (const pattern of scamPatterns) {
    if (pattern.keywords.some((k) => lower.includes(k))) {
      return pattern.result;
    }
  }
  return {
    entryPoint: 'Social Engineering Attack',
    mechanism: 'Based on your description, this appears to be a sophisticated social engineering attack designed to exploit trust, urgency, or fear to extract money or personal information.',
    psychTrick: 'TRUST + URGENCY — Scammers create false relationships or emergencies to bypass rational decision-making. You were targeted because scammers identified a potential vulnerability.',
    validation: 'This was not your fault. Professional scam operations employ trained manipulators who work on hundreds of victims. The sophistication of the trap is what defines it, not the victim.',
    prevention: [
      'Verify all financial requests through official channels',
      'Take 24 hours before any financial decision from an unknown source',
      'When in doubt, call 1930 for guidance before acting',
      'Share awareness with family — older adults and first-time internet users are common targets',
      'Regularly check haveibeenpwned.com for email breaches',
    ],
  };
}

export default function RootCause() {
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const { t } = useLang();

  async function analyze() {
    if (!description.trim()) return;
    setLoading(true);
    setAnalysis(null);
    await new Promise((r) => setTimeout(r, 350));
    setAnalysis(analyzeScam(description));
    setLoading(false);
  }

  return (
    <PageShell maxWidth="3xl">
      <PageHeader
        icon={TrendingUp}
        title={t('Root Cause Explainer', 'कारण विश्लेषण')}
        subtitle={t(
          'Understand the entry point, social engineering tactic, and concrete prevention steps.',
          'हमले का तरीका, मनोवैज्ञानिक चाल और बचाव के सटीक कदम समझें।'
        )}
        accent="amber"
      />

      <NoticeBanner icon={Info} tone="info" className="mb-6">
        <p className="text-sm">
          {t(
            'Describe what happened in English, Hindi, or Hinglish. We break down the mechanism and how to guard against repeat attempts.',
            'जो हुआ वो हिंदी, अंग्रेजी या हिंगलिश में बताएं। हम तंत्र, मनोवैज्ञानिक चाल और बचाव बताएंगे।'
          )}
        </p>
      </NoticeBanner>

      <Surface className="p-5 sm:p-6 mb-4">
        <label htmlFor="rootcause-input" className="text-veyron-secondary text-sm font-medium block mb-2">
          {t('Describe what happened', 'क्या हुआ बताएं')}
        </label>
        <textarea
          id="rootcause-input"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            setAnalysis(null);
          }}
          placeholder={t(
            'e.g., Mujhe ek call aaya jo kehta tha main HDFC bank se hoon aur mera KYC update karna hai, unhone OTP manga...',
            'जैसे: मुझे एक कॉल आया जो कह रहा था मैं HDFC बैंक से हूं...'
          )}
          rows={4}
          className="w-full v-input px-3.5 py-3 text-sm resize-none"
        />
        <p className="text-veyron-muted text-xs mt-2">
          {t('Include: how they contacted you, what they asked for, and what action occurred.', 'बताएं: संपर्क का प्रकार, उन्होंने क्या मांगा, आपने क्या किया।')}
        </p>

        <div className="mt-4">
          <ActionButton
            variant="primary"
            size="md"
            onClick={analyze}
            busyLabel={loading && t('Analyzing', 'विश्लेषण जारी')}
            disabled={!description.trim()}
          >
            <Brain className="w-4 h-4" strokeWidth={1.75} />
            <span>{t('Analyze Root Cause', 'कारण विश्लेषण करें')}</span>
          </ActionButton>
        </div>
      </Surface>

      {!analysis && (
        <div className="mt-6">
          <p className="text-veyron-muted text-xs mb-2.5">{t('Quick examples', 'त्वरित उदाहरण')}</p>
          <div className="flex flex-wrap gap-2">
            {[
              'I scanned a QR code to receive money',
              'Someone called from bank asking for OTP',
              'Got a job offer with daily task commission',
              'Video call blackmail on WhatsApp',
            ].map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setDescription(ex)}
                className="px-3 py-1.5 bg-veyron-surface hover:bg-veyron-raised border border-veyron-line text-veyron-secondary hover:text-veyron-ink text-xs rounded-[7px] transition-colors"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}

      {analysis && (
        <div className="mt-8 space-y-3.5">
          <Surface className="p-5">
            <div className="flex items-center gap-2 mb-2">
              <ChevronRight className="w-4 h-4 text-amber-800" />
              <p className="text-amber-800 font-medium text-sm">{t('Entry Point Exploited', 'कौन सा रास्ता इस्तेमाल हुआ')}</p>
            </div>
            <p className="text-veyron-ink font-medium">{analysis.entryPoint}</p>
          </Surface>

          <Surface className="p-5">
            <div className="flex items-center gap-2 mb-2">
              <Brain className="w-4 h-4 text-veyron-brand" />
              <p className="text-veyron-brand font-medium text-sm">{t('How the Scam Worked', 'स्कैम कैसे काम किया')}</p>
            </div>
            <p className="text-veyron-secondary text-sm leading-relaxed">{analysis.mechanism}</p>
          </Surface>

          <Surface className="p-5">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="w-4 h-4 text-amber-800" />
              <p className="text-amber-800 font-medium text-sm">{t('Psychological Trick Used', 'मनोवैज्ञानिक चाल जो इस्तेमाल हुई')}</p>
            </div>
            <p className="text-veyron-secondary text-sm leading-relaxed">{analysis.psychTrick}</p>
          </Surface>

          <div className="bg-blue-50 border border-blue-200 rounded-card p-5">
            <div className="flex items-center gap-2 mb-2">
              <Heart className="w-4 h-4 text-veyron-brand" />
              <p className="text-veyron-deep font-medium text-sm">{t('This Was Not Your Fault', 'यह आपकी गलती नहीं थी')}</p>
            </div>
            <p className="text-veyron-ink text-sm leading-relaxed">{analysis.validation}</p>
          </div>

          <Surface className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <Shield className="w-4 h-4 text-emerald-700" />
              <p className="text-emerald-700 font-medium text-sm">{t('Prevention Steps', 'बचाव के कदम')}</p>
            </div>
            <ul className="space-y-2">
              {analysis.prevention.map((tip, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-veyron-secondary">
                  <span className="w-5 h-5 rounded-[6px] bg-emerald-50 text-emerald-700 text-xs font-mono flex items-center justify-center flex-shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </Surface>
        </div>
      )}
    </PageShell>
  );
}
