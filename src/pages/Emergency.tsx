import CopyButton from '../components/ui/CopyButton';
import { useEffect, useRef, useState } from 'react';
import {
  Phone,
  ChevronRight,
  ArrowLeft,
  AlertTriangle,
  CreditCard,
  PhoneCall,
  Smartphone,
  Briefcase,
  LifeBuoy,
  ShieldAlert,
} from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { canShareEmergencyDraft, shareEmergencyDraft } from '../lib/supabase';
import { ActionButton, Surface } from '../components/ui/DesignSystem';

interface EmergencyProps {
  onOpenChat: () => void;
  setPage: (page: string) => void;
}

type Step = 'calm' | 'select' | 'action' | 'draft';

const incidentTypes = [
  { id: 'upi', en: 'UPI / Bank Fraud', hi: 'UPI / बैंक धोखाधड़ी', icon: CreditCard },
  { id: 'otp', en: 'Fake Call / OTP Scam', hi: 'फेक कॉल / OTP स्कैम', icon: PhoneCall },
  { id: 'app', en: 'Fake App Installed', hi: 'फेक ऐप इंस्टॉल हुई', icon: Smartphone },
  { id: 'sextortion', en: 'Sextortion / Blackmail / Deepfake', hi: 'सेक्सटॉर्शन / ब्लैकमेल / डीपफेक', icon: AlertTriangle },
  { id: 'job', en: 'Fake Job / Investment Scam', hi: 'फेक नौकरी / निवेश स्कैम', icon: Briefcase },
  { id: 'other', en: 'Something Else', hi: 'कुछ और', icon: LifeBuoy },
];

const actionData: Record<string, { firstAction: { en: string; hi: string }; banks: { name: string; steps: string[] }[]; upi: { name: string; steps: string[] }[] }> = {
  upi: {
    firstAction: { en: 'Call 1930 immediately — do this in the next 5 minutes.', hi: 'तुरंत 1930 पर कॉल करें — अभी 5 मिनट में करें।' },
    banks: [
      { name: 'SBI', steps: ['Call 1800-11-2211', 'Say "Block account" / "Fraudulent transaction"', 'Request immediate hold on last transaction'] },
      { name: 'HDFC', steps: ['Call 1800-202-6161', 'Navigate to "Block account"', 'Use NetBanking → My Account → Report Fraud'] },
      { name: 'ICICI', steps: ['Call 1800-1080', 'Report unauthorized transaction', 'Block debit card via iMobile'] },
      { name: 'Axis', steps: ['Call 1800-419-5555', 'Request fraud block', 'Block via Axis Mobile App → Services'] },
      { name: 'PNB', steps: ['Call 1800-180-2222', 'Report fraud transaction', 'Visit branch with Aadhaar for urgent block'] },
      { name: 'Kotak', steps: ['Call 1860-266-2666', 'Report unauthorized transaction', 'Block via Kotak app → Service Requests'] },
    ],
    upi: [
      { name: 'PhonePe', steps: ['Open app → Help → Report a Fraud', 'Call PhonePe: 080-68727374', 'Block disputed transaction in app'] },
      { name: 'GPay', steps: ['Open GPay → Profile → Support', 'Report transaction as fraudulent', 'Contact your bank to reverse'] },
      { name: 'Paytm', steps: ['Open Paytm → Help & Support', '24/7 helpline: 0120-4456-456', 'Report Fraud under transaction details'] },
      { name: 'BHIM', steps: ['Call NPCI: 1800-120-1740', 'File complaint on bhimupi.com', 'Contact your linked bank immediately'] },
    ],
  },
  otp: {
    firstAction: { en: 'Do NOT share more OTPs. Call your bank to freeze your account now.', hi: 'और OTP शेयर न करें। अभी बैंक को कॉल करके खाता फ्रीज करें।' },
    banks: [
      { name: 'SBI', steps: ['Call 1800-11-2211 immediately', 'Say your OTP was shared with a fraudster', 'Request account freeze'] },
      { name: 'All Banks', steps: ['Call national helpline 1930', 'File report on cybercrime.gov.in', 'Change all passwords immediately'] },
    ],
    upi: [],
  },
  app: {
    firstAction: { en: 'Do NOT open the suspicious app. Revoke its permissions immediately.', hi: 'संदिग्ध ऐप न खोलें। तुरंत उसकी अनुमतियां रद्द करें।' },
    banks: [],
    upi: [
      { name: 'Revoke Permissions', steps: ['Settings → Apps → [App Name] → Permissions', 'Disable ALL permissions especially contacts, messages, camera', 'Then uninstall the app'] },
      { name: 'After Uninstall', steps: ['Change passwords on all accounts from a DIFFERENT device', 'Enable 2FA on all important accounts', 'Check bank account for unauthorized transactions'] },
    ],
  },
  sextortion: {
    firstAction: { en: 'Do NOT pay. Do NOT respond. Screenshot everything. You are not alone.', hi: 'पैसे न दें। जवाब न दें। सब कुछ स्क्रीनशॉट करें। आप अकेले नहीं हैं।' },
    banks: [],
    upi: [
      { name: 'Immediate Steps', steps: ['Block the sender on all platforms', 'Save all evidence — screenshots, chat logs', 'Report on cybercrime.gov.in → Report Other Cyber Crime'] },
      { name: 'Report & Support', steps: ['File complaint at cybercrime.gov.in', 'Call iCall for emotional support: 9152987821', 'Contact nearest cyber police station'] },
    ],
  },
  job: {
    firstAction: { en: 'Stop all communication with the fraudster. Do not send any more money.', hi: 'धोखेबाज से सभी संपर्क बंद करें। और पैसे न भेजें।' },
    banks: [
      { name: 'If Money Transferred', steps: ['Call 1930 immediately', 'Contact your bank to reverse transaction', 'File complaint on cybercrime.gov.in within 24 hours'] },
    ],
    upi: [
      { name: 'Evidence Collection', steps: ['Screenshot all conversations', 'Note down all phone numbers and account details', 'Save job offer documents as PDF'] },
    ],
  },
  other: {
    firstAction: { en: 'Call the National Cyber Helpline: 1930 — available 24/7.', hi: 'राष्ट्रीय साइबर हेल्पलाइन पर कॉल करें: 1930 — 24/7 उपलब्ध।' },
    banks: [],
    upi: [
      { name: 'Universal Steps', steps: ['Call 1930 for guidance', 'File on cybercrime.gov.in', 'Document everything — screenshots and details'] },
    ],
  },
};

const draftTemplates: Record<string, string> = {
  upi: `To,
The Station House Officer,
Cyber Crime Police Station

Subject: Complaint Regarding Online UPI/Banking Fraud

Respected Sir/Madam,

I, [YOUR FULL NAME], aged [AGE], residing at [YOUR ADDRESS], hereby lodge a formal complaint regarding an online financial fraud committed against me.

On [DATE], I was defrauded of Rs. [AMOUNT] through UPI/online banking. The fraudster [describe how contact was made]. I was misled into making the transfer/sharing my OTP under the false pretext of [reason given by fraudster].

Transaction Details:
- Date & Time: [DATE AND TIME]
- Amount: Rs. [AMOUNT]
- Transaction ID/UTR: [ID]
- Fraudster's Account/UPI: [DETAILS IF KNOWN]
- Phone Number Used: [NUMBER IF KNOWN]

I request you to:
1. Register an FIR against the fraudster
2. Initiate action to freeze the fraudster's account
3. Help recover the defrauded amount

I am attaching all relevant screenshots and transaction details.

Thanking you,
[YOUR FULL NAME]
[DATE]
[MOBILE NUMBER]`,

  otp: `To,
The Station House Officer,
Cyber Crime Police Station

Subject: Complaint Regarding OTP Fraud / Vishing Attack

Respected Sir/Madam,

I, [YOUR FULL NAME], residing at [YOUR ADDRESS], wish to report an OTP fraud committed against me.

On [DATE], I received a call from [PHONE NUMBER] claiming to be from [BANK/ORGANIZATION NAME]. The caller convinced me to share my OTP under the pretext of [reason given — KYC update/account verification/etc.].

After sharing the OTP, Rs. [AMOUNT] was debited from my account without my authorization.

I request an FIR be registered and appropriate action be taken against the fraudster.

Yours faithfully,
[YOUR FULL NAME]
[DATE]`,

  sextortion: `To,
The Station House Officer,
Cyber Crime Police Station

Subject: Complaint Regarding Sextortion/Cyber Blackmail

Respected Sir/Madam,

I, [YOUR FULL NAME], wish to report a case of cyber blackmail/sextortion.

I was contacted by a person/group via [PLATFORM — WhatsApp/Instagram/etc.] on [DATE]. They obtained [describe how — video call/photos/etc.] and are now threatening to share this content unless I pay Rs. [AMOUNT].

I have NOT made any payment. I am providing all available screenshots and communication evidence.

I request immediate action, including:
1. Identification and arrest of the perpetrators
2. Removal of any uploaded content
3. Legal protection for my privacy

I am attaching all evidence herewith.

Yours sincerely,
[YOUR FULL NAME]
[DATE]`,

  other: `To,
The Station House Officer,
Cyber Crime Police Station

Subject: Complaint Regarding Cyber Fraud

Respected Sir/Madam,

I, [YOUR FULL NAME], residing at [YOUR ADDRESS], wish to report a cyber fraud.

[DESCRIBE YOUR INCIDENT IN DETAIL — what happened, how, when, how much lost]

I request you to register an FIR and take appropriate legal action.

Yours faithfully,
[YOUR FULL NAME]
[DATE]
[CONTACT NUMBER]`,
};

const actionClass = 'w-full min-w-0 min-h-12 !h-auto py-2 !whitespace-normal';

function ShareDraft({ incidentType, draft }: { incidentType: string; draft: string }) {
  const { t } = useLang();
  const [agreed, setAgreed] = useState(false);
  const [status, setStatus] = useState<'idle' | 'sharing' | 'shared' | 'error'>('idle');

  async function share() {
    if (!agreed || status === 'sharing' || status === 'shared') return;
    setStatus('sharing');
    try {
      await shareEmergencyDraft(incidentType, draft);
      setStatus('shared');
    } catch {
      setStatus('error');
    }
  }

  return (
    <section className="mt-7 border-t border-veyron-line pt-5">
      <h3 className="font-medium text-sm">{t('Share with Veyron (optional)', 'वेरॉन के साथ साझा करें (वैकल्पिक)')}</h3>
      {status === 'shared' ? (
        <p role="status" className="mt-2 text-sm text-emerald-700">
          {t('Shared with Veyron. You still need to file your complaint separately.', 'वेरॉन के साथ साझा किया गया। आपको अपनी शिकायत अलग से दर्ज करनी होगी।')}
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-veyron-secondary leading-relaxed" id="share-details">
            {t(
              'Veyron will store the incident type, this unfilled template and a browser session ID in Supabase. Sharing here does not file a police complaint.',
              'वेरॉन घटना का प्रकार, यह खाली प्रारूप और ब्राउज़र सत्र आईडी Supabase में सहेजेगा। यहाँ साझा करने से पुलिस में शिकायत दर्ज नहीं होती।'
            )}
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-3">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                aria-describedby="share-details"
                className="w-4 h-4 shrink-0 accent-veyron-brand"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                disabled={status === 'sharing'}
              />
              {t('I agree to share these details.', 'मैं ये विवरण साझा करने के लिए सहमत हूँ।')}
            </label>
            <ActionButton variant="secondary" onClick={share} disabled={!agreed}
              busyLabel={status === 'sharing' && t('Sharing', 'साझा हो रहा है')}>
              {t('Share with Veyron', 'वेरॉन के साथ साझा करें')}
            </ActionButton>
          </div>
          {status === 'error' && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {t('Could not confirm sharing. You can still copy the draft.', 'साझा करने की पुष्टि नहीं हो सकी। आप फिर भी ड्राफ़्ट कॉपी कर सकते हैं।')}
            </p>
          )}
        </>
      )}
    </section>
  );
}

export default function Emergency({ onOpenChat, setPage }: EmergencyProps) {
  const [step, setStep] = useState<Step>('calm');
  const [selectedType, setSelectedType] = useState('');
  const { t } = useLang();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  function handleIncidentSelect(id: string) {
    setSelectedType(id);
    setStep('action');
  }

  const draft = draftTemplates[selectedType] || draftTemplates.other;
  const actions = actionData[selectedType] || actionData.other;
  const incident = incidentTypes.find((i) => i.id === selectedType);

  return (
    <div className="min-h-screen bg-veyron-canvas text-veyron-ink">
      {/* Calm grounding entry — zero blocking animation */}
      {step === 'calm' && (
        <div className="min-h-[100svh] flex flex-col items-center justify-center px-5 py-12">
          <div className="max-w-lg w-full text-center space-y-6">
            <div className="w-14 h-14 mx-auto rounded-[12px] bg-red-50 border border-red-200 flex items-center justify-center text-red-700">
              <ShieldAlert className="w-7 h-7" strokeWidth={1.75} />
            </div>

            <div className="space-y-3">
              <h1 ref={heading} tabIndex={-1} className="outline-none font-display text-3xl sm:text-4xl font-semibold text-veyron-ink tracking-tight">
                {t('Get help after a cyber incident', 'साइबर घटना के बाद मदद पाएँ')}
              </h1>
              <p className="text-base sm:text-lg text-veyron-secondary leading-relaxed">
                {t(
                  'Choose what happened to see your next steps and get a complaint template. If you lost money to fraud, call 1930 now.',
                  'आगे के कदम और शिकायत का प्रारूप देखने के लिए घटना चुनें। अगर धोखाधड़ी में पैसे गए हैं, तो अभी 1930 पर कॉल करें।'
                )}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-2">
              <ActionButton
                variant="danger"
                size="lg"
                onClick={() => setStep('select')}
                className={actionClass}
              >
                {t('Show next steps', 'अगले कदम देखें')}
              </ActionButton>
              <a
                href="tel:1930"
                className="inline-flex items-center justify-center gap-2 min-h-12 py-2 px-5 rounded-[10px] bg-veyron-raised border border-veyron-edge text-veyron-ink text-sm font-medium w-full sm:w-auto hover:bg-veyron-elevated transition-colors"
              >
                <Phone className="w-4 h-4 text-red-700" />
                <span>{t('Call 1930', '1930 पर कॉल करें')}</span>
              </a>
            </div>

            <button
              type="button"
              onClick={() => setPage('home')}
              className="text-xs text-veyron-muted hover:text-veyron-ink transition-colors pt-2"
            >
              {t('Return to Dashboard', 'डैशबोर्ड पर लौटें')}
            </button>
          </div>
        </div>
      )}

      {/* Select incident */}
      {step === 'select' && (
        <div className="max-w-2xl mx-auto px-4 pt-10 pb-12">
          <div className="flex items-center gap-3 mb-8">
            <button
              type="button"
              onClick={() => setStep('calm')}
              aria-label={t('Back', 'वापस जाएँ')}
              className="p-2 rounded-[8px] bg-veyron-surface border border-veyron-line text-veyron-secondary hover:text-veyron-ink"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 ref={heading} tabIndex={-1} className="outline-none font-display text-2xl font-semibold text-veyron-ink">
                {t('What happened?', 'क्या हुआ?')}
              </h2>
              <p className="text-veyron-secondary text-sm">{t('Choose the option that best describes your situation.', 'अपनी स्थिति से सबसे अधिक मेल खाने वाला विकल्प चुनें।')}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {incidentTypes.map((type) => {
              const Icon = type.icon;
              return (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => handleIncidentSelect(type.id)}
                  className="bg-veyron-surface hover:bg-veyron-raised border border-veyron-line hover:border-red-200 rounded-card p-5 text-left transition-colors group flex items-center justify-between gap-3 v-btn-press"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-[8px] bg-red-50 border border-red-200 flex items-center justify-center text-red-700 flex-shrink-0">
                      <Icon className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <p className="text-veyron-ink font-medium text-sm">{t(type.en, type.hi)}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-veyron-muted group-hover:text-veyron-ink flex-shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Action Panel */}
      {step === 'action' && (
        <div className="max-w-3xl mx-auto px-4 pt-10 pb-12">
          <div className="flex items-center gap-3 mb-8">
            <button
              type="button"
              onClick={() => setStep('select')}
              aria-label={t('Back', 'वापस जाएँ')}
              className="p-2 rounded-[8px] bg-veyron-surface border border-veyron-line text-veyron-secondary hover:text-veyron-ink"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 ref={heading} tabIndex={-1} className="outline-none font-display text-2xl font-semibold text-veyron-ink">
                {incident && t(incident.en, incident.hi)}
              </h2>
              <p className="text-veyron-secondary text-sm">{t('Start here, then prepare your complaint below.', 'यहाँ से शुरू करें और फिर नीचे अपनी शिकायत तैयार करें।')}</p>
            </div>
          </div>

          <div className="bg-red-50 border border-red-200 rounded-card p-5 mb-6 flex items-start gap-4">
            <AlertTriangle className="w-5 h-5 text-red-700 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-red-700 font-semibold text-xs font-mono uppercase tracking-wide mb-1">
                {t('DO THIS FIRST', 'पहले यह करें')}
              </p>
              <p className="text-veyron-ink font-medium">{t(actions.firstAction.en, actions.firstAction.hi)}</p>
              <a
                href="tel:1930"
                className="inline-flex items-center gap-2 mt-3 px-4 h-9 bg-red-700 hover:bg-red-800 text-white text-sm font-semibold rounded-[8px] transition-colors"
              >
                <Phone className="w-4 h-4" />
                <span>{t('Call 1930 Now', '1930 पर कॉल करें')}</span>
              </a>
            </div>
          </div>

          {actions.banks.length > 0 && (
            <div className="mb-6">
              <h3 className="text-veyron-ink text-sm font-medium mb-3">
                {t('Bank-wise Account Freeze Steps', 'बैंक-वार खाता फ्रीज कदम')}
              </h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {actions.banks.map((bank, i) => (
                  <Surface key={i} className="p-4">
                    <p className="text-red-700 font-semibold text-sm mb-2">{bank.name}</p>
                    <ol className="space-y-1">
                      {bank.steps.map((s, j) => (
                        <li key={j} className="text-veyron-secondary text-xs flex gap-2">
                          <span className="text-red-700 font-mono font-semibold flex-shrink-0">{j + 1}.</span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ol>
                  </Surface>
                ))}
              </div>
            </div>
          )}

          {actions.upi.length > 0 && (
            <div className="mb-6">
              <h3 className="text-veyron-ink text-sm font-medium mb-3">
                {selectedType === 'upi' ? t('UPI App Steps', 'UPI ऐप कदम') : t('Next Steps', 'अगले कदम')}
              </h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {actions.upi.map((item, i) => (
                  <Surface key={i} className="p-4">
                    <p className="text-veyron-ink font-semibold text-sm mb-2">{item.name}</p>
                    <ol className="space-y-1">
                      {item.steps.map((s, j) => (
                        <li key={j} className="text-veyron-secondary text-xs flex gap-2">
                          <span className="text-veyron-brand font-mono font-semibold flex-shrink-0">{j + 1}.</span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ol>
                  </Surface>
                ))}
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <ActionButton
              variant="danger"
              size="lg"
              onClick={() => setStep('draft')}
              className={actionClass}
            >
              <span>{t('Generate complaint draft', 'शिकायत का ड्राफ़्ट बनाएँ')}</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </ActionButton>
            <ActionButton variant="secondary" size="lg" onClick={onOpenChat} className={actionClass}>
              {t('Talk to CyberSaathi', 'CyberSaathi से बात करें')}
            </ActionButton>
            <ActionButton variant="ghost" size="lg" onClick={() => setPage('home')} className={actionClass + ' sm:col-span-2'}>
              {t('Return to dashboard', 'डैशबोर्ड पर लौटें')}
            </ActionButton>
          </div>
        </div>
      )}

      {/* Draft */}
      {step === 'draft' && (
        <div className="max-w-3xl mx-auto px-4 pt-10 pb-12">
          <div className="flex items-center gap-3 mb-8">
            <button
              type="button"
              onClick={() => setStep('action')}
              aria-label={t('Back', 'वापस जाएँ')}
              className="p-2 rounded-[8px] bg-veyron-surface border border-veyron-line text-veyron-secondary hover:text-veyron-ink"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 ref={heading} tabIndex={-1} className="outline-none font-display text-2xl font-semibold text-veyron-ink">
                {t('Your Complaint Draft', 'आपका शिकायत ड्राफ्ट')}
              </h2>
              <p className="text-veyron-secondary text-sm">
                {t(
                  'This draft was created on your device. Copy it, fill in the bracketed details and review it before filing.',
                  'यह ड्राफ़्ट आपके डिवाइस पर बना है। इसे कॉपी करें, कोष्ठकों में विवरण भरें और शिकायत दर्ज करने से पहले जाँचें।'
                )}
              </p>
            </div>
          </div>

          <Surface className="p-5 sm:p-6 mb-5">
            <pre lang="en" className="text-veyron-ink text-sm leading-relaxed whitespace-pre-wrap break-words font-sans">{draft}</pre>
          </Surface>

          <div className="grid sm:grid-cols-2 items-start gap-3 mb-3">
            <CopyButton text={draft} label={t('Copy complaint', 'शिकायत कॉपी करें')} variant="danger" size="lg" className={actionClass} />
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-12 px-3 py-2 text-center bg-veyron-surface hover:bg-veyron-raised border border-veyron-edge text-veyron-ink font-medium rounded-[10px] transition-colors text-sm"
            >
              {t('Open cybercrime.gov.in', 'cybercrime.gov.in खोलें')}
            </a>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <ActionButton variant="primary" size="lg" onClick={onOpenChat} className={actionClass}>
              {t('Continue with CyberSaathi', 'CyberSaathi के साथ जारी रखें')}
            </ActionButton>
            <ActionButton variant="secondary" size="lg" onClick={() => setPage('home')} className={actionClass}>
              {t('Return to dashboard', 'डैशबोर्ड पर लौटें')}
            </ActionButton>
          </div>
          {canShareEmergencyDraft && <ShareDraft incidentType={selectedType} draft={draft} />}
        </div>
      )}
    </div>
  );
}
