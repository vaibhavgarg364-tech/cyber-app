import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Link2,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Globe,
  Shield,
  Clock,
  Info,
  Lock,
  Unlock,
  Zap,
  Database,
  Eye,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { scanLink } from '../api';
import { recordUserActivity } from '../lib/userStats';
import LinkForm from '../components/LinkForm';
import { PageHeader, PageShell, Surface } from '../components/ui/DesignSystem';

type OverallStatus = 'Trusted' | 'Low Risk' | 'Moderate Risk' | 'Suspicious' | 'Dangerous' | 'Blocked' | 'Unknown';

interface TechnicalCheck {
  check: string;
  passed: boolean;
  detail: string;
}

interface ScoreFactor {
  factor: string;
  impact: number;
}

interface ApiSourceStatus {
  configured: boolean;
  used: boolean;
  label: string;
}

interface ApiStatus {
  virustotal: ApiSourceStatus;
  google_safe_browsing: ApiSourceStatus;
  heuristics: ApiSourceStatus;
}

interface ScanResult {
  normalizedUrl: string;
  originalInput: string;
  hostname: string;
  overallStatus: OverallStatus;
  riskScore: number | null;
  confidencePercent: number | null;
  confidenceLabel: string;
  technicalChecks: TechnicalCheck[];
  scoreFactors: ScoreFactor[];
  threatIndicators: string[];
  apiStatus: ApiStatus;
  recommendations: string[];
  domainAge: string;
  connectionStatus: string;
  invalidDomain: boolean;
  maliciousCount: number;
  suspiciousCount: number;
  safeCount: number;
  undetectedCount: number;
  totalEngines: number;
}

const statusConfig: Record<
  OverallStatus,
  {
    icon: React.ElementType;
    color: string;
    border: string;
    bg: string;
    badge: string;
    labelHi: string;
  }
> = {
  Trusted: {
    icon: CheckCircle,
    color: 'text-emerald-700',
    border: 'border-emerald-200',
    bg: 'bg-emerald-50',
    badge: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    labelHi: 'विश्वसनीय',
  },
  'Low Risk': {
    icon: CheckCircle,
    color: 'text-emerald-700',
    border: 'border-emerald-200',
    bg: 'bg-emerald-50',
    badge: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    labelHi: 'कम जोखिम',
  },
  'Moderate Risk': {
    icon: AlertCircle,
    color: 'text-amber-800',
    border: 'border-amber-200',
    bg: 'bg-amber-50',
    badge: 'bg-amber-50 text-amber-800 border border-amber-200',
    labelHi: 'मध्यम जोखिम',
  },
  Suspicious: {
    icon: AlertTriangle,
    color: 'text-orange-700',
    border: 'border-orange-200',
    bg: 'bg-orange-50',
    badge: 'bg-orange-50 text-orange-700 border border-orange-200',
    labelHi: 'संदिग्ध',
  },
  Dangerous: {
    icon: XCircle,
    color: 'text-red-700',
    border: 'border-red-200',
    bg: 'bg-red-50',
    badge: 'bg-red-50 text-red-700 border border-red-200',
    labelHi: 'खतरनाक',
  },
  Blocked: {
    icon: Shield,
    color: 'text-rose-700',
    border: 'border-rose-200',
    bg: 'bg-rose-50',
    badge: 'bg-rose-50 text-rose-700 border border-rose-200',
    labelHi: 'प्रतिबंधित',
  },
  Unknown: {
    icon: Info,
    color: 'text-veyron-secondary',
    border: 'border-veyron-edge',
    bg: 'bg-veyron-surface',
    badge: 'bg-veyron-raised text-veyron-secondary border border-veyron-edge',
    labelHi: 'अज्ञात',
  },
};

function RiskGauge({ score }: { score: number }) {
  const { t } = useLang();
  const clampedScore = Math.min(100, Math.max(0, score));
  const color =
    clampedScore <= 10 ? '#047857'
    : clampedScore <= 25 ? '#0a8966'
    : clampedScore <= 45 ? '#b45309'
    : clampedScore <= 70 ? '#c2410c'
    : '#b91c1c';

  return (
    <div className="flex flex-col items-center gap-1 flex-shrink-0">
      <div className="relative w-20 h-20">
        <svg className="w-20 h-20 -rotate-90" viewBox="0 0 64 64">
          <circle cx="32" cy="32" r="26" fill="none" stroke="var(--border-hairline)" strokeWidth="5" />
          <circle
            cx="32" cy="32" r="26"
            fill="none"
            stroke={color}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={`${(clampedScore / 100) * 163.4} 163.4`}
            style={{ transition: 'stroke-dasharray 0.5s cubic-bezier(0.23, 1, 0.32, 1)' }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-veyron-ink font-semibold text-lg font-mono tabular-nums">{clampedScore}</span>
        </div>
      </div>
      <p className="text-veyron-muted text-[11px]">{t('Risk Score', 'जोखिम स्कोर')}</p>
    </div>
  );
}

function ConfidenceBar({ percent, label }: { percent: number; label: string }) {
  const { t } = useLang();
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-veyron-secondary text-xs">{t('Confidence', 'विश्वास स्तर')}</span>
        <span className="text-veyron-ink text-xs font-mono font-semibold tabular-nums">{percent}%</span>
      </div>
      <div className="w-full h-1.5 bg-veyron-canvas rounded-full overflow-hidden border border-veyron-line">
        <div
          className="h-full rounded-full bg-veyron-brand transition-[width] duration-500 ease-out-strong"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-veyron-muted text-xs mt-1.5 leading-snug">{label}</p>
    </div>
  );
}

function ResultSection({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <Surface className="p-5">
      <div className="flex items-center gap-2 mb-4 pb-2.5 border-b border-veyron-line">
        <Icon className="w-4 h-4 text-veyron-brand flex-shrink-0" strokeWidth={1.75} />
        <h3 className="text-veyron-ink text-sm font-medium">{title}</h3>
      </div>
      {children}
    </Surface>
  );
}

function CollapsibleSection({
  title,
  icon: Icon,
  children,
  defaultOpen = false,
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Surface className="overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-veyron-raised transition-colors"
      >
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-veyron-brand" strokeWidth={1.75} />
          <span className="text-veyron-ink text-sm font-medium">{title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-veyron-muted" /> : <ChevronDown className="w-4 h-4 text-veyron-muted" />}
      </button>
      {open && (
        <div className="px-5 pb-5 pt-2 border-t border-veyron-line">
          {children}
        </div>
      )}
    </Surface>
  );
}

export default function LinkScanner({ initialUrl = '' }: { initialUrl?: string }) {
  const [url, setUrl] = useState(initialUrl);
  const started = useRef(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState('');
  const { t } = useLang();

  const scan = useCallback(async (toSend: string) => {
    if (loading) return;
    const raw = url.trim();
    setLoading(true);
    setResult(null);
    setError('');

    try {
      const data = await scanLink(toSend);

      const overallStatus: OverallStatus = (() => {
        if (data.overall_status) {
          return Object.prototype.hasOwnProperty.call(statusConfig, data.overall_status)
            ? data.overall_status as OverallStatus : 'Unknown';
        }
        const v = data.verdict?.toLowerCase();
        if (v === 'safe' || v === 'malware-free') return 'Low Risk';
        if (v === 'suspicious' || v === 'moderate') return 'Suspicious';
        if (v === 'dangerous' || v === 'malicious') return 'Dangerous';
        return 'Unknown';
      })();

      const vtStats = data.virusTotal?.stats || {};
      const maliciousCount = Number(data.malicious_count ?? vtStats.malicious ?? 0);
      const suspiciousCount = Number(data.suspicious_count ?? vtStats.suspicious ?? 0);
      const safeCount = Number(data.safe_count ?? vtStats.harmless ?? 0);
      const undetectedCount = Number(data.undetected_count ?? vtStats.undetected ?? 0);
      const totalEngines = Number(data.total_engines ?? 0);

      const apiStatus: ApiStatus = {
        heuristics: { configured: true, used: Boolean(data.technical_checks?.length), label: t('Local checks', 'स्थानीय जाँच') },
        virustotal: {
          configured: Boolean(data.virusTotal?.configured),
          used: totalEngines > 0,
          label: 'VirusTotal',
        },
        google_safe_browsing: {
          configured: Boolean(data.googleSafeBrowsing?.configured),
          used: Boolean(data.googleSafeBrowsing?.used),
          label: 'Google Safe Browsing',
        },
        ...data.api_status,
      };

      const technicalChecks: TechnicalCheck[] = Array.isArray(data.technical_checks)
        ? data.technical_checks
        : [];

      const scoreFactors: ScoreFactor[] = Array.isArray(data.score_factors)
        ? data.score_factors
        : [];

      const threatIndicators: string[] = Array.isArray(data.threat_indicators)
        ? data.threat_indicators
        : (Array.isArray(data.threats) ? data.threats : []);

      const recommendations: string[] = Array.isArray(data.recommendations) && data.recommendations.length > 0
        ? data.recommendations
        : [t('Confirm the link with the sender before opening it.', 'खोलने से पहले भेजने वाले से लिंक की पुष्टि करें।')];

      const confidencePercent = typeof data.confidence_percent === 'number' ? data.confidence_percent
        : typeof data.confidence === 'number' ? Math.round(data.confidence * 100) : null;
      const confidenceLabel = data.confidence_label ?? '';

      // A blocked or inconclusive scan gives no assurance that the link is safe.
      const verdict = overallStatus === 'Dangerous' ? 'dangerous'
        : overallStatus === 'Low Risk' || overallStatus === 'Trusted' ? 'safe' : 'suspicious';
      const statusLabel = t(overallStatus, statusConfig[overallStatus].labelHi);
      recordUserActivity('link', verdict, t('Link check · ', 'लिंक जाँच · ') + statusLabel);

      let parsedHost = raw;
      try {
        parsedHost = data.hostname ?? new URL(toSend).hostname;
      } catch {
        parsedHost = data.hostname ?? raw;
      }

      setResult({
        normalizedUrl: data.normalized_url ?? toSend,
        originalInput: data.original_input ?? raw,
        hostname: parsedHost,
        overallStatus,
        riskScore: typeof data.risk_score === 'number' ? data.risk_score : null,
        confidencePercent,
        confidenceLabel,
        technicalChecks,
        scoreFactors,
        threatIndicators,
        apiStatus,
        recommendations,
        domainAge: data.domainInfo?.age || 'Unknown',
        connectionStatus: data.connection_status || (data.invalid_domain ? 'Unreachable' : 'Unknown'),
        invalidDomain: Boolean(data.invalid_domain),
        maliciousCount,
        suspiciousCount,
        safeCount,
        undetectedCount,
        totalEngines,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Failed to scan link.', 'लिंक स्कैन नहीं हो सका।'));
    } finally {
      setLoading(false);
    }
  }, [url, loading, t]);

  // Only the explicit dashboard submit carries an initial URL. Hash links never launch scans.
  useEffect(() => {
    if (initialUrl && !started.current) {
      started.current = true;
      void scan(initialUrl);
    }
  }, [initialUrl, scan]);

  const sc = result ? statusConfig[result.overallStatus] ?? statusConfig['Unknown'] : null;

  return (
    <PageShell maxWidth="3xl">
      <PageHeader
        icon={Link2}
        title={t('Link scanner', 'लिंक स्कैनर')}
        subtitle={t(
          'Check for phishing, unsafe redirects and other warning signs before opening a link.',
          'लिंक खोलने से पहले फ़िशिंग, असुरक्षित रीडायरेक्ट और खतरे के दूसरे संकेत देखें।'
        )}
      />
      <LinkForm value={url} loading={loading} onScan={scan}
        onChange={value => { setUrl(value); setResult(null); setError(''); }} />
      <span role="status" className="sr-only">
        {loading ? t('Scanning link', 'लिंक की जाँच जारी है') : result && sc && t(result.overallStatus, sc.labelHi)}
      </span>

      {error && (
        <div role="alert" className="mt-4 p-3.5 rounded-[10px] bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-700 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {result && sc && (
        <div className="mt-8 space-y-4 [overflow-wrap:anywhere]">
          {/* Overall Verdict */}
          <div className={`border rounded-card p-5 sm:p-6 ${sc.border} ${sc.bg}`}>
            <div className="flex flex-col sm:flex-row items-start gap-5">
              <div className="flex items-center gap-4">
                <div className="flex flex-col items-center gap-2 flex-shrink-0">
                  <sc.icon className={`w-9 h-9 ${sc.color}`} strokeWidth={1.75} />
                  <span className={`px-2.5 py-0.5 rounded-[6px] text-xs font-mono font-semibold whitespace-nowrap ${sc.badge}`}>
                    {t(result.overallStatus, sc.labelHi)}
                  </span>
                </div>
                {result.riskScore !== null && !['Unknown', 'Blocked'].includes(result.overallStatus) && <RiskGauge score={result.riskScore} />}
              </div>

              <div className="flex-1 min-w-0 w-full space-y-3">
                {['Unknown', 'Blocked'].includes(result.overallStatus)
                  ? <p className="text-sm">{t('The scan could not establish the risk of this link.', 'इस लिंक का जोखिम निर्धारित नहीं हो सका।')}</p>
                  : result.confidencePercent !== null && <ConfidenceBar percent={result.confidencePercent} label={result.confidenceLabel} />}

                <div className="space-y-1 pt-2 border-t border-veyron-line">
                  <div className="flex items-start gap-2 text-xs">
                    <span className="text-veyron-muted w-16 flex-shrink-0">{t('Input', 'इनपुट')}</span>
                    <span className="text-veyron-secondary font-mono truncate">{result.originalInput}</span>
                  </div>
                  <div className="flex items-start gap-2 text-xs">
                    <span className="text-veyron-muted w-16 flex-shrink-0">{t('Scanned', 'जाँचा गया')}</span>
                    <span className="text-veyron-brand font-mono truncate">{result.normalizedUrl}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Security Sources */}
          <ResultSection title={t('Security Sources', 'सुरक्षा स्रोत')} icon={Database}>
            <div className="space-y-2.5">
              {[
                result.apiStatus.heuristics,
                result.apiStatus.virustotal,
                result.apiStatus.google_safe_browsing,
              ].map((src) => (
                <div key={src.label} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {src.used
                      ? <CheckCircle className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                      : <XCircle className="w-4 h-4 text-veyron-muted flex-shrink-0" />
                    }
                    <span className={`text-sm ${src.used ? 'text-veyron-ink' : 'text-veyron-muted'}`}>
                      {src.label}
                    </span>
                  </div>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-[6px] font-mono ${
                      src.used
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-veyron-raised text-veyron-muted border border-veyron-line'
                    }`}
                  >
                    {src.used ? t('Used', 'उपयोग हुआ') : src.configured ? t('Not used', 'उपयोग नहीं हुआ') : t('Unavailable', 'अनुपलब्ध')}
                  </span>
                </div>
              ))}

              {result.totalEngines > 0 && (
                <div className="mt-3 pt-3 border-t border-veyron-line grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono tabular-nums">
                  <div className="bg-veyron-raised rounded-[8px] p-2">
                    <p className="text-red-700 font-semibold text-sm">{result.maliciousCount}</p>
                    <p className="text-veyron-muted text-[11px] font-sans">Malicious</p>
                  </div>
                  <div className="bg-veyron-raised rounded-[8px] p-2">
                    <p className="text-orange-700 font-semibold text-sm">{result.suspiciousCount}</p>
                    <p className="text-veyron-muted text-[11px] font-sans">Suspicious</p>
                  </div>
                  <div className="bg-veyron-raised rounded-[8px] p-2">
                    <p className="text-emerald-700 font-semibold text-sm">{result.safeCount}</p>
                    <p className="text-veyron-muted text-[11px] font-sans">Clean</p>
                  </div>
                  <div className="bg-veyron-raised rounded-[8px] p-2">
                    <p className="text-veyron-secondary font-semibold text-sm">{result.undetectedCount}</p>
                    <p className="text-veyron-muted text-[11px] font-sans">Undetected</p>
                  </div>
                </div>
              )}
            </div>
          </ResultSection>

          {/* Technical Checks */}
          <ResultSection title={t('Technical Checks', 'तकनीकी जाँच')} icon={Eye}>
            {result.technicalChecks.length > 0 ? (
              <div className="space-y-2.5">
                {result.technicalChecks.map((chk, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    {chk.passed
                      ? <CheckCircle className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
                      : <XCircle className="w-4 h-4 text-red-700 flex-shrink-0 mt-0.5" />
                    }
                    <div className="flex-1 min-w-0 text-sm">
                      <span className={`font-medium ${chk.passed ? 'text-veyron-ink' : 'text-red-700'}`}>
                        {chk.check}
                      </span>
                      <span className="text-veyron-secondary text-xs"> — {chk.detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-veyron-muted text-sm">{t('No detailed checks available.', 'विस्तृत जाँच उपलब्ध नहीं है।')}</p>
            )}
          </ResultSection>

          {/* Threat Indicators */}
          {result.threatIndicators.length > 0 && (
            <ResultSection title={t('Threat Indicators', 'खतरे के संकेतक')} icon={AlertTriangle}>
              <ul className="space-y-2">
                {result.threatIndicators.map((ind, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-400 flex-shrink-0 mt-2" />
                    <span className="text-veyron-secondary text-sm">{ind}</span>
                  </li>
                ))}
              </ul>
            </ResultSection>
          )}

          {/* Score Breakdown */}
          {result.scoreFactors.length > 0 && result.riskScore !== null && !['Unknown', 'Blocked'].includes(result.overallStatus) && (
            <CollapsibleSection title={t('Score Breakdown', 'स्कोर विवरण')} icon={Zap} defaultOpen={false}>
              <div className="space-y-2">
                {result.scoreFactors.map((f, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="text-veyron-secondary">{f.factor}</span>
                    <span className={`font-mono font-semibold tabular-nums ${f.impact > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                      {f.impact > 0 ? `+${f.impact}` : f.impact}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-veyron-line pt-2.5 mt-2.5">
                  <span className="text-veyron-ink text-sm font-medium">Total Risk Score</span>
                  <span className="text-veyron-ink font-semibold font-mono tabular-nums">{result.riskScore} / 100</span>
                </div>
              </div>
            </CollapsibleSection>
          )}

          {/* Domain Info */}
          <ResultSection title={t('Domain Information', 'डोमेन जानकारी')} icon={Globe}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-veyron-raised border border-veyron-line rounded-[10px] p-3">
                <p className="text-veyron-muted text-xs mb-1">{t('Hostname', 'होस्टनाम')}</p>
                <p className="text-veyron-ink text-sm font-mono truncate">{result.hostname}</p>
              </div>
              <div className="bg-veyron-raised border border-veyron-line rounded-[10px] p-3">
                <p className="text-veyron-muted text-xs mb-1">{t('Protocol', 'प्रोटोकॉल')}</p>
                <div className="flex items-center gap-1.5">
                  {result.normalizedUrl.startsWith('https')
                    ? <Lock className="w-3.5 h-3.5 text-emerald-700" />
                    : <Unlock className="w-3.5 h-3.5 text-orange-700" />
                  }
                  <span className={`text-sm font-mono font-medium ${result.normalizedUrl.startsWith('https') ? 'text-emerald-700' : 'text-orange-700'}`}>
                    {result.normalizedUrl.startsWith('https') ? 'HTTPS' : 'HTTP'}
                  </span>
                </div>
              </div>
              <div className="bg-veyron-raised border border-veyron-line rounded-[10px] p-3">
                <div className="flex items-center gap-1 mb-1">
                  <Clock className="w-3 h-3 text-veyron-muted" />
                  <p className="text-veyron-muted text-xs">{t('Domain Age', 'डोमेन आयु')}</p>
                </div>
                <p
                  className={`text-sm font-medium ${
                    result.domainAge.toLowerCase().includes('unknown')
                      ? 'text-veyron-secondary'
                      : result.domainAge.toLowerCase().includes('day') || result.domainAge.toLowerCase().includes('new')
                      ? 'text-red-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {result.domainAge}
                </p>
              </div>
              <div className="bg-veyron-raised border border-veyron-line rounded-[10px] p-3">
                <p className="text-veyron-muted text-xs mb-1">{t('Connection', 'कनेक्शन')}</p>
                <p className={`text-sm font-medium ${result.invalidDomain ? 'text-red-700' : 'text-veyron-secondary'}`}>
                  {result.connectionStatus}
                </p>
              </div>
            </div>
          </ResultSection>

          {/* Recommendations */}
          <ResultSection title={t('Recommendations', 'सिफारिशें')} icon={Shield}>
            <ul className="space-y-2">
              {result.recommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-2 ${
                      ['Dangerous', 'Suspicious'].includes(result.overallStatus) ? 'bg-orange-400' : 'bg-veyron-brand'
                    }`}
                  />
                  <span className="text-veyron-secondary text-sm leading-relaxed">{rec}</span>
                </li>
              ))}
            </ul>
          </ResultSection>
        </div>
      )}
    </PageShell>
  );
}
