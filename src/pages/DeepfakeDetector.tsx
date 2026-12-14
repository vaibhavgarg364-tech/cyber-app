import CopyButton from '../components/ui/CopyButton';
import { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Link,
  AlertTriangle,
  CheckCircle,
  ShieldCheck,
  AlertCircle,
  Info,
  Camera,
  Cpu,
  Layers,
  ChevronDown,
  ChevronUp,
  LucideIcon,
  ShieldAlert,
} from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { detectDeepfake } from '../api';
import { recordUserActivity } from '../lib/userStats';
import { ActionButton, PageHeader, PageShell, Surface } from '../components/ui/DesignSystem';

export type DecisiveVerdict =
  | 'AUTHENTIC_PROVENANCE'
  | 'LIKELY_AUTHENTIC'
  | 'AI_GENERATED'
  | 'LIKELY_AI'
  | 'MANIPULATED'
  | 'UNCERTAIN';

type InputMode = 'upload' | 'link';

interface DetectionSignalRow {
  signal: string;
  score: number;
  detail: string;
}

interface DebugAnalysis {
  file_name: string;
  mime_type: string;
  file_size: number;
  sha256: string;
  original_image_dimensions: [number, number];
  original_image_format: string;
  metadata_fields_detected: number;
  c2pa_fields_detected: {
    c2pa_available?: boolean;
    c2pa_detected?: boolean;
    c2pa_valid?: boolean;
    claim_generator?: string | null;
    is_generative_ai?: boolean;
    is_camera_capture?: boolean;
    actions?: string[];
  };
  xmp_fields_detected: string[];
  exif_fields_detected: string[];
  camera_manufacturer: string | null;
  camera_model: string | null;
  software_tag: string | null;
  creator_tool: string | null;
  generator_tool: string | null;
  clip_available: boolean;
  clip_status: string;
  clip_raw_real_scores: Record<string, number>;
  clip_raw_ai_scores: Record<string, number>;
  clip_aggregate_score?: number | null;
  clip_confidence?: number | null;
  specialized_detector: {
    model_name: string;
    available: boolean;
    score: number;
    confidence: number;
    device: string;
    inference_time_ms?: number;
  };
  every_forensic_signal_score: Record<string, number>;
  forensic_aggregate_score: number;
  camera_provenance_score: number;
  ai_provenance_score: number;
  metadata_integrity_score: number;
  credential_validity_score: number;
  provenance_conflict_score: number;
  provenance_score: number;
  final_fusion_score: number;
  final_verdict: string;
  final_confidence: number;
  device: string;
  decision_hierarchy_level_triggered: string;
  verdict_reason: string;
  google_provenance: {
    google_provenance_detected: boolean;
    synthid_watermark_status: string;
    synthid_verification_api: string;
    details: string;
  };
}

interface AnalysisResult {
  verdict: DecisiveVerdict;
  verdictColor: string;
  verdictReason: string;
  confidence: number;
  aiProbability: number;
  manipulationRisk: number;
  confidenceLevel?: string;
  detectionSignals: DetectionSignalRow[];
  metadataStatus?: string;
  suspiciousIndicators: string[];
  reason: string;
  manipulation: string[];
  action: string;
  context?: string;
  debugAnalysis?: DebugAnalysis;
  provenance?: Record<string, unknown> | null;
}

const decisiveVerdictConfigs: Record<
  DecisiveVerdict,
  {
    icon: LucideIcon;
    color: string;
    border: string;
    bg: string;
    label: string;
    labelHi: string;
    badge: string;
    bar: string;
  }
> = {
  AUTHENTIC_PROVENANCE: {
    icon: ShieldCheck,
    color: 'text-emerald-700',
    border: 'border-emerald-200',
    bg: 'bg-emerald-50 border-emerald-200',
    label: 'AUTHENTIC PROVENANCE',
    labelHi: 'सत्यापित कैमरा प्रामाणिकता',
    badge: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    bar: 'bg-emerald-400',
  },
  LIKELY_AUTHENTIC: {
    icon: CheckCircle,
    color: 'text-veyron-brand',
    border: 'border-blue-200',
    bg: 'bg-blue-50 border-blue-200',
    label: 'LIKELY AUTHENTIC',
    labelHi: 'संभवतः प्रामाणिक फोटो',
    badge: 'bg-blue-50 border-blue-200 text-veyron-deep',
    bar: 'bg-veyron-brand',
  },
  AI_GENERATED: {
    icon: ShieldAlert,
    color: 'text-red-700',
    border: 'border-red-200',
    bg: 'bg-red-50 border-red-200',
    label: 'AI GENERATED',
    labelHi: 'AI जनित (सत्यापित साक्ष्य)',
    badge: 'bg-red-50 border-red-200 text-red-700',
    bar: 'bg-red-400',
  },
  LIKELY_AI: {
    icon: AlertTriangle,
    color: 'text-orange-700',
    border: 'border-orange-200',
    bg: 'bg-orange-50 border-orange-200',
    label: 'LIKELY AI GENERATED',
    labelHi: 'संभवतः AI जनित छवि',
    badge: 'bg-orange-50 border-orange-200 text-orange-700',
    bar: 'bg-orange-400',
  },
  MANIPULATED: {
    icon: AlertCircle,
    color: 'text-amber-800',
    border: 'border-amber-200',
    bg: 'bg-amber-50 border-amber-200',
    label: 'MANIPULATED / SPLICED',
    labelHi: 'छेड़छाड़ / संशोधित छवि',
    badge: 'bg-amber-50 border-amber-200 text-amber-800',
    bar: 'bg-amber-400',
  },
  UNCERTAIN: {
    icon: Info,
    color: 'text-veyron-secondary',
    border: 'border-veyron-edge',
    bg: 'bg-veyron-raised border-veyron-edge',
    label: 'UNCERTAIN / INCONCLUSIVE',
    labelHi: 'अनिर्णीत / पुनः जाँच आवश्यक',
    badge: 'bg-veyron-elevated border-veyron-edge text-veyron-secondary',
    bar: 'bg-slate-400',
  },
};

export default function DeepfakeDetector() {
  const MAX_FILE_MB = 25;
  const [mode, setMode] = useState<InputMode>('upload');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState('');
  const [showDebug, setShowDebug] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { t } = useLang();

  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
      setPreviewUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(file);
    setPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [file]);

  function handleSelectFile(nextFile: File | null) {
    if (loading) return;
    setFile(nextFile);
    setResult(null);
    setError('');
  }

  async function analyze() {
    if (loading) return;
    if (mode === 'upload' && !file) return;
    if (mode === 'link' && !url.trim()) return;
    if (mode === 'upload' && file && file.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`File size exceeds ${MAX_FILE_MB}MB. Please upload a smaller file.`);
      return;
    }
    setLoading(true);
    setResult(null);
    setError('');
    try {
      const data = await detectDeepfake(mode === 'upload' ? file : url.trim());
      const rawVerdict = String(data.verdict || 'UNCERTAIN').toUpperCase();

      let normalizedVerdict: DecisiveVerdict = 'UNCERTAIN';
      if (rawVerdict === 'AUTHENTIC_PROVENANCE') normalizedVerdict = 'AUTHENTIC_PROVENANCE';
      else if (rawVerdict === 'LIKELY_AUTHENTIC' || rawVerdict === 'REAL') normalizedVerdict = 'LIKELY_AUTHENTIC';
      else if (rawVerdict === 'AI_GENERATED') normalizedVerdict = 'AI_GENERATED';
      else if (rawVerdict === 'LIKELY_AI' || rawVerdict === 'LIKELY AI-GENERATED' || rawVerdict === 'FAKE')
        normalizedVerdict = 'LIKELY_AI';
      else if (rawVerdict === 'MANIPULATED') normalizedVerdict = 'MANIPULATED';
      else normalizedVerdict = 'UNCERTAIN';

      const calibRaw = Number(data.confidence_percent ?? data.confidenceScore ?? data.confidence ?? 0.50);
      const calibrationPct = Math.round(calibRaw <= 1 ? calibRaw * 100 : calibRaw);

      const signals: DetectionSignalRow[] = Array.isArray(data.detectionSignals)
        ? data.detectionSignals.map((row: { signal?: string; score?: number; detail?: string }) => ({
            signal: String(row.signal ?? ''),
            score: Number(row.score ?? 0),
            detail: String(row.detail ?? ''),
          }))
        : [];

      const indicators: string[] = Array.isArray(data.suspiciousIndicators)
        ? data.suspiciousIndicators.map((x: unknown) => String(x))
        : [];
      const chips = [...(data.findings || []), ...indicators].filter(Boolean);

      recordUserActivity(
        'deepfake',
        normalizedVerdict === 'AI_GENERATED' || normalizedVerdict === 'LIKELY_AI'
          ? 'dangerous'
          : normalizedVerdict === 'AUTHENTIC_PROVENANCE' || normalizedVerdict === 'LIKELY_AUTHENTIC'
            ? 'safe'
            : 'suspicious',
        data.details || 'Deepfake analysis completed.'
      );

      setResult({
        verdict: normalizedVerdict,
        verdictColor: data.verdict_color || 'yellow',
        verdictReason: data.verdict_reason || data.reason || 'Hierarchical media authentication completed.',
        confidence: Math.min(100, Math.max(0, calibrationPct)),
        aiProbability: Math.min(100, Math.max(0, Number(data.aiProbability ?? 0))),
        manipulationRisk: Math.min(100, Math.max(0, Number(data.manipulationRisk ?? 0))),
        confidenceLevel: typeof data.confidenceLevel === 'string' ? data.confidenceLevel : undefined,
        detectionSignals: signals,
        metadataStatus: typeof data.metadataStatus === 'string' ? data.metadataStatus : undefined,
        suspiciousIndicators: indicators,
        reason: data.details || data.verdict_reason || 'Multi-stage authentication complete.',
        manipulation: chips.length ? chips : data.recommendations || [],
        action: t(
          data.englishSummary || 'Review evidence before publishing or sharing.',
          data.hindiSummary || 'साझा करने से पहले साक्ष्यों की समीक्षा करें।'
        ),
        context: `${data.details} Source: ${data.mediaUrl || (file?.name || 'unknown')}`,
        debugAnalysis: data.debugAnalysis as DebugAnalysis | undefined,
        provenance: data.provenance,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deepfake analysis failed.');
    } finally {
      setLoading(false);
    }
  }


  const vConfig = result ? decisiveVerdictConfigs[result.verdict] : null;

  return (
    <PageShell maxWidth="4xl">
      <PageHeader
        tool="deepfake"
        title={t('Deepfake detector', 'डीपफेक डिटेक्टर')}
        subtitle={t(
          'Check an image or video for signs of AI generation or editing. A result alone cannot prove authenticity.',
          'फ़ोटो या वीडियो में AI से किए बदलावों के संकेत देखें। इस जाँच से अकेले प्रामाणिकता साबित नहीं होती।'
        )}
      />

      {/* Mode Switcher */}
      <div className="inline-flex max-w-full p-1 bg-veyron-surface border border-veyron-line rounded-[10px] mb-5">
        {[
          { mode: 'upload' as const, icon: Upload, en: 'Upload File', hi: 'फ़ाइल अपलोड' },
          { mode: 'link' as const, icon: Link, en: 'Paste URL', hi: 'URL डालें' },
        ].map((item) => {
          const active = mode === item.mode;
          return (
            <button
              key={item.mode}
              aria-pressed={active}
              disabled={loading}
              type="button"
              onClick={() => {
                setMode(item.mode);
                setResult(null);
                setError('');
              }}
              className={`inline-flex items-center gap-2 px-2.5 sm:px-4 h-10 rounded-[7px] text-sm font-medium transition-colors v-btn-press ${
                active
                  ? 'bg-blue-50 text-veyron-brand border border-blue-200'
                  : 'text-veyron-secondary hover:text-veyron-brand border border-transparent'
              }`}
            >
              <item.icon className="w-4 h-4" strokeWidth={1.75} />
              <span>{t(item.en, item.hi)}</span>
            </button>
          );
        })}
      </div>

      {/* Input Panel */}
      <Surface className="p-5 sm:p-6 mb-4">
        {mode === 'upload' ? (
          <div>
            <input
              ref={fileRef}
              disabled={loading}
              onClick={event => { event.currentTarget.value = ''; }}
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
              className="hidden"
              onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) handleSelectFile(dropped);
              }}
              className={`w-full border border-dashed rounded-[10px] p-6 sm:p-8 text-center transition-colors ${
                dragOver
                  ? 'border-veyron-brand bg-blue-50'
                  : 'border-veyron-edge hover:border-veyron-brand bg-veyron-canvas hover:bg-blue-50'
              }`}
            >
              {file ? (
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-left">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={file.name}
                      className="w-16 h-16 rounded-[8px] object-cover border border-veyron-line flex-shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-[8px] bg-veyron-raised border border-veyron-line flex items-center justify-center flex-shrink-0">
                      <Upload className="w-5 h-5 text-veyron-brand" />
                    </div>
                  )}
                  <div className="min-w-0 text-center sm:text-left">
                    <p className="text-sm font-medium text-veyron-ink [overflow-wrap:anywhere] sm:max-w-md">{file.name}</p>
                    <p className="text-xs font-mono text-veyron-muted mt-0.5 tabular-nums">
                      {(file.size / 1024 / 1024).toFixed(2)} MB · {t('Click or drop to replace', 'बदलने के लिए क्लिक करें')}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <div className="w-10 h-10 rounded-[8px] bg-veyron-raised border border-veyron-line flex items-center justify-center text-veyron-brand mb-3">
                    <Upload className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <p className="text-sm font-medium text-veyron-ink">
                    {t('Drop image or video here, or click to browse', 'छवि या वीडियो यहाँ डालें, या चुनने के लिए क्लिक करें')}
                  </p>
                  <p className="text-xs text-veyron-muted mt-1.5">
                    {t('Still images preferred — JPG, PNG, WEBP, MP4, MOV (max 25MB)', 'स्थिर छवि अनुशंसित — JPG, PNG, WEBP, MP4, MOV (अधिकतम 25MB)')}
                  </p>
                </div>
              )}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <label htmlFor="deepfake-url-input" className="text-sm font-medium text-veyron-secondary block">
              {t('Media URL', 'मीडिया URL')}
            </label>
            <input
              id="deepfake-url-input"
              readOnly={loading}
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setResult(null);
                setError('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && analyze()}
              placeholder="https://example.com/image.jpg"
              className="w-full v-input px-3.5 h-11 text-sm font-mono"
            />
          </div>
        )}
      </Surface>

      {/* Primary Action */}
      <ActionButton
        variant="primary"
        size="lg"
        onClick={analyze}
        busyLabel={loading && t('Checking media', 'मीडिया जाँच जारी')}
        disabled={mode === 'upload' ? !file : !url.trim()}
        className="w-full"
      >
        <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
        <span>{t('Check media', 'मीडिया जाँचें')}</span>
      </ActionButton>

      <details className="mt-5 text-sm text-veyron-secondary">
        <summary className="cursor-pointer text-veyron-brand">{t('How this check works', 'जाँच कैसे होती है')}</summary>
        <p className="mt-2 leading-relaxed">
          {t('Veyron sends the file or link to the server to inspect available content credentials, camera metadata and signs of synthetic media. Some edits leave no detectable traces. Use the original file when possible.',
             'फ़ाइल या लिंक सर्वर पर भेजा जाता है। उपलब्ध क्रेडेंशियल, कैमरा डेटा और कृत्रिम बदलावों की जाँच होती है। कुछ बदलाव पकड़ में नहीं आते। संभव हो तो मूल फ़ाइल चुनें।')}
        </p>
      </details>
      <span role="status" className="sr-only">{loading ? t('Checking media…', 'मीडिया जाँच जारी है…') : vConfig && t(vConfig.label, vConfig.labelHi)}</span>

      {error && (
        <div role="alert" className="mt-4 p-3.5 rounded-[10px] bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-700 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {result && vConfig && (
        <div className="mt-8 space-y-5">
          {/* Top Verdict Panel */}
          <Surface className="p-5 sm:p-6">
            <div className="flex items-start gap-4 pb-5 border-b border-veyron-line">
              <div className={`p-2.5 rounded-[10px] border flex-shrink-0 ${vConfig.bg}`}>
                <vConfig.icon className={`w-6 h-6 ${vConfig.color}`} strokeWidth={1.75} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-[6px] border text-xs font-mono font-semibold uppercase ${vConfig.badge}`}>
                    {vConfig.label}
                  </span>
                  <span className="text-xs text-veyron-muted font-mono tabular-nums">
                    {t('Signal Alignment:', 'सिग्नल संरेखण:')} <strong className="text-veyron-ink">{result.confidence}%</strong>
                  </span>
                </div>
                <h2 className={`font-display text-xl sm:text-2xl font-semibold ${vConfig.color} mt-2`}>
                  {t(vConfig.label, vConfig.labelHi)}
                </h2>
                <p className="text-sm text-veyron-secondary mt-1.5 leading-relaxed">{result.verdictReason}</p>
              </div>
            </div>

            {/* Signal Bars */}
            <div className="pt-5 space-y-3">
              {[
                {
                  label: t('AI Probability Index', 'AI संभाव्यता सूचकांक'),
                  value: result.aiProbability,
                  barClass: 'bg-orange-400',
                },
                {
                  label: t('Manipulation / Splicing', 'छेड़छाड़ / संपादन जोखिम'),
                  value: result.manipulationRisk,
                  barClass: 'bg-amber-400',
                },
                {
                  label: t('Ensemble Signal Score', 'एंसेंबल सिग्नल स्कोर'),
                  value: result.confidence,
                  barClass: vConfig.bar,
                },
              ].map((metric) => (
                <div key={metric.label} className="grid grid-cols-1 sm:grid-cols-[180px_1fr_48px] items-center gap-2 sm:gap-3">
                  <span className="text-xs text-veyron-secondary">{metric.label}</span>
                  <div className="h-2 bg-veyron-canvas rounded-full overflow-hidden border border-veyron-line">
                    <div
                      className={`h-full rounded-full ${metric.barClass} transition-[width] duration-500 ease-out-strong`}
                      style={{ width: `${metric.value}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono text-veyron-ink tabular-nums sm:text-right">
                    {metric.value}%
                  </span>
                </div>
              ))}
              <p className="text-[11px] text-veyron-muted pt-1">
                * {t('Confidence scores reflect heuristic signal alignment across stages, not calibrated statistical probabilities.', 'विश्वसनीयता स्कोर विभिन्न स्तरों के बीच सिग्नल संरेखण दर्शाते हैं, सांख्यिकीय संभावना नहीं।')}
              </p>
            </div>

            {/* Provenance & Hardware Breakdown */}
            <div className="border-t border-veyron-line pt-5 mt-5">
              <div className="flex items-center gap-2 mb-3">
                <Camera className="w-4 h-4 text-veyron-brand" strokeWidth={1.75} />
                <h3 className="text-sm font-medium text-veyron-ink">
                  {t('Level 1 & 2: Provenance & Hardware Inspection', 'स्तर 1 व 2: मूल व हार्डवेयर निरीक्षण')}
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 bg-veyron-raised border border-veyron-line rounded-[10px] space-y-1">
                  <span className="text-veyron-muted">{t('C2PA Content Credentials', 'C2PA कंटेंट क्रेडेंशियल्स')}</span>
                  <p className="font-medium text-veyron-ink">
                    {result.debugAnalysis?.c2pa_fields_detected?.c2pa_detected ? (
                      <span className="text-emerald-700">
                        Manifest Present ({result.debugAnalysis.c2pa_fields_detected.c2pa_valid ? 'Cryptographically Valid' : 'Invalid/Tampered'})
                      </span>
                    ) : (
                      <span className="text-veyron-secondary">Not Present / Stripped</span>
                    )}
                  </p>
                  {result.debugAnalysis?.c2pa_fields_detected?.claim_generator && (
                    <p className="text-[11px] text-veyron-muted truncate">
                      Claim: {result.debugAnalysis.c2pa_fields_detected.claim_generator}
                    </p>
                  )}
                </div>

                <div className="p-3.5 bg-veyron-raised border border-veyron-line rounded-[10px] space-y-1">
                  <span className="text-veyron-muted">{t('Camera Hardware EXIF', 'कैमरा हार्डवेयर EXIF')}</span>
                  <p className="font-medium text-veyron-ink truncate">
                    {result.debugAnalysis?.camera_manufacturer || result.debugAnalysis?.camera_model ? (
                      <span className="text-emerald-700">
                        {result.debugAnalysis.camera_manufacturer || ''} {result.debugAnalysis.camera_model || ''}
                      </span>
                    ) : (
                      <span className="text-veyron-secondary">No Camera EXIF (Stripped/Web)</span>
                    )}
                  </p>
                  <p className="text-[11px] text-veyron-muted font-mono tabular-nums">
                    EXIF tags: {result.debugAnalysis?.exif_fields_detected?.length || 0} fields
                  </p>
                </div>

                <div className="p-3.5 bg-veyron-raised border border-veyron-line rounded-[10px] space-y-1">
                  <span className="text-veyron-muted">{t('Google AI / SynthID', 'गूगल AI / SynthID')}</span>
                  <p className="font-medium text-veyron-ink">
                    {result.debugAnalysis?.google_provenance?.google_provenance_detected ? (
                      <span className="text-red-700">Google AI Provenance Confirmed</span>
                    ) : (
                      <span className="text-veyron-secondary">Not Detected</span>
                    )}
                  </p>
                  <p className="text-[11px] text-veyron-muted">
                    SynthID local API unavailable (requires cloud verification)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 text-xs">
                {[
                  { label: 'Camera Prov', value: result.debugAnalysis?.camera_provenance_score?.toFixed(3) ?? '0.000' },
                  { label: 'AI Prov', value: result.debugAnalysis?.ai_provenance_score?.toFixed(3) ?? '0.000' },
                  { label: 'Metadata Integrity', value: result.debugAnalysis?.metadata_integrity_score?.toFixed(3) ?? '0.500' },
                  { label: 'Prov Conflict', value: result.debugAnalysis?.provenance_conflict_score?.toFixed(3) ?? '0.000' },
                ].map((item) => (
                  <div key={item.label} className="bg-veyron-canvas px-3 py-2 rounded-[8px] border border-veyron-line">
                    <span className="text-veyron-muted block text-[11px]">{item.label}</span>
                    <span className="font-mono text-veyron-ink font-semibold tabular-nums">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Vision ML Models (Level 3 & 5) */}
            <div className="border-t border-veyron-line pt-5 mt-5">
              <div className="flex items-center gap-2 mb-3">
                <Cpu className="w-4 h-4 text-veyron-brand" strokeWidth={1.75} />
                <h3 className="text-sm font-medium text-veyron-ink">
                  {t('Level 3 & 5: Vision ML & Classifier Models', 'स्तर 3 व 5: विज़न ML व क्लासिफायर')}
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-veyron-raised border border-veyron-line rounded-[10px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-veyron-ink truncate">
                      Primary: {result.debugAnalysis?.specialized_detector?.model_name || 'Swin-Base AI Detector'}
                    </span>
                    <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded-[5px] bg-veyron-canvas text-veyron-secondary border border-veyron-line">
                      {result.debugAnalysis?.specialized_detector?.device || 'cpu'}
                    </span>
                  </div>
                  <p className="text-veyron-secondary">
                    Synthetic generation classifier (Swin-Base architecture).
                  </p>
                  <div className="flex items-center justify-between font-mono pt-1 text-veyron-secondary tabular-nums">
                    <span>
                      AI Prob: <strong className="text-veyron-ink">{((result.debugAnalysis?.specialized_detector?.score ?? 0.5) * 100).toFixed(1)}%</strong>
                    </span>
                    <span>
                      Latency: {result.debugAnalysis?.specialized_detector?.inference_time_ms ?? 0}ms
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-veyron-raised border border-veyron-line rounded-[10px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-veyron-ink">Secondary: CLIP ViT-B/32</span>
                    <span
                      className={`text-[10px] uppercase font-mono px-1.5 py-0.5 rounded-[5px] border ${
                        result.debugAnalysis?.clip_available
                          ? 'bg-blue-50 text-veyron-deep border-blue-200'
                          : 'bg-veyron-canvas text-veyron-muted border-veyron-line'
                      }`}
                    >
                      {result.debugAnalysis?.clip_status || 'MODEL_UNAVAILABLE'}
                    </span>
                  </div>
                  <p className="text-veyron-secondary">
                    Secondary prompt signal (weight ≤ 0.05). Uncalibrated for synthetic separation.
                  </p>
                  <div className="flex items-center justify-between font-mono pt-1 text-veyron-secondary tabular-nums">
                    <span>
                      Score:{' '}
                      <strong className="text-veyron-ink">
                        {result.debugAnalysis?.clip_available && typeof result.debugAnalysis?.clip_aggregate_score === 'number'
                          ? `${(result.debugAnalysis.clip_aggregate_score * 100).toFixed(1)}%`
                          : 'N/A'}
                      </strong>
                    </span>
                    <span>
                      Conf:{' '}
                      {result.debugAnalysis?.clip_available && typeof result.debugAnalysis?.clip_confidence === 'number'
                        ? `${(result.debugAnalysis.clip_confidence * 100).toFixed(1)}%`
                        : 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Forensic Signals Table (Level 4) */}
            {result.detectionSignals.length > 0 && (
              <div className="border-t border-veyron-line pt-5 mt-5">
                <div className="flex items-center gap-2 mb-3">
                  <Layers className="w-4 h-4 text-veyron-brand" strokeWidth={1.75} />
                  <h3 className="text-sm font-medium text-veyron-ink">
                    {t('Level 4: Forensic Signal Breakdown', 'स्तर 4: फॉरेंसिक संकेत विवरण')}
                  </h3>
                </div>
                <div className="rounded-[10px] border border-veyron-line overflow-x-auto text-xs">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-veyron-raised text-veyron-muted text-[11px]">
                      <tr>
                        <th className="px-3.5 py-2.5 font-medium">{t('Signal', 'संकेत')}</th>
                        <th className="px-3.5 py-2.5 font-medium w-24">{t('Score', 'स्कोर')}</th>
                        <th className="px-3.5 py-2.5 font-medium">{t('Physical / Statistical Meaning', 'भौतिक व सांख्यिकीय अर्थ')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-veyron-line">
                      {result.detectionSignals.map((row, i) => (
                        <tr key={`${row.signal}-${i}`} className="bg-veyron-canvas/50">
                          <td className="px-3.5 py-2.5 text-veyron-ink font-mono">{row.signal}</td>
                          <td className="px-3.5 py-2.5 text-amber-800 font-mono tabular-nums">{row.score.toFixed(3)}</td>
                          <td className="px-3.5 py-2.5 text-veyron-secondary">{row.detail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Indicators */}
            {result.manipulation.length > 0 && (
              <div className="mt-5 pt-4 border-t border-veyron-line">
                <p className="text-veyron-secondary text-xs font-medium mb-2">{t('Detected Indicators', 'चिन्हित संकेत')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {result.manipulation.map((m, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 bg-veyron-raised border border-veyron-line text-veyron-ink text-xs rounded-[6px]"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Recommendation */}
            <div className="bg-veyron-raised border border-veyron-line rounded-[10px] p-4 mt-5">
              <p className="text-veyron-brand text-xs font-medium mb-1">
                {t('Authentication Recommendation', 'प्रमाणीकरण अनुशंसा')}
              </p>
              <p className="text-veyron-ink text-sm leading-relaxed">{result.action}</p>
            </div>
          </Surface>

          {/* Developer Inspection Panel */}
          {result.debugAnalysis && (
            <Surface className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowDebug(!showDebug)}
                  className="flex items-center gap-3 text-left flex-1 min-w-0"
                  aria-expanded={showDebug}
                >
                  <Cpu className="w-4 h-4 text-veyron-muted flex-shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <h4 className="text-sm font-medium text-veyron-ink">
                      {t('Developer Inspection (Raw Debug Analysis)', 'डेवलपर निरीक्षण (रॉ डीबग विश्लेषण)')}
                    </h4>
                    <p className="text-xs text-veyron-muted font-mono truncate">
                      SHA-256: {result.debugAnalysis.sha256?.substring(0, 20)}… · {result.debugAnalysis.decision_hierarchy_level_triggered}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <CopyButton text={JSON.stringify(result.debugAnalysis, null, 2)} label={t('Copy JSON', 'JSON कॉपी करें')} />
                  <button
                    type="button"
                    onClick={() => setShowDebug(!showDebug)}
                    aria-label={showDebug ? 'Collapse debug panel' : 'Expand debug panel'}
                    className="p-1.5 rounded-[6px] text-veyron-muted hover:text-veyron-ink"
                  >
                    {showDebug ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {showDebug && (
                <div className="mt-4 pt-4 border-t border-veyron-line space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">
                    <div className="bg-veyron-canvas p-2.5 rounded-[8px] border border-veyron-line">
                      <span className="text-veyron-muted block text-[10px]">FILE NAME</span>
                      <span className="text-veyron-ink truncate block">{result.debugAnalysis.file_name}</span>
                    </div>
                    <div className="bg-veyron-canvas p-2.5 rounded-[8px] border border-veyron-line">
                      <span className="text-veyron-muted block text-[10px]">MIME / FORMAT</span>
                      <span className="text-veyron-brand block">{result.debugAnalysis.mime_type} ({result.debugAnalysis.original_image_format})</span>
                    </div>
                    <div className="bg-veyron-canvas p-2.5 rounded-[8px] border border-veyron-line">
                      <span className="text-veyron-muted block text-[10px]">SIZE / DIMS</span>
                      <span className="text-veyron-ink block tabular-nums">
                        {(result.debugAnalysis.file_size / 1024).toFixed(1)} KB ({result.debugAnalysis.original_image_dimensions.join('×')})
                      </span>
                    </div>
                    <div className="bg-veyron-canvas p-2.5 rounded-[8px] border border-veyron-line">
                      <span className="text-veyron-muted block text-[10px]">DEVICE</span>
                      <span className="text-emerald-700 block uppercase font-semibold">{result.debugAnalysis.device}</span>
                    </div>
                    <div className="bg-veyron-canvas p-2.5 rounded-[8px] border border-veyron-line">
                      <span className="text-veyron-muted block text-[10px]">FUSION SCORE</span>
                      <span className="text-amber-800 block font-semibold tabular-nums">{result.debugAnalysis.final_fusion_score.toFixed(4)}</span>
                    </div>
                    <div className="bg-veyron-canvas p-2.5 rounded-[8px] border border-veyron-line">
                      <span className="text-veyron-muted block text-[10px]">CONFIDENCE</span>
                      <span className="text-veyron-brand block font-semibold tabular-nums">{result.debugAnalysis.final_confidence.toFixed(4)}</span>
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-medium text-veyron-secondary block mb-1.5">Full Debug Analysis Payload</span>
                    <pre className="bg-veyron-canvas p-4 rounded-[10px] border border-veyron-line text-[11px] font-mono text-veyron-secondary overflow-x-auto max-h-72">
                      {JSON.stringify(result.debugAnalysis, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </Surface>
          )}
        </div>
      )}
    </PageShell>
  );
}
