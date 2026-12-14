import { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  CheckCircle,
  XCircle,
  Trophy,
  Eye,
  Lock,
  QrCode,
  TrendingDown,
  Landmark,
  AlertTriangle,
  Smartphone,
} from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { ActionButton, PageHeader, PageShell, Surface } from '../components/ui/DesignSystem';

const scamTypes = [
  {
    id: 'upi',
    title: 'UPI / QR Code Fraud',
    titleHi: 'UPI / QR कोड धोखाधड़ी',
    mechanism: 'Fraudsters share a QR code or payment request claiming it will deposit money into your account. Scanning it actually authorizes a debit from your account.',
    mechanismHi: 'धोखेबाज QR कोड या भुगतान अनुरोध साझा करते हैं, यह दावा करते हुए कि यह आपके खाते में पैसे जमा करेगा।',
    redFlags: ['Anyone asks you to scan QR to receive money', '"Payment failed, scan again"', 'Refund through QR code'],
    prevention: ['QR codes only debit money — never credit', 'Use UPI ID for receiving payments', 'Verify in your bank app'],
    tag: 'HIGH RISK',
    tagColor: 'bg-red-50 text-red-700 border-red-200',
  },
  {
    id: 'otp',
    title: 'OTP / Vishing Fraud',
    titleHi: 'OTP / विशिंग धोखाधड़ी',
    mechanism: 'Callers impersonate bank officials, police, or government employees. They create a false emergency (KYC expiry, account block) and ask for OTP to "solve" the issue.',
    mechanismHi: 'कॉलर बैंक अधिकारी, पुलिस या सरकारी कर्मचारी का रूप धरते हैं। झूठी आपात स्थिति बनाकर OTP मांगते हैं।',
    redFlags: ['Unsolicited call from "bank"', '"Your KYC will expire in 2 hours"', '"To unblock your account, share OTP"'],
    prevention: ['Banks NEVER ask for OTP', 'Hang up and call official number', 'Register on DND: 1909'],
    tag: 'VERY COMMON',
    tagColor: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  {
    id: 'job',
    title: 'Fake Job / Part-Time Task Scam',
    titleHi: 'फेक नौकरी / पार्ट-टाइम टास्क स्कैम',
    mechanism: 'Victims are recruited for "simple tasks" (like YouTube likes). Small initial payments build trust. Then victims are asked to invest larger amounts for "task upgrades" which disappear.',
    mechanismHi: 'पीड़ितों को "सरल कार्य" के लिए भर्ती किया जाता है। शुरुआती छोटे भुगतान विश्वास बनाते हैं, फिर बड़े निवेश के लिए कहा जाता है।',
    redFlags: ['Contacted on WhatsApp for work', '"Earn Rs 2000/day from home"', 'Asked to join Telegram channel for tasks'],
    prevention: ['No legitimate job requires advance payment', 'Verify company on MCA portal', 'Never invest to earn more'],
    tag: 'GROWING TREND',
    tagColor: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    id: 'sextortion',
    title: 'Sextortion / Deepfake Blackmail',
    titleHi: 'सेक्सटॉर्शन / डीपफेक ब्लैकमेल',
    mechanism: 'Unknown contacts initiate video calls or send messages. Screenshots or deepfake content is created. Victims are threatened with viral sharing unless payment is made.',
    mechanismHi: 'अज्ञात संपर्क वीडियो कॉल शुरू करते हैं। स्क्रीनशॉट या डीपफेक सामग्री बनाई जाती है। भुगतान न होने पर वायरल करने की धमकी दी जाती है।',
    redFlags: ['Unknown contact requests video call', 'Attractive profile with very few posts', '"I have your recording — pay or I share it"'],
    prevention: ['Never accept video calls from unknown numbers', 'DO NOT pay — it encourages more demands', 'Report on cybercrime.gov.in immediately'],
    tag: 'SENSITIVE',
    tagColor: 'bg-veyron-raised text-veyron-secondary border-veyron-edge',
  },
  {
    id: 'loan',
    title: 'Predatory Loan App Scam',
    titleHi: 'प्रीडेटरी लोन ऐप स्कैम',
    mechanism: 'Fake loan apps promise instant loans. After granting access to contacts and photos, they charge hidden fees and harass victims by sending morphed photos to all contacts.',
    mechanismHi: 'नकली लोन ऐप तत्काल ऋण का वादा करते हैं। संपर्कों और फ़ोटो तक पहुंच देने के बाद, वे छिपे शुल्क लगाते हैं और morphed फ़ोटो भेजकर परेशान करते हैं।',
    redFlags: ['Loan approved in 5 minutes', 'App requests access to contacts and photos', '"Processing fee" before loan disbursal'],
    prevention: ['Verify lender on RBI SACHET portal', 'Never grant contact/photo permissions to loan apps', 'Report to sachet.rbi.org.in'],
    tag: 'HIGH RISK',
    tagColor: 'bg-red-50 text-red-700 border-red-200',
  },
  {
    id: 'investment',
    title: 'Fake Investment / Crypto Scam',
    titleHi: 'नकली निवेश / क्रिप्टो स्कैम',
    mechanism: 'Sophisticated fake trading platforms show guaranteed returns. Small withdrawals work initially. Once large deposits are made, the platform freezes withdrawals claiming "taxes" or "upgrade fees".',
    mechanismHi: 'नकली ट्रेडिंग प्लेटफॉर्म गारंटीड रिटर्न दिखाते हैं। शुरुआत में छोटी निकासी होती है। बड़ी जमा के बाद प्लेटफॉर्म "टैक्स" का बहाना बनाकर निकासी बंद कर देता है।',
    redFlags: ['"Double your money in 30 days"', 'WhatsApp group with fake profit screenshots', 'Platform not registered with SEBI'],
    prevention: ['Verify with SEBI at sebi.gov.in', 'No legitimate investment guarantees returns', 'If you cannot withdraw easily — it is a scam'],
    tag: 'HIGH LOSS',
    tagColor: 'bg-red-50 text-red-700 border-red-200',
  },
];

const beginnerQuizImages = [
  { id: 1, isReal: false, imageUrl: 'https://images.pexels.com/photos/3184298/pexels-photo-3184298.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Look at the skin texture and hairline boundaries' },
  { id: 2, isReal: true, imageUrl: 'https://images.pexels.com/photos/774909/pexels-photo-774909.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Check natural lighting and shadow consistency' },
  { id: 3, isReal: false, imageUrl: 'https://images.pexels.com/photos/3769021/pexels-photo-3769021.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Notice the background and edge quality' },
  { id: 4, isReal: true, imageUrl: 'https://images.pexels.com/photos/1222271/pexels-photo-1222271.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Look at eye reflection and facial asymmetry' },
];

const intermediateQuizImages = [
  { id: 11, isReal: false, imageUrl: 'https://images.pexels.com/photos/1036623/pexels-photo-1036623.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Check facial edges around ears and neck' },
  { id: 12, isReal: true, imageUrl: 'https://images.pexels.com/photos/733872/pexels-photo-733872.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Observe texture consistency in skin and clothing' },
  { id: 13, isReal: false, imageUrl: 'https://images.pexels.com/photos/91227/pexels-photo-91227.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Compare object geometry and perspective' },
  { id: 14, isReal: true, imageUrl: 'https://images.pexels.com/photos/1130626/pexels-photo-1130626.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Check natural imperfections and asymmetry' },
];

const advancedQuizImages = [
  { id: 21, isReal: false, imageUrl: 'https://images.pexels.com/photos/1181244/pexels-photo-1181244.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Look for unnatural micro-details in eyes and teeth' },
  { id: 22, isReal: true, imageUrl: 'https://images.pexels.com/photos/614810/pexels-photo-614810.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Evaluate reflection behavior and texture noise' },
  { id: 23, isReal: false, imageUrl: 'https://images.pexels.com/photos/1092671/pexels-photo-1092671.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Inspect background detail coherence' },
  { id: 24, isReal: true, imageUrl: 'https://images.pexels.com/photos/774095/pexels-photo-774095.jpeg?auto=compress&cs=tinysrgb&w=600', hint: 'Check multi-point lighting realism' },
];

type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export default function Awareness() {
  const [expandedScam, setExpandedScam] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('beginner');
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizAnswer, setQuizAnswer] = useState<boolean | null>(null);
  const [imageState, setImageState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizCompleted, setQuizCompleted] = useState(false);
  const { t } = useLang();

  const activeQuizSet = useMemo(() => {
    const pool =
      difficulty === 'beginner'
        ? beginnerQuizImages
        : difficulty === 'intermediate'
        ? intermediateQuizImages
        : advancedQuizImages;
    return [...pool].sort(() => Math.random() - 0.5);
  }, [difficulty]);

  function handleQuizAnswer(answer: boolean) {
    const current = activeQuizSet[quizIndex];
    const correct = answer === current.isReal;
    setQuizAnswer(answer);
    if (correct) setQuizScore((s) => s + 1);
  }

  function nextQuestion() {
    if (quizIndex === activeQuizSet.length - 1) {
      setQuizCompleted(true);
      return;
    }
    setImageState('loading');
    setQuizIndex(i => i + 1);
    setQuizAnswer(null);
  }

  function resetQuiz(nextDifficulty: Difficulty = difficulty) {
    setImageState('loading');
    setAttempt(i => i + 1);
    setDifficulty(nextDifficulty);
    setQuizIndex(0);
    setQuizAnswer(null);
    setQuizScore(0);
    setQuizCompleted(false);
  }

  const currentQuiz = activeQuizSet[quizIndex];
  const canPromote = quizCompleted && quizScore / activeQuizSet.length >= 0.75 && difficulty !== 'advanced';
  const nextDifficulty: Difficulty = difficulty === 'beginner' ? 'intermediate' : 'advanced';

  const familyTips = [
    { tip: 'OTP is like your ATM PIN — NEVER share it with anyone, ever.', tipHi: 'OTP आपके ATM PIN की तरह है — इसे कभी किसी के साथ शेयर न करें।', icon: Lock },
    { tip: 'QR codes can only TAKE money. They cannot SEND money to you.', tipHi: 'QR कोड सिर्फ पैसे लेते हैं। वे आपको पैसे नहीं भेज सकते।', icon: QrCode },
    { tip: 'If someone promises guaranteed returns — it is 100% a scam.', tipHi: 'अगर कोई गारंटीड रिटर्न का वादा करे — यह 100% स्कैम है।', icon: TrendingDown },
    { tip: 'Real banks never call asking for passwords, PINs, or OTPs.', tipHi: 'असली बैंक कभी पासवर्ड, PIN या OTP के लिए कॉल नहीं करते।', icon: Landmark },
    { tip: 'If threatened online — do NOT pay. Report on cybercrime.gov.in.', tipHi: 'ऑनलाइन धमकी मिले — पैसे न दें। cybercrime.gov.in पर रिपोर्ट करें।', icon: AlertTriangle },
    { tip: 'Always download apps from official Play Store only. Never from WhatsApp.', tipHi: 'ऐप्स हमेशा आधिकारिक Play Store से डाउनलोड करें। WhatsApp से कभी नहीं।', icon: Smartphone },
  ];

  return (
    <PageShell maxWidth="4xl">
      <PageHeader
        icon={BookOpen}
        title={t('Awareness Center', 'जागरूकता केंद्र')}
        subtitle={t(
          'Learn common scam mechanisms, practice spotting synthetic media, and protect your family.',
          'आम धोखाधड़ी के तरीके समझें, सिंथेटिक मीडिया पहचानने का अभ्यास करें और परिवार को बचाएं।'
        )}
        accent="amber"
      />

      {/* Scam Library */}
      <section className="mb-14">
        <h2 className="font-display text-xl font-semibold text-veyron-ink mb-4">
          {t('Scam Type Library', 'स्कैम प्रकार लाइब्रेरी')}
        </h2>
        <div className="space-y-2.5">
          {scamTypes.map((scam) => {
            const expanded = expandedScam === scam.id;
            return (
              <Surface key={scam.id} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedScam(expanded ? null : scam.id)}
                  aria-expanded={expanded}
                  className="w-full flex items-center justify-between gap-4 p-4 text-left hover:bg-veyron-raised transition-colors"
                >
                  <div className="flex items-center flex-wrap gap-2.5 min-w-0">
                    <span className="text-veyron-ink font-medium text-sm">{t(scam.title, scam.titleHi)}</span>
                    <span className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded-[5px] border ${scam.tagColor}`}>
                      {scam.tag}
                    </span>
                  </div>
                  <ChevronRight className={`w-4 h-4 text-veyron-muted flex-shrink-0 transition-transform ${expanded ? 'rotate-90' : ''}`} />
                </button>

                {expanded && (
                  <div className="px-4 pb-5 border-t border-veyron-line pt-4 space-y-4">
                    <div>
                      <p className="text-veyron-muted text-xs font-medium mb-1">{t('How it works', 'कैसे काम करता है')}</p>
                      <p className="text-veyron-secondary text-sm leading-relaxed">{t(scam.mechanism, scam.mechanismHi)}</p>
                    </div>
                    <div>
                      <p className="text-red-700 text-xs font-medium mb-2">{t('Red Flags', 'खतरे के संकेत')}</p>
                      <ul className="space-y-1">
                        {scam.redFlags.map((flag, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm text-veyron-secondary">
                            <span className="text-red-700 font-mono font-semibold flex-shrink-0">!</span>
                            <span>{flag}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-emerald-700 text-xs font-medium mb-2">{t('Prevention', 'बचाव')}</p>
                      <ul className="space-y-1">
                        {scam.prevention.map((tip, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm text-veyron-secondary">
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0 mt-1" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </Surface>
            );
          })}
        </div>
      </section>

      {/* Deepfake Spotting Quiz */}
      <section className="mb-14">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Eye className="w-5 h-5 text-veyron-brand" strokeWidth={1.75} />
            <h2 className="font-display text-xl font-semibold text-veyron-ink">
              {t('Deepfake Spotting Quiz', 'डीपफेक पहचान क्विज़')}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['beginner', 'intermediate', 'advanced'] as Difficulty[]).map((lvl) => (
              <button
                key={lvl}
                aria-pressed={difficulty === lvl}
                type="button"
                onClick={() => resetQuiz(lvl)}
                className={`px-2.5 py-1 rounded-[6px] text-xs font-medium capitalize border transition-colors ${
                  difficulty === lvl
                    ? 'bg-veyron-raised text-veyron-ink border-veyron-edge'
                    : 'text-veyron-muted border-transparent hover:text-veyron-secondary'
                }`}
              >
                {lvl}
              </button>
            ))}
            <span className="text-veyron-muted font-mono text-xs pl-2 tabular-nums">
              {quizIndex + 1}/{activeQuizSet.length}
            </span>
          </div>
        </div>

        {!quizCompleted ? (
          <Surface className="p-5 sm:p-6">
            <p className="text-veyron-secondary text-sm mb-4">
              {t('Does this example look real or AI-generated? The quiz uses practice labels. The image sources have not been independently verified.',
                'क्या यह उदाहरण असली लगता है या AI से बना हुआ? यहाँ अभ्यास के लिए लेबल हैं। चित्रों के स्रोतों की स्वतंत्र पुष्टि नहीं हुई है।')}
            </p>
            <div className="relative mb-4 rounded-[10px] overflow-hidden border border-veyron-line">
              <img key={currentQuiz.id + '-' + attempt} src={currentQuiz.imageUrl}
                alt={t('Practice image', 'अभ्यास का चित्र')} loading="lazy" referrerPolicy="no-referrer"
                onLoad={() => setImageState('ready')} onError={() => setImageState('error')}
                className={imageState === 'error' ? 'hidden' : 'w-full h-64 sm:h-80 object-contain bg-veyron-canvas'} />
              {imageState === 'error' && (
                <div className="py-8 px-4 text-center">
                  <p role="status" className="mb-3 text-sm">{t('The practice image could not load.', 'अभ्यास का चित्र लोड नहीं हुआ।')}</p>
                  <ActionButton variant="secondary" onClick={() => { setImageState('loading'); setAttempt(i => i + 1); }}>
                    {t('Retry image', 'फिर कोशिश करें')}
                  </ActionButton>
                </div>
              )}
              {quizAnswer !== null && (
                <div className={`absolute inset-0 flex items-center justify-center ${quizAnswer === currentQuiz.isReal ? 'bg-emerald-950/60' : 'bg-red-950/60'}`}>
                  {quizAnswer === currentQuiz.isReal ? (
                    <CheckCircle className="w-14 h-14 text-white" />
                  ) : (
                    <XCircle className="w-14 h-14 text-white" />
                  )}
                </div>
              )}
            </div>

            {imageState === 'ready' && <>
              <div className="flex items-center gap-2.5 mb-4 p-3 bg-veyron-raised border border-veyron-line rounded-[8px]">
                <Eye className="w-4 h-4 text-veyron-brand flex-shrink-0" />
                <p className="text-veyron-secondary text-sm">{t('Hint:', 'संकेत:')} {currentQuiz.hint}</p>
              </div>

              {quizAnswer === null ? (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleQuizAnswer(true)}
                    className="h-11 bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-sm rounded-[8px] hover:bg-emerald-100 transition-colors v-btn-press"
                  >
                    {t('REAL', 'असली')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuizAnswer(false)}
                    className="h-11 bg-red-50 border border-red-200 text-red-700 font-semibold text-sm rounded-[8px] hover:bg-red-100 transition-colors v-btn-press"
                  >
                    {t('AI FAKE', 'AI नकली')}
                  </button>
                </div>
              ) : (
                <div className={`p-4 rounded-[10px] border ${quizAnswer === currentQuiz.isReal ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'}`}>
                  <p className={`font-semibold text-sm mb-1 ${quizAnswer === currentQuiz.isReal ? 'text-emerald-700' : 'text-red-700'}`}>
                    {quizAnswer === currentQuiz.isReal ? t('Matches the practice label', 'अभ्यास लेबल से मेल खाता है') : t('Different from the practice label', 'अभ्यास लेबल से अलग है')} ·{' '}
                    {currentQuiz.isReal ? t('Real', 'असली') : t('AI-generated', 'AI से बना हुआ')}
                  </p>
                  <p className="text-veyron-secondary text-sm">{t('Visual clues alone cannot establish where an image came from. Check the original source before sharing.', 'सिर्फ़ देखकर स्रोत तय नहीं कर सकते। साझा करने से पहले मूल स्रोत की जाँच करें।')}</p>
                  <ActionButton className="mt-3" onClick={nextQuestion}>
                    {quizIndex === activeQuizSet.length - 1 ? t('See score', 'स्कोर देखें') : t('Next image', 'अगला चित्र')}
                  </ActionButton>
                </div>
              )}
            </>}
          </Surface>
        ) : (
          <Surface className="p-8 text-center">
            <Trophy className="w-12 h-12 text-amber-800 mx-auto mb-3" strokeWidth={1.75} />
            <h3 className="font-display text-2xl font-semibold text-veyron-ink mb-2 tabular-nums">
              {quizScore}/{activeQuizSet.length} {t('labels matched', 'लेबल मिले')}
            </h3>
            <p className="text-veyron-secondary text-sm mb-6">
              {t('This score reflects agreement with the practice labels.', 'यह स्कोर अभ्यास लेबल से मेल दिखाता है।')}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <ActionButton variant="primary" size="md" onClick={() => resetQuiz()}>
                {t('Try Again', 'फिर कोशिश करें')}
              </ActionButton>
              {canPromote && (
                <ActionButton variant="secondary" size="md" onClick={() => resetQuiz(nextDifficulty)}>
                  {t(`Move to ${nextDifficulty}`, `${nextDifficulty} स्तर पर जाएं`)}
                </ActionButton>
              )}
            </div>
          </Surface>
        )}
      </section>

      {/* Shareable Tips */}
      <section>
        <h2 className="font-display text-xl font-semibold text-veyron-ink mb-4">
          {t('Share Awareness — Protect Your Family', 'जागरूकता फैलाएं — परिवार को बचाएं')}
        </h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {familyTips.map((item, i) => {
            const Icon = item.icon;
            return (
              <Surface key={i} className="p-4 flex items-start gap-3">
                <div className="w-8 h-8 rounded-[7px] bg-veyron-raised border border-veyron-line flex items-center justify-center text-veyron-brand flex-shrink-0">
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <p className="text-veyron-secondary text-sm leading-relaxed">{t(item.tip, item.tipHi)}</p>
              </Surface>
            );
          })}
        </div>
      </section>
    </PageShell>
  );
}
