import { useState } from 'react';
import { Mail, AlertTriangle, CheckCircle, XCircle, Shield, ExternalLink } from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { checkEmail } from '../api';
import { recordUserActivity } from '../lib/userStats';
import { ActionButton, PageHeader, PageShell, Surface } from '../components/ui/DesignSystem';

type Verdict = 'clean' | 'incomplete' | 'breached';

interface BreachRecord {
  name?: string;
  service?: string;
  date?: string;
  exposedData?: string[];
  exposed_data?: string[];
  source?: string;
}

interface SpamResult {
  verdict: Verdict;
  riskScore: number | null;
  breaches: BreachRecord[];
  warning: boolean;
  disposable: boolean;
}

const verdictConfig = {
  clean: {
    icon: CheckCircle,
    color: 'text-emerald-700',
    bg: 'bg-emerald-50 border-emerald-200',
    label: 'No matching breaches found',
    labelHi: 'कोई मेल खाता डेटा लीक नहीं मिला',
  },
  incomplete: {
    icon: AlertTriangle,
    color: 'text-amber-800',
    bg: 'bg-amber-50 border-amber-200',
    label: 'Check incomplete',
    labelHi: 'जाँच अधूरी है',
  },
  breached: {
    icon: XCircle,
    color: 'text-red-700',
    bg: 'bg-red-50 border-red-200',
    label: 'Breach records found',
    labelHi: 'डेटा लीक के रिकॉर्ड मिले',
  },
};

export default function SpamChecker() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SpamResult | null>(null);
  const [error, setError] = useState('');
  const { t } = useLang();

  async function check() {
    if (loading || !email.trim()) return;
    setLoading(true);
    setResult(null);
    setError('');
    try {
      const data = await checkEmail(email.trim());
      const rawBreaches = data.breaches ??
        (Array.isArray(data.breaches_found) ? data.breaches_found : data.breachesFoundRaw) ??
        data.breachesFound;
      // Older responses include account presence results in the breach list
      // and score. An active account by itself is not evidence of a leak.
      const records: BreachRecord[] = Array.isArray(rawBreaches) ? rawBreaches : [];
      const breaches = records.filter((b) =>
        b && (b.service || b.name) && b.source !== 'Digital Footprint (OSINT)' && b.date !== 'Active Account'
      );
      const clear = !data.warning && (data.is_safe ?? data.isSafe) === true &&
        data.breaches_found !== true && !data.breach_count && Array.isArray(rawBreaches) && records.length === 0;
      const verdict: Verdict = breaches.length ? 'breached' : clear ? 'clean' : 'incomplete';
      const score = data.risk_score ?? data.riskScore;
      if (verdict !== 'incomplete') {
        recordUserActivity(
          'email',
          verdict === 'clean' ? 'safe' : 'dangerous',
          breaches.length
            ? t('Breach records found', 'डेटा लीक के रिकॉर्ड मिले')
            : t('No matching breaches found', 'कोई मेल खाता डेटा लीक नहीं मिला')
        );
      }
      setResult({
        verdict,
        riskScore: verdict !== 'incomplete' && !data.warning && records.length === breaches.length &&
          Number.isFinite(score) ? score : null,
        breaches,
        warning: Boolean(data.warning),
        disposable: Boolean(data.disposable_domain),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to check email.';
      setError(
        message === 'Failed to fetch'
          ? t(
              'Cannot reach server right now. Please try again shortly.',
              'अभी सर्वर तक पहुंच नहीं हो पा रही है। कृपया थोड़ी देर बाद प्रयास करें।'
            )
          : message
      );
    } finally {
      setLoading(false);
    }
  }

  const vConf = result?.verdict ? verdictConfig[result.verdict] : null;

  return (
    <PageShell maxWidth="3xl">
      <PageHeader
        tool="spam"
        title={t('Email breach check', 'ईमेल ब्रीच चेकर')}
        subtitle={t(
          'Check whether your email address appears in a known data breach.',
          'जाँचें कि आपका ईमेल किसी ज्ञात डेटा ब्रीच में शामिल हुआ है या नहीं।'
        )}
      />

      {/* Input */}
      <Surface className="p-5 sm:p-6 mb-4">
        <label htmlFor="email-breach-input" className="text-veyron-secondary text-sm font-medium block mb-2.5">
          {t('Email address', 'ईमेल पता')}
        </label>
        <form className="flex flex-col sm:flex-row gap-3" onSubmit={(event) => { event.preventDefault(); check(); }}>
          <div className="flex-1 relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-veyron-muted" strokeWidth={1.75} />
            <input
              id="email-breach-input"
              type="email"
              required
              readOnly={loading}
              aria-describedby="email-breach-help"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setResult(null);
                setError('');
              }}
              placeholder="name@example.com"
              className="w-full v-input pl-10 pr-4 h-11 text-sm"
            />
          </div>
          <ActionButton
            variant="primary"
            size="md"
            type="submit"
            busyLabel={loading && t('Checking', 'जाँच जारी')}
            disabled={!email.trim()}
            className="h-11 px-5"
          >
            <Shield className="w-4 h-4" strokeWidth={1.75} />
            <span>{t('Check Email', 'ईमेल जांचें')}</span>
          </ActionButton>
        </form>
        <p id="email-breach-help" className="text-veyron-secondary text-xs leading-relaxed mt-3">
          {t(
            'Use your own email. Veyron shares it with lookup services and may save it with the result.',
            'अपना ही ईमेल दर्ज करें। Veyron इसे जाँच सेवाओं को भेजता है और नतीजे के साथ सहेज सकता है।'
          )}
        </p>
      </Surface>

      {error && (
        <div role="alert" className="mt-4 p-3.5 rounded-[10px] bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-700 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {result && vConf && (
        <div className={`mt-6 border rounded-card p-5 sm:p-6 ${vConf.bg}`}>
          <div className="flex flex-wrap items-center gap-3">
            <vConf.icon className={`w-6 h-6 ${vConf.color}`} strokeWidth={1.75} />
            <p role="status" className={`font-display text-xl font-semibold ${vConf.color}`}>
              {t(vConf.label, vConf.labelHi)}
            </p>
            {result.riskScore !== null && (
              <p className="sm:ml-auto text-sm text-veyron-secondary tabular-nums">
                {t('Risk score', 'जोखिम स्कोर')} · {result.riskScore}/100
              </p>
            )}
          </div>

          <p className="mt-3 text-veyron-ink text-sm leading-relaxed">
            {result.verdict === 'incomplete'
              ? t('We could not confirm whether your email was exposed. Try again later.', 'आपका ईमेल लीक हुआ है या नहीं, इसकी पुष्टि नहीं हो सकी। बाद में फिर कोशिश करें।')
              : result.verdict === 'clean'
              ? t('This check only covers records available to the services we queried.', 'इस जाँच में केवल उन सेवाओं के उपलब्ध रिकॉर्ड शामिल हैं जिनसे जानकारी माँगी गई थी।')
              : t('Change affected passwords, including any you reused, and enable two-factor authentication.', 'प्रभावित और दोबारा इस्तेमाल किए गए पासवर्ड बदलें और दो-स्तरीय सुरक्षा चालू करें।')}
          </p>
          {result.warning && (
            <p className="mt-2 text-amber-800 text-sm">{t(
              'Some sources were unavailable. These results may be incomplete.',
              'कुछ स्रोत उपलब्ध नहीं थे। नतीजे अधूरे हो सकते हैं।'
            )}</p>
          )}
          {result.disposable && (
            <p className="mt-2 text-amber-800 text-sm">{t(
              'This looks like a temporary email address. Avoid using it for sensitive accounts.',
              'यह अस्थायी ईमेल पता लगता है। इसे संवेदनशील खातों के लिए इस्तेमाल न करें।'
            )}</p>
          )}

          {result.breaches.length > 0 && (
            <div className="mt-5 border-t border-veyron-line pt-4">
              <h3 className="text-veyron-ink text-sm font-medium">
                {t('Matching records', 'मेल खाते रिकॉर्ड')} · {result.breaches.length}
              </h3>
              <ul className="divide-y divide-veyron-line">
                {result.breaches.map((breach, idx) => (
                  <li key={idx} className="py-3 text-sm text-veyron-secondary [overflow-wrap:anywhere]">
                    <span className="text-veyron-ink font-medium">{breach.service || breach.name}</span>
                    {breach.date && <span> · {breach.date}</span>}
                    {breach.source && <span> · {breach.source}</span>}
                    <p className="mt-1">{(breach.exposed_data || breach.exposedData || []).join(', ') || t('Exposed data unknown', 'लीक हुई जानकारी अज्ञात है')}</p>
                  </li>
                ))}
              </ul>
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-veyron-brand text-sm hover:text-veyron-deep transition-colors pt-1"
              >
                <span>{t('Report suspicious activity on cybercrime.gov.in', 'cybercrime.gov.in पर संदिग्ध गतिविधि रिपोर्ट करें')}</span>
                <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
              </a>
            </div>
          )}
        </div>
      )}

      {/* Safety Tips */}
      <section className="mt-12 pt-8 border-t border-veyron-line">
        <h2 className="font-display text-lg font-semibold text-veyron-ink mb-4">
          {t('Credential Protection Checklist', 'पासवर्ड एवं खाता सुरक्षा सूची')}
        </h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {[
            { pattern: t('Use unique passwords', 'अलग-अलग पासवर्ड रखें'), desc: t('Never reuse one password across banking, email, and social accounts.', 'बैंकिंग, ईमेल और सोशल खातों में एक ही पासवर्ड न दोहराएं।') },
            { pattern: t('Enable 2FA', '2FA चालू करें'), desc: t('Turn on two-factor authentication on your primary email and financial logins.', 'अपने मुख्य ईमेल और वित्तीय खातों पर दो-स्तरीय सुरक्षा चालू करें।') },
            { pattern: t('Watch for follow-up phishing', 'फ़िशिंग ईमेल से सावधान'), desc: t('Exposed emails often receive targeted scam messages shortly after leaks.', 'डेटा लीक के बाद धोखाधड़ी वाले ईमेल अक्सर बढ़ जाते हैं।') },
            { pattern: t('Audit active sessions', 'सक्रिय सत्र जांचें'), desc: t('Review logged-in devices and revoke unfamiliar sessions immediately.', 'लॉगिन किए गए उपकरणों की समीक्षा करें और अनजान सत्र हटाएं।') },
          ].map((item, i) => (
            <Surface key={i} className="p-4">
              <p className="text-veyron-ink text-sm font-medium mb-1">{item.pattern}</p>
              <p className="text-veyron-secondary text-xs leading-relaxed">{item.desc}</p>
            </Surface>
          ))}
        </div>
      </section>
    </PageShell>
  );
}
