/**
 * Client-side allowlisted Veyron feature registry and chat action validator.
 * Rejects unverified routes, unsafe URL schemes, and misplaced Pro promotions.
 */

export type ChatActionType = 'navigate' | 'call' | 'link';
export type ChatActionCategory =
  | 'veyron_tool'
  | 'official_helpline'
  | 'official_portal'
  | 'official_support';

export interface ValidatedChatAction {
  type: ChatActionType;
  target: string;
  label: string;
  featureId?: string;
  category: ChatActionCategory;
}

export interface VeyronFeatureEntry {
  id: string;
  route: string;
  labelEn: string;
  labelHi: string;
}

export const ALLOWLISTED_VEYRON_FEATURES: Record<string, VeyronFeatureEntry> = {
  qr_shield: { id: 'qr_shield', route: 'qrshield', labelEn: 'Inspect in QR Shield', labelHi: 'QR शील्ड में जाँचें' },
  link_scanner: { id: 'link_scanner', route: 'scanner', labelEn: 'Scan in Link Scanner', labelHi: 'लिंक स्कैनर में जाँचें' },
  deepfake_detector: { id: 'deepfake_detector', route: 'deepfake', labelEn: 'Check in Deepfake Detector', labelHi: 'डीपफेक डिटेक्टर में जाँचें' },
  email_breach: { id: 'email_breach', route: 'spam', labelEn: 'Check in Breach Checker', labelHi: 'ईमेल लीक जाँचें' },
  app_checker: { id: 'app_checker', route: 'app', labelEn: 'Verify in App Checker', labelHi: 'ऐप चेकर में जाँचें' },
  root_cause: { id: 'root_cause', route: 'rootcause', labelEn: 'Analyze How Scam Worked', labelHi: 'धोखाधड़ी कैसे हुई समझें' },
  complaint_hub: { id: 'complaint_hub', route: 'complaints', labelEn: 'Open Complaint Hub', labelHi: 'शिकायत हब खोलें' },
  emergency_mode: { id: 'emergency_mode', route: 'emergency', labelEn: 'Open Emergency Mode', labelHi: 'आपातकालीन मोड खोलें' },
  awareness: { id: 'awareness', route: 'awareness', labelEn: 'Explore Scam Awareness', labelHi: 'जागरूकता केंद्र देखें' },
  veyron_pro: { id: 'veyron_pro', route: 'pro', labelEn: 'Explore Veyron Pro', labelHi: 'Veyron Pro देखें' },
};

const ROUTE_TO_FEATURE: Record<string, VeyronFeatureEntry> = Object.values(
  ALLOWLISTED_VEYRON_FEATURES
).reduce((acc, entry) => {
  acc[entry.route] = entry;
  return acc;
}, {} as Record<string, VeyronFeatureEntry>);

// Support safe route aliases from legacy or backend normalization
const ROUTE_ALIASES: Record<string, string> = {
  home: 'home',
  dashboard: 'home',
  qr: 'qrshield',
  'qr-shield': 'qrshield',
  links: 'scanner',
  'link-scanner': 'scanner',
  email: 'spam',
  breach: 'spam',
  apps: 'app',
  'app-check': 'app',
  analysis: 'rootcause',
  complaint: 'complaints',
  learn: 'awareness',
  veyronpro: 'pro',
  enterprise: 'pro',
};

const ALLOWLISTED_CALL_TARGETS: Record<string, { category: ChatActionCategory; en: string; hi: string }> = {
  '1930': { category: 'official_helpline', en: 'Call Cyber Helpline 1930', hi: 'साइबर हेल्पलाइन 1930 कॉल करें' },
  '9152987821': { category: 'official_support', en: 'Call iCall Support', hi: 'iCall सहायता 9152987821' },
};

const ALLOWLISTED_EXTERNAL_HOSTS = new Set(['cybercrime.gov.in']);

export function resolveSafeChatAction(
  raw: unknown,
  options?: { isEmergency?: boolean; lang?: 'en' | 'hi' }
): ValidatedChatAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const rawType = String(candidate.type || '').trim().toLowerCase();
  const rawTarget = String(candidate.target || '').trim();
  const rawFeatureId = String(candidate.featureId || candidate.feature_id || '').trim();
  const lang = options?.lang === 'hi' ? 'hi' : 'en';
  const isEmergency = Boolean(options?.isEmergency);

  // 1. Validate internal navigation action against Veyron routes
  if (rawType === 'navigate' || (!rawType && rawFeatureId && ALLOWLISTED_VEYRON_FEATURES[rawFeatureId])) {
    if (rawFeatureId && ALLOWLISTED_VEYRON_FEATURES[rawFeatureId]) {
      const entry = ALLOWLISTED_VEYRON_FEATURES[rawFeatureId];
      if (entry.route === 'pro' && isEmergency) return null;
      return {
        type: 'navigate',
        target: entry.route,
        featureId: entry.id,
        label: String(candidate.label || '').trim() || (lang === 'hi' ? entry.labelHi : entry.labelEn),
        category: 'veyron_tool',
      };
    }

    const normalizedRoute = rawTarget.replace(/^#\/?/, '').toLowerCase().trim();
    const canonicalRoute = ROUTE_ALIASES[normalizedRoute] || normalizedRoute;
    if (canonicalRoute === 'home') {
      return {
        type: 'navigate',
        target: 'home',
        label: String(candidate.label || '').trim() || (lang === 'hi' ? 'डैशबोर्ड खोलें' : 'Open Dashboard'),
        category: 'veyron_tool',
      };
    }
    const entry = ROUTE_TO_FEATURE[canonicalRoute];
    if (!entry) return null;
    if (entry.route === 'pro' && isEmergency) return null;
    return {
      type: 'navigate',
      target: entry.route,
      featureId: entry.id,
      label: String(candidate.label || '').trim() || (lang === 'hi' ? entry.labelHi : entry.labelEn),
      category: 'veyron_tool',
    };
  }

  // 2. Validate official helpline call targets
  if (rawType === 'call') {
    const cleanPhone = rawTarget.replace(/^tel:/i, '').trim();
    const entry = ALLOWLISTED_CALL_TARGETS[cleanPhone];
    if (!entry) return null;
    return {
      type: 'call',
      target: cleanPhone,
      label: String(candidate.label || '').trim() || (lang === 'hi' ? entry.hi : entry.en),
      category: entry.category,
    };
  }

  // 3. Validate official HTTPS external links only (reject javascript:, data:, unknown domains)
  if (rawType === 'link') {
    try {
      const parsed = new URL(rawTarget);
      if (parsed.protocol !== 'https:') return null;
      if (!ALLOWLISTED_EXTERNAL_HOSTS.has(parsed.hostname.toLowerCase())) return null;
      return {
        type: 'link',
        target: parsed.toString(),
        label: String(candidate.label || '').trim() || 'cybercrime.gov.in',
        category: 'official_portal',
      };
    } catch {
      return null;
    }
  }

  return null;
}

export function normalizeChatActions(
  data: {
    recommendedActions?: unknown[];
    quickActions?: unknown[];
    isEmergency?: boolean;
  },
  lang: 'en' | 'hi' = 'en'
): ValidatedChatAction[] {
  const source =
    Array.isArray(data.recommendedActions) && data.recommendedActions.length > 0
      ? data.recommendedActions
      : Array.isArray(data.quickActions)
      ? data.quickActions
      : [];

  const deduped: ValidatedChatAction[] = [];
  const seen = new Set<string>();

  for (const item of source) {
    const safe = resolveSafeChatAction(item, { isEmergency: Boolean(data.isEmergency), lang });
    if (!safe) continue;
    const key = `${safe.type}:${safe.target}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(safe);
    if (deduped.length >= 4) break;
  }

  return deduped;
}
