export type ToolKey = 'email' | 'link' | 'deepfake' | 'app' | 'qr';
export type VerdictLevel = 'safe' | 'suspicious' | 'dangerous';

export interface UserActivity {
  id: string;
  tool: ToolKey;
  verdict: VerdictLevel;
  summary: string;
  timestamp: string;
}

export interface FormattedActivity {
  headline: string;
  toolLabel: string;
  technicalDetail: string | null;
}

const STORAGE_KEY = 'veyron-user-activity-v1';

const TOOL_LABELS: Record<string, { en: string; hi: string }> = {
  deepfake: { en: 'Deepfake Detector', hi: 'डीपफेक डिटेक्टर' },
  link: { en: 'Link Scanner', hi: 'लिंक स्कैनर' },
  scanner: { en: 'Link Scanner', hi: 'लिंक स्कैनर' },
  qr: { en: 'QR Shield', hi: 'QR शील्ड' },
  qrshield: { en: 'QR Shield', hi: 'QR शील्ड' },
  email: { en: 'Email Breach Checker', hi: 'ईमेल लीक जाँच' },
  spam: { en: 'Email Breach Checker', hi: 'ईमेल लीक जाँच' },
  app: { en: 'App checker', hi: 'ऐप सुरक्षा स्कैनर' },
};

function toEpochMs(ts: unknown): number {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  const parsed = Date.parse(String(ts ?? ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function readActivities(): UserActivity[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(item =>
      item && typeof item.id === 'string' && typeof item.tool === 'string' &&
      ['safe', 'suspicious', 'dangerous'].includes(item.verdict)
    ) : [];
  } catch {
    return [];
  }
}

function writeActivities(items: UserActivity[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 100)));
    window.dispatchEvent(new Event('veyron-activity-updated'));
    return true;
  } catch {
    // A private window or full quota must not interrupt the scan.
    return false;
  }
}

export function clearUserActivity() {
  return writeActivities([]);
}

export function recordUserActivity(tool: ToolKey, verdict: VerdictLevel, summary: string) {
  const next: UserActivity = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    tool,
    verdict,
    summary,
    timestamp: new Date().toISOString(),
  };
  writeActivities([next, ...readActivities()]);
}

export function getToolDisplayLabel(tool: string, lang: 'en' | 'hi' = 'en'): string {
  const key = String(tool || '').toLowerCase();
  const entry = TOOL_LABELS[key];
  if (entry) return entry[lang];
  return key ? key.toUpperCase() : lang === 'hi' ? 'स्कैन' : 'Scan';
}

export function formatActivityTime(timestamp: string | number, lang: 'en' | 'hi' = 'en'): string {
  const ms = toEpochMs(timestamp);
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleTimeString(lang === 'hi' ? 'en-IN' : [], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

/**
 * Formats stored scan history entries into plain-language citizen summaries
 * while preserving raw telemetry/URLs for optional expansion without altering
 * underlying verdicts or classification thresholds.
 */
export function formatActivityPresentation(
  activity: UserActivity,
  lang: 'en' | 'hi' = 'en'
): FormattedActivity {
  const raw = String(activity.summary || '').trim();
  const toolLabel = getToolDisplayLabel(activity.tool, lang);

  if (!raw) {
    const fallbackByVerdict: Record<VerdictLevel, { en: string; hi: string }> = {
      dangerous: { en: 'High-risk threat signals detected', hi: 'उच्च जोखिम वाले संकेत मिले' },
      suspicious: { en: 'Suspicious or uncertain signals flagged', hi: 'संदिग्ध या अनिश्चित संकेत मिले' },
      safe: { en: 'No immediate threat detected', hi: 'कोई तत्काल खतरा नहीं मिला' },
    };
    return {
      headline: (fallbackByVerdict[activity.verdict] || fallbackByVerdict.safe)[lang],
      toolLabel,
      technicalDetail: null,
    };
  }

  const isRawTelemetry =
    /\bContent\s*Type\s*:|\bVerdict\s*:|\bLevel\s*:\s*LEVEL_|\bFusion\s*:|\bSpecialized\s*:|\bForensic\s*:/i.test(
      raw
    );

  if (isRawTelemetry) {
    const verdictToken = (raw.match(/Verdict:\s*([A-Z0-9_]+)/i)?.[1] || '').toUpperCase();
    const contentToken = (raw.match(/Content\s*Type:\s*([a-zA-Z0-9_ -]+)/i)?.[1] || '').toLowerCase();
    const isFace = /face|portrait|person|human/.test(contentToken);
    const isVideo = /video|clip|audio/.test(contentToken);

    let headline: string;
    if (
      /UNCERTAIN|LEVEL_6|INCONCLUSIVE|REVIEW/.test(verdictToken) ||
      (!verdictToken && activity.verdict === 'suspicious')
    ) {
      if (isFace) {
        headline =
          lang === 'hi' ? 'चेहरे के मीडिया की प्रामाणिकता अनिश्चित' : 'Face media authenticity uncertain';
      } else if (isVideo) {
        headline =
          lang === 'hi' ? 'मीडिया की प्रामाणिकता अनिश्चित' : 'Media authenticity uncertain';
      } else {
        headline =
          lang === 'hi' ? 'छवि की प्रामाणिकता अनिश्चित' : 'Image authenticity uncertain';
      }
    } else if (
      /AI_GENERATED|LIKELY_AI|DEEPFAKE|SYNTHETIC|MANIPULATED|FAKE/.test(verdictToken) ||
      activity.verdict === 'dangerous'
    ) {
      headline =
        lang === 'hi'
          ? 'कृत्रिम या छेड़छाड़ वाले मीडिया के संकेत मिले'
          : 'Synthetic or manipulated media signals detected';
    } else if (/AUTHENTIC|REAL|NATURAL/.test(verdictToken) || activity.verdict === 'safe') {
      headline =
        lang === 'hi' ? 'कृत्रिम छेड़छाड़ के संकेत नहीं मिले' : 'No synthetic manipulation detected';
    } else {
      headline =
        lang === 'hi'
          ? 'मीडिया जाँच पूरी हुई — विवरण देखें'
          : 'Media authenticity review completed';
    }

    return {
      headline,
      toolLabel,
      technicalDetail: raw,
    };
  }

  const urlMatch = raw.match(/https?:\/\/[^\s)]+/i);
  if (urlMatch && urlMatch[0].length > 52) {
    let hostLabel = urlMatch[0].slice(0, 40) + '…';
    try {
      hostLabel = new URL(urlMatch[0]).hostname;
    } catch {
      // keep truncated prefix if malformed URL
    }
    const compact = raw.replace(urlMatch[0], hostLabel).trim();
    return {
      headline: compact.length <= 120 ? compact : `${compact.slice(0, 117)}…`,
      toolLabel,
      technicalDetail: raw,
    };
  }

  if (raw.length > 130) {
    const firstSentence = raw.split(/(?<=[.।!?])\s+/)[0];
    const headline =
      firstSentence && firstSentence.length <= 125
        ? firstSentence
        : `${raw.slice(0, 117).trim()}…`;
    return {
      headline,
      toolLabel,
      technicalDetail: raw,
    };
  }

  return {
    headline: raw,
    toolLabel,
    technicalDetail: null,
  };
}

export function getUserActivity() {
  const all = readActivities().sort((a, b) => {
    const diff = toEpochMs(b.timestamp) - toEpochMs(a.timestamp);
    if (diff !== 0) return diff;
    return String(b.timestamp ?? '').localeCompare(String(a.timestamp ?? ''));
  });
  const completedChecks = all.length;
  const suspiciousChecks = all.filter((a) => a.verdict === 'suspicious').length;
  const dangerousChecks = all.filter((a) => a.verdict === 'dangerous').length;

  const penalty = suspiciousChecks * 7 + dangerousChecks * 14;
  const safetyScore = Math.max(0, Math.min(100, 100 - penalty));

  return {
    safetyScore,
    completedChecks,
    suspiciousChecks,
    dangerousChecks,
    recent: all.slice(0, 6),
  };
}
