import { useRef, useState } from 'react';
import { Smartphone, AlertTriangle, CheckCircle, XCircle, Shield, Info, AlertCircle, ExternalLink } from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { checkApp } from '../api';
import { recordUserActivity } from '../lib/userStats';
import { ActionButton, PageHeader, PageShell, Surface } from '../components/ui/DesignSystem';

type Verdict = 'listed' | 'suspicious' | 'fake' | 'unknown';

interface Permission {
  name: string;
  dangerous: boolean;
  reason: string;
}

interface AppResult {
  verdict: Verdict;
  appName: string;
  developer: string | null;
  packageId: string | null;
  rating: number | null;
  downloads: string | null;
  permissions: Permission[];
  risks: string[];
  officialAlternative?: string;
  officialPlayLink?: string | null;
  playStoreLink?: string | null;
  lookupStatus?: string;
}

const GOV_APPS: Record<string, { official: string; developer: string; pkg: string; link: string }> = {
  aadhaar: { official: 'Aadhaar', developer: 'UIDAI', pkg: 'in.gov.uidai.pehchaan', link: 'https://play.google.com/store/apps/details?id=in.gov.uidai.pehchaan' },
  maadhaar: { official: 'mAadhaar', developer: 'UIDAI', pkg: 'in.gov.uidai.mAadhaarPlus', link: 'https://play.google.com/store/apps/details?id=in.gov.uidai.mAadhaarPlus' },
  umang: { official: 'UMANG', developer: 'National e-Governance Division', pkg: 'in.gov.umang.negd.g2c', link: 'https://play.google.com/store/apps/details?id=in.gov.umang.negd.g2c' },
  digilocker: { official: 'DigiLocker', developer: 'National e-Governance Division', pkg: 'com.digilocker.android', link: 'https://play.google.com/store/apps/details?id=com.digilocker.android' },
  irctc: { official: 'IRCTC Rail Connect', developer: 'CRIS', pkg: 'cris.org.in.prs.ima', link: 'https://play.google.com/store/apps/details?id=cris.org.in.prs.ima' },
  bhim: { official: 'BHIM', developer: 'National Payments Corporation of India', pkg: 'in.org.npci.upiapp', link: 'https://play.google.com/store/apps/details?id=in.org.npci.upiapp' },
  'pm kisan': { official: 'PM Kisan', developer: 'Ministry of Agriculture', pkg: 'com.nic.pmkisan', link: 'https://play.google.com/store/apps/details?id=com.nic.pmkisan' },
  cowin: { official: 'CoWIN', developer: 'Ministry of Health and Family Welfare', pkg: 'com.cowin.gov.in', link: 'https://play.google.com/store/apps/details?id=com.cowin.gov.in' },
  'aarogya setu': { official: 'Aarogya Setu', developer: 'National Informatics Centre', pkg: 'nic.goi.aarogyasetu', link: 'https://play.google.com/store/apps/details?id=nic.goi.aarogyasetu' },
};

const verdictConfig = {
  listed: {
    icon: Smartphone,
    color: 'text-veyron-brand',
    bg: 'bg-veyron-surface border-veyron-line',
    label: 'Play Store listing found',
    labelHi: 'Play Store पर ऐप मिला',
  },
  unknown: {
    icon: Info,
    color: 'text-amber-800',
    bg: 'bg-amber-50 border-amber-200',
    label: 'Listing unconfirmed',
    labelHi: 'ऐप की पुष्टि नहीं हुई',
  },
  suspicious: {
    icon: AlertTriangle,
    color: 'text-amber-800',
    bg: 'bg-amber-50 border-amber-200',
    label: 'Review before installing',
    labelHi: 'संदिग्ध',
  },
  fake: {
    icon: XCircle,
    color: 'text-red-700',
    bg: 'bg-red-50 border-red-200',
    label: 'Possible impersonation',
    labelHi: 'नकली ऐप होने की आशंका',
  },
};

export default function AppChecker() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AppResult | null>(null);
  const [error, setError] = useState('');
  const { t } = useLang();

  async function check() {
    if (loading || !query.trim()) return;
    setLoading(true);
    setResult(null);
    setError('');
    try {
      const data = await checkApp(query.trim());
      const permissions: Permission[] = (data.permissions || []).map((p: { permission: string; riskLevel?: string; explanation?: string }) => ({
        name: p.permission,
        dangerous: p.riskLevel === 'high' || p.riskLevel === 'medium',
        reason: p.explanation || 'Permission review suggested.',
      }));

      // An "official" verdict can be based on popularity alone. Only report
      // the lookup outcome, while retaining any specific risk indicators.
      const verdict: Verdict = data.verdict === 'fake' ? 'fake'
        : data.lookupStatus !== 'confirmed' ? 'unknown'
        : data.verdict === 'official' ? 'listed'
        : data.verdict === 'suspicious' ? 'suspicious' : 'unknown';

      setResult({
        verdict,
        appName: data.appName || query.trim(),
        developer: data.developer && data.developer !== 'Unknown' && data.developer !== 'Official Government Source'
          ? data.developer : null,
        packageId: data.officialPackage && data.officialPackage !== 'Unknown' ? data.officialPackage : null,
        rating: typeof data.rating === 'number' ? data.rating : null,
        downloads: data.installs || data.downloads || null,
        permissions,
        risks: Array.isArray(data.risks) ? data.risks : [],
        officialAlternative: data.officialAlternatives?.[0]?.name,
        officialPlayLink:
          typeof data.officialAlternatives?.[0]?.playStoreLink === 'string' &&
          data.officialAlternatives[0].playStoreLink.startsWith('https://play.google.com/')
            ? data.officialAlternatives[0].playStoreLink
            : null,
        playStoreLink:
          typeof data.playStoreLink === 'string' && data.playStoreLink.startsWith('https://play.google.com/')
            ? data.playStoreLink
            : null,
        lookupStatus: data.lookupStatus,
      });
      if (data.lookupStatus === 'confirmed' && verdict !== 'unknown') {
        const label = verdictConfig[verdict];
        recordUserActivity(
          'app',
          verdict === 'fake' ? 'dangerous' : 'suspicious',
          verdict === 'listed'
            ? t('Listing found. Check the publisher’s identity.', 'ऐप मिला। प्रकाशक की पहचान जाँचें।')
            : t(label.label, label.labelHi)
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not check this app. Try again.', 'ऐप की जाँच नहीं हो सकी। फिर कोशिश करें।'));
    } finally {
      setLoading(false);
    }
  }

  const vConf = result?.verdict ? verdictConfig[result.verdict] : null;

  return (
    <PageShell maxWidth="3xl">
      <PageHeader
        tool="app"
        title={t('App checker', 'ऐप चेकर')}
        subtitle={t(
          'Review the developer, Play Store listing and permissions before you install an app.',
          'इंस्टॉल करने से पहले ऐप के डेवलपर, Play Store लिस्टिंग और अनुमतियों की जाँच करें।'
        )}
      />

      {/* Input */}
      <Surface className="p-5 sm:p-6 mb-4">
        <label htmlFor="app-checker-input" className="text-veyron-secondary text-sm font-medium block mb-2.5">
          {t('App name or Play Store link', 'ऐप का नाम या Play Store लिंक')}
        </label>
        <form className="flex flex-col sm:flex-row gap-3" onSubmit={(event) => { event.preventDefault(); check(); }}>
          <div className="flex-1 relative">
            <Smartphone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-veyron-muted" strokeWidth={1.75} />
            <input
              id="app-checker-input"
              ref={inputRef}
              aria-describedby="app-checker-help"
              readOnly={loading}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setResult(null);
                setError('');
              }}
              placeholder={t('e.g. DigiLocker', 'जैसे DigiLocker')}
              className="w-full v-input pl-10 pr-4 h-11 text-sm"
            />
          </div>
          <ActionButton
            variant="primary"
            size="md"
            type="submit"
            busyLabel={loading && t('Checking', 'जाँच जारी')}
            disabled={!query.trim()}
            className="h-11 px-5"
          >
            <Shield className="w-4 h-4" strokeWidth={1.75} />
            <span>{t('Check App', 'ऐप जांचें')}</span>
          </ActionButton>
        </form>
        <p id="app-checker-help" className="text-veyron-secondary text-xs leading-relaxed mt-3">
          {t('Similar names can lead to the wrong app. Paste its Google Play link when possible.', 'मिलते-जुलते नामों से गलत ऐप मिल सकता है। हो सके तो Google Play लिंक पेस्ट करें।')}
        </p>
      </Surface>

      {error && (
        <div role="alert" className="mt-4 p-3.5 rounded-[10px] bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-700 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {result && vConf && (
        <div className={`mt-8 border rounded-card p-5 sm:p-6 ${vConf.bg}`}>
          <div className="flex items-start gap-4 pb-5 mb-5 border-b border-veyron-line">
            <vConf.icon className={`w-9 h-9 ${vConf.color} flex-shrink-0`} strokeWidth={1.75} />
            <div className="flex-1 min-w-0">
              <p role="status" className={`font-display text-xl sm:text-2xl font-semibold ${vConf.color}`}>
                {t(vConf.label, vConf.labelHi)}
              </p>
              <p className="text-veyron-ink font-medium mt-0.5 [overflow-wrap:anywhere]">{result.appName}</p>
              <p className="text-veyron-secondary text-sm mt-1 [overflow-wrap:anywhere]">
                {t('Developer', 'डेवलपर')} · {result.developer || t('Unknown', 'अज्ञात')}
              </p>
              {result.packageId && (
                <p className="text-veyron-secondary font-mono text-xs mt-1 [overflow-wrap:anywhere]">{result.packageId}</p>
              )}
              {result.verdict === 'unknown' && (
                <p className="text-amber-800 text-sm mt-3">
                  {result.lookupStatus === 'not_found'
                    ? t('No matching Play Store listing was found.', 'Play Store पर मेल खाता ऐप नहीं मिला।')
                    : t('The Play Store check did not finish. Try again later.', 'Play Store की जाँच पूरी नहीं हुई। बाद में फिर कोशिश करें।')}
                </p>
              )}
            </div>
          </div>

          {result.lookupStatus === 'confirmed' && (
            <div className="grid grid-cols-2 gap-3 mb-5">
              <div className="bg-veyron-surface border border-veyron-line rounded-[10px] p-3.5 text-center">
                <p className="text-veyron-ink font-mono font-semibold text-sm tabular-nums">
                  {result.rating !== null ? `${result.rating.toFixed(1)} / 5` : '—'}
                </p>
                <p className="text-veyron-muted text-xs mt-0.5">{t('Rating', 'रेटिंग')}</p>
              </div>
              <div className="bg-veyron-surface border border-veyron-line rounded-[10px] p-3.5 text-center">
                <p className="text-veyron-ink font-mono font-semibold text-sm tabular-nums [overflow-wrap:anywhere]">
                  {result.downloads ?? '—'}
                </p>
                <p className="text-veyron-muted text-xs mt-0.5">{t('Installs', 'इंस्टॉल')}</p>
              </div>
            </div>
          )}

          {result.risks.length > 0 && result.risks[0] !== 'No major red flags detected.' && (
            <div className="mb-5 space-y-2">
              {result.risks.map((risk, i) => (
                <div key={i} className="flex items-start gap-2.5 bg-red-50 border border-red-200 rounded-[8px] px-3.5 py-2.5">
                  <AlertTriangle className="w-4 h-4 text-red-700 flex-shrink-0 mt-0.5" />
                  <p className="text-red-800 text-sm [overflow-wrap:anywhere]">{risk}</p>
                </div>
              ))}
            </div>
          )}

          {result.permissions.length > 0 && (
            <div className="mb-5">
              <p className="text-veyron-ink text-sm font-medium mb-3 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-800" strokeWidth={1.75} />
                <span>{t('Permission Audit', 'अनुमति ऑडिट')} ({result.permissions.length})</span>
              </p>
              <div className="space-y-2">
                {result.permissions.map((p, i) => (
                  <div
                    key={i}
                    className={`rounded-[10px] p-3 flex items-start gap-3 border ${
                      p.dangerous
                        ? 'bg-red-50 border-red-200'
                        : 'bg-veyron-surface border-veyron-line'
                    }`}
                  >
                    {p.dangerous ? (
                      <AlertTriangle className="w-4 h-4 text-red-700 flex-shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <p className={`text-sm font-mono font-medium ${p.dangerous ? 'text-red-800' : 'text-veyron-ink'}`}>{p.name}</p>
                      <p className="text-veyron-secondary text-xs mt-0.5">{p.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.verdict === 'fake' && (
            <div className="bg-red-50 border border-red-200 rounded-[10px] p-4 mb-4">
              <p className="text-red-700 font-medium text-sm mb-2">{t('If you installed a fake app', 'अगर आपने नकली ऐप इंस्टॉल किया है')}</p>
              <ol className="space-y-1.5">
                {[
                  t('Open Settings → Apps and select the app.', 'सेटिंग्स → ऐप्स में जाकर ऐप चुनें।'),
                  t('Revoke its permissions and uninstall it.', 'अनुमतियाँ हटाकर ऐप अनइंस्टॉल करें।'),
                  t('Change any passwords you entered in the app from a trusted device.', 'किसी भरोसेमंद डिवाइस से ऐप में डाले गए पासवर्ड बदलें।'),
                ].map((s, i) => (
                  <li key={i} className="text-veyron-secondary text-sm flex gap-2">
                    <span className="text-red-700 font-mono font-semibold flex-shrink-0">{i + 1}.</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {result.playStoreLink && result.verdict === 'listed' && (
            <div className="mb-4">
              <a
                href={result.playStoreLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-2 text-veyron-brand text-sm hover:text-veyron-deep transition-colors"
              >
                <span>{t('View listing on Google Play', 'Google Play पर देखें')}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {result.officialAlternative && result.verdict !== 'listed' && (
            <div className="bg-veyron-surface border border-veyron-line rounded-[10px] p-4 mb-4">
              <p className="text-veyron-secondary font-medium text-xs mb-1">{t('Suggested listing to compare', 'तुलना के लिए सुझाया गया ऐप')}</p>
              <p className="text-veyron-ink font-medium text-sm">{result.officialAlternative}</p>
              {result.officialPlayLink && (
                <a
                  href={result.officialPlayLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 mt-2 text-emerald-700 text-sm hover:text-emerald-800 transition-colors"
                >
                  <span>{t('View suggestion on Google Play', 'सुझाया गया ऐप Google Play पर देखें')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {(!result.playStoreLink || result.verdict === 'unknown') && (
            <div className="bg-veyron-surface border border-veyron-line rounded-[10px] p-4 mb-4">
              <a
                href={`https://play.google.com/store/search?q=${encodeURIComponent(result.appName)}&c=apps`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-veyron-brand text-xs hover:text-veyron-deep transition-colors"
              >
                <span>{t('Search on Google Play', 'Google Play पर खोजें')}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          <div className="bg-veyron-surface border border-veyron-line rounded-[10px] p-4">
            <p className="text-veyron-brand text-xs font-medium mb-1">{t('Recommended Action', 'अनुशंसित कार्रवाई')}</p>
            <p className="text-veyron-ink text-sm">{t(
              'Compare the developer and app link with the publisher’s website. Ratings and downloads alone cannot confirm the publisher’s identity.',
              'प्रकाशक की वेबसाइट से डेवलपर और ऐप लिंक का मिलान करें। केवल रेटिंग और डाउनलोड से प्रकाशक की पहचान की पुष्टि नहीं होती।'
            )}</p>
          </div>
        </div>
      )}

      {/* Gov App Quick Check */}
      <section className="mt-12 pt-8 border-t border-veyron-line">
        <h2 className="font-display text-lg font-semibold text-veyron-ink mb-4">
          {t('Choose a government app to check', 'जाँच के लिए सरकारी ऐप चुनें')}
        </h2>
        <div className="grid min-[420px]:grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
          {Object.entries(GOV_APPS).map(([key, val]) => (
            <button
              key={key}
              type="button"
              disabled={loading}
              onClick={() => {
                setQuery(val.official);
                setResult(null);
                setError('');
                inputRef.current?.focus();
              }}
              className="flex flex-col bg-veyron-surface hover:bg-veyron-raised border border-veyron-line hover:border-veyron-edge rounded-[10px] p-3.5 text-left transition-colors v-btn-press disabled:opacity-50 disabled:cursor-wait"
            >
              <p className="text-veyron-ink text-sm font-medium">{val.official}</p>
              <p className="text-veyron-muted text-xs leading-relaxed mt-0.5">{val.developer}</p>
            </button>
          ))}
        </div>
      </section>
    </PageShell>
  );
}
