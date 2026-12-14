import CopyButton from '../components/ui/CopyButton';
import { useEffect, useState, useRef } from 'react';
import {
  FileText,
  MapPin,
  Clock,
  ExternalLink,
  Phone,
  ChevronDown,
  ChevronUp,
  Mail,
  Navigation,
  Shield,
  Landmark,
  Smartphone,
  Lock,
  Radio,
  ShoppingBag,
  Banknote,
  HeartHandshake,
  LucideIcon,
} from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { getCyberCell, getHelplines, generateComplaintDraft } from '../api';
import { ActionButton, NoticeBanner, PageHeader, PageShell, Surface } from '../components/ui/DesignSystem';

const portals: Array<{
  id: string;
  name: string;
  shortName: string;
  url: string;
  icon: LucideIcon;
  badge: string;
  badgeColor: string;
  useCase: string;
  steps: string[];
  phone: string | null;
}> = [
  {
    id: 'cybercrime',
    name: 'National Cyber Crime Reporting Portal',
    shortName: 'cybercrime.gov.in',
    url: 'https://cybercrime.gov.in',
    icon: Shield,
    badge: 'PRIMARY',
    badgeColor: 'bg-red-50 text-red-700 border-red-200',
    useCase: 'All cyber crimes — FIR, online fraud, sextortion, fake apps, data theft',
    steps: ['Visit cybercrime.gov.in', 'Click "Report Cyber Crime"', 'Select complaint type', 'Fill in details and upload evidence', 'Note your complaint number (SIR No.)'],
    phone: null,
  },
  {
    id: 'helpline',
    name: 'National Cyber Crime Helpline',
    shortName: '1930',
    url: 'tel:1930',
    icon: Phone,
    badge: 'CALL NOW',
    badgeColor: 'bg-orange-50 text-orange-700 border-orange-200',
    useCase: 'Financial fraud only — call within 60 minutes for highest recovery chance',
    steps: ['Call 1930 immediately', 'Have your transaction ID and bank account ready', "Request freezing of fraudster's account", 'Get your reference number', 'Follow up with cybercrime.gov.in complaint'],
    phone: '1930',
  },
  {
    id: 'npci',
    name: 'NPCI UPI Dispute Redressal',
    shortName: 'npci.org.in',
    url: 'https://www.npci.org.in/what-we-do/upi/dispute-redressal-mechanism',
    icon: Landmark,
    badge: 'UPI',
    badgeColor: 'bg-blue-50 text-veyron-deep border-blue-200',
    useCase: 'UPI fraud transaction disputes and escalation support',
    steps: ['Visit NPCI UPI dispute page', 'Use your bank/PSP complaint reference', 'Submit UPI transaction details', 'Track complaint through PSP/bank and NPCI route'],
    phone: null,
  },
  {
    id: 'rbi',
    name: 'RBI Complaint Management System',
    shortName: 'cms.rbi.org.in',
    url: 'https://cms.rbi.org.in',
    icon: Landmark,
    badge: 'BANKING',
    badgeColor: 'bg-blue-50 text-veyron-deep border-blue-200',
    useCase: 'UPI fraud, unauthorized bank transactions, banker misconduct',
    steps: ['Visit cms.rbi.org.in', 'Select "Lodge a Complaint"', 'Choose complaint category: "Digital Transactions"', 'Fill bank details and fraud amount', 'Attach screenshots and transaction proof'],
    phone: null,
  },
  {
    id: 'googleplay',
    name: 'Google Play — Report Harmful App',
    shortName: 'play.google.com',
    url: 'https://support.google.com/googleplay/android-developer/contact/policy_violation_report',
    icon: Smartphone,
    badge: 'APP REPORT',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    useCase: 'Report fake/malicious Android apps and impersonation apps',
    steps: ['Open Google Play policy violation report form', 'Share app link/package and evidence', 'Describe fraud behavior', 'Submit and keep report reference'],
    phone: null,
  },
  {
    id: 'certin',
    name: 'CERT-In',
    shortName: 'cert-in.org.in',
    url: 'https://www.cert-in.org.in',
    icon: Lock,
    badge: 'TECHNICAL',
    badgeColor: 'bg-veyron-raised text-veyron-secondary border-veyron-edge',
    useCase: 'Malware, phishing websites, data breaches, ransomware, hacking',
    steps: ['Visit cert-in.org.in', 'Click "Report Incident"', 'Fill incident report form', 'Upload technical evidence', 'CERT-In investigates and coordinates takedowns'],
    phone: null,
  },
  {
    id: 'ncw',
    name: 'National Commission for Women',
    shortName: 'ncw.nic.in',
    url: 'https://ncw.nic.in',
    icon: HeartHandshake,
    badge: 'WOMEN SUPPORT',
    badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
    useCase: 'Women-focused abuse, harassment, blackmail and online exploitation support',
    steps: ['Visit ncw.nic.in', 'Open complaint registration section', 'Submit abuse/harassment details', 'Attach screenshots and evidence'],
    phone: null,
  },
  {
    id: 'trai',
    name: 'TRAI DND / Telecom Complaints',
    shortName: 'trai.gov.in',
    url: 'https://www.trai.gov.in',
    icon: Radio,
    badge: 'TELECOM',
    badgeColor: 'bg-veyron-raised text-veyron-secondary border-veyron-edge',
    useCase: 'SIM swap fraud, spam calls, unwanted commercial SMS',
    steps: ['Call 1909 or SMS "START DND" to 1909', 'For SIM swap fraud — file at cybercrime.gov.in AND visit your telecom store', 'Report spam calls via TRAI DND app', 'File formal complaint on trai.gov.in'],
    phone: '1909',
  },
  {
    id: 'consumer',
    name: 'National Consumer Helpline',
    shortName: 'consumerhelpline.gov.in',
    url: 'https://consumerhelpline.gov.in',
    icon: ShoppingBag,
    badge: 'CONSUMER',
    badgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
    useCase: 'Fake e-commerce, online shopping fraud, fake delivery, app overcharging',
    steps: ['Call 1800-11-4000 (toll free)', 'Or visit consumerhelpline.gov.in', 'Select "E-Commerce" category', 'Fill details with screenshots', 'Track status online'],
    phone: '1800-11-4000',
  },
  {
    id: 'sachet',
    name: 'SACHET Portal — RBI',
    shortName: 'sachet.rbi.org.in',
    url: 'https://sachet.rbi.org.in',
    icon: Banknote,
    badge: 'LOAN FRAUD',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    useCase: 'Unauthorized loan apps, illegal money lending, predatory interest, loan harassment',
    steps: ['Visit sachet.rbi.org.in', 'Click "Complaint against unauthorized entity"', 'Enter loan app name or company', 'Describe harassment or fraud', 'RBI takes action against illegal lenders'],
    phone: null,
  },
  {
    id: 'ncpcr',
    name: 'NCPCR — Child Safety',
    shortName: 'ncpcr.gov.in',
    url: 'https://ncpcr.gov.in',
    icon: Shield,
    badge: 'CHILD',
    badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
    useCase: 'Online child abuse, CSAM, child trafficking online, cyber bullying of minors',
    steps: ['Visit ncpcr.gov.in', 'Use e-Baal Nidan portal for online complaints', 'Attach evidence carefully', 'NCPCR coordinates with cyber police'],
    phone: '1098',
  },
];

const FINANCIAL_INCIDENTS = new Set(['upi_fraud', 'loan_fraud']);

const CATEGORY_PORTAL_IDS: Record<string, string[]> = {
  upi_fraud: ['cybercrime', 'rbi', 'npci'],
  fake_app: ['cybercrime', 'googleplay', 'certin'],
  deepfake: ['cybercrime', 'certin'],
  sextortion: ['cybercrime', 'ncw', 'ncpcr'],
  job_scam: ['cybercrime', 'consumer'],
  loan_fraud: ['cybercrime', 'rbi'],
};

function generateDraft(incident: string): string {
  const templates: Record<string, string> = {
    financial: `To,
The Station House Officer,
Cyber Crime Police Station

Subject: Complaint Regarding Online Financial Fraud

Respected Sir/Madam,

I, [YOUR FULL NAME], aged [AGE], residing at [YOUR ADDRESS], hereby lodge a formal complaint regarding online financial fraud committed against me on [DATE].

[DESCRIBE YOUR INCIDENT IN DETAIL]

Amount lost: Rs. [AMOUNT]
Transaction Reference: [ID IF ANY]
Fraudster Contact: [PHONE/EMAIL IF KNOWN]

I request you to:
1. Register an FIR
2. Initiate recovery proceedings
3. Take legal action against perpetrators

Yours faithfully,
[YOUR NAME] | [DATE] | [PHONE]`,
    general: `To,
The Station House Officer,
Cyber Crime Police Station

Subject: Complaint Regarding Cyber Crime

Respected Sir/Madam,

I, [YOUR FULL NAME], residing at [YOUR ADDRESS], wish to report the following cyber crime incident:

Date of Incident: [DATE]
Nature of Crime: [DESCRIBE WHAT HAPPENED]
Evidence Available: [LIST SCREENSHOTS, RECORDINGS, ETC.]

I request immediate action and registration of an FIR.

Yours faithfully,
[YOUR NAME] | [DATE] | [CONTACT]`,
  };
  return incident.toLowerCase().includes('money') || incident.toLowerCase().includes('upi') || incident.toLowerCase().includes('bank')
    ? templates.financial
    : templates.general;
}

interface CyberOffice {
  city: string;
  address: string;
  phone: string;
  email: string;
  lat?: number;
  lng?: number;
  distanceKm?: number | null;
  googleMapsLink?: string;
}

interface CyberCellData {
  state: string;
  type: string;
  region: string;
  hq: CyberOffice;
  nearestOffice: CyberOffice;
  offices: CyberOffice[];
  states: string[];
  metadata?: { source?: string; sourceUrl?: string; lastVerified?: string };
}

export default function ComplaintHub() {
  const [expandedPortal, setExpandedPortal] = useState<string | null>(null);
  const [selectedState, setSelectedState] = useState('Maharashtra');
  const [incidentType, setIncidentType] = useState('upi_fraud');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [draft, setDraft] = useState('');
  const [generating, setGenerating] = useState(false);
  const [helplineLoading, setHelplineLoading] = useState(false);
  const [helplineError, setHelplineError] = useState('');
  const [helplineData, setHelplineData] = useState<{
    portals?: Array<{ name: string; url: string; purpose: string; stepByStep: string[] }>;
    nearestCyberCell?: { state?: string; address?: string; phone?: string; email?: string; googleMapsLink?: string };
  } | null>(null);
  const [cyberCell, setCyberCell] = useState<CyberCellData | null>(null);
  const [cyberCellLoading, setCyberCellLoading] = useState(false);
  const [cyberCellError, setCyberCellError] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const requestIdRef = useRef(0);
  const lastFetchedKeyRef = useRef('');
  const { t } = useLang();

  useEffect(() => {
    let active = true;
    async function fetchHelplines() {
      setHelplineLoading(true);
      setHelplineError('');
      try {
        const data = await getHelplines(incidentType, selectedState);
        if (active) {
          setHelplineData(data);
        }
      } catch {
        if (active) {
          setHelplineError(t('Could not load live helplines right now. Showing built-in guidance.', 'लाइव हेल्पलाइन अभी लोड नहीं हो सकी। बिल्ट-इन गाइडेंस दिखाया जा रहा है।'));
          setHelplineData(null);
        }
      } finally {
        if (active) {
          setHelplineLoading(false);
        }
      }
    }
    void fetchHelplines();
    return () => {
      active = false;
    };
  }, [incidentType, selectedState, t]);

  useEffect(() => {
    const currentKey = `state:${selectedState}:${coords?.lat ?? ''},${coords?.lng ?? ''}`;
    if (currentKey === lastFetchedKeyRef.current) {
      return;
    }
    lastFetchedKeyRef.current = currentKey;

    const reqId = ++requestIdRef.current;
    setCyberCellLoading(true);
    setCyberCellError('');

    async function fetchCyberCell() {
      try {
        const data = await getCyberCell({
          state: selectedState,
          lat: coords?.lat,
          lng: coords?.lng,
        });
        if (reqId !== requestIdRef.current) return;
        setCyberCell(data);
      } catch {
        if (reqId !== requestIdRef.current) return;
        lastFetchedKeyRef.current = '';
        setCyberCellError(t('Could not fetch cyber cell details. You can still use complaint portals below.', 'साइबर सेल विवरण नहीं मिल सका। आप नीचे शिकायत पोर्टल का उपयोग कर सकते हैं।'));
        setCyberCell(null);
      } finally {
        if (reqId === requestIdRef.current) {
          setCyberCellLoading(false);
        }
      }
    }
    void fetchCyberCell();
  }, [selectedState, coords?.lat, coords?.lng, t]);

  function detectLocation() {
    if (!navigator.geolocation) {
      setCyberCellError('Geolocation is not available in this browser.');
      return;
    }
    const geoReqId = ++requestIdRef.current;
    setCyberCellLoading(true);
    setCyberCellError('');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (geoReqId !== requestIdRef.current) return;
        const userLat = position.coords.latitude;
        const userLng = position.coords.longitude;
        try {
          const data = await getCyberCell({
            lat: userLat,
            lng: userLng,
            isGps: true,
          });
          if (geoReqId !== requestIdRef.current) return;
          if (data) {
            lastFetchedKeyRef.current = `state:${data.state || ''}:${userLat},${userLng}`;
            setCoords({ lat: userLat, lng: userLng });
            setCyberCell(data);
            if (data.state) {
              setSelectedState(data.state);
            }
          }
        } catch {
          if (geoReqId !== requestIdRef.current) return;
          lastFetchedKeyRef.current = '';
          setCyberCellError(t('Could not fetch cyber cell details for your location.', 'आपकी लोकेशन के लिए साइबर सेल विवरण नहीं मिल सका।'));
          setCyberCell(null);
        } finally {
          if (geoReqId === requestIdRef.current) {
            setCyberCellLoading(false);
          }
        }
      },
      (geoError) => {
        if (geoReqId !== requestIdRef.current) return;
        let msg = 'Location permission denied. Select your state manually.';
        if (geoError?.code === 2) {
          msg = 'Location unavailable. Select your state manually.';
        } else if (geoError?.code === 3) {
          msg = 'Location request timed out. Select your state manually.';
        }
        setCyberCell(null);
        setCyberCellError(msg);
        setCyberCellLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function generateComplaint() {
    if (!incidentDesc.trim()) return;
    setGenerating(true);
    try {
      const resp = await generateComplaintDraft({
        incidentDesc,
        incidentType,
        userState: selectedState,
      });
      if (resp?.draft) {
        setDraft(resp.draft);
      } else {
        setDraft(generateDraft(incidentDesc));
      }
    } catch {
      setDraft(generateDraft(incidentDesc));
    } finally {
      setGenerating(false);
    }
  }


  const dynamicPortals = helplineData?.portals?.length
    ? helplineData.portals.map((p, idx) => ({
        id: `api_${idx}`,
        name: p.name,
        shortName: p.name,
        url: p.url,
        icon: Shield,
        badge: 'LIVE',
        badgeColor: 'bg-blue-50 text-veyron-deep border-blue-200',
        useCase: p.purpose,
        steps: p.stepByStep,
        phone: p.url.startsWith('tel:') ? p.url.replace('tel:', '') : null,
      }))
    : portals;

  const filteredPortals = dynamicPortals.filter((portal) => {
    if (portal.id.startsWith('api_')) {
      const info = `${portal.name} ${portal.shortName} ${portal.useCase}`.toLowerCase();
      if (info.includes('cybercrime.gov.in') || info.includes('cyber crime reporting portal')) return true;
      if (FINANCIAL_INCIDENTS.has(incidentType) && (info.includes('rbi') || info.includes('ombudsman'))) return true;

      if (incidentType === 'upi_fraud') {
        return (info.includes('upi') || info.includes('npci') || info.includes('rbi') || info.includes('ombudsman')) && !info.includes('trai');
      }
      if (incidentType === 'fake_app') {
        return (info.includes('google play') || info.includes('play store') || info.includes('cert') || info.includes('malware')) && !info.includes('rbi') && !info.includes('bank');
      }
      if (incidentType === 'deepfake') {
        return (info.includes('deepfake') || info.includes('cert')) && !info.includes('rbi') && !info.includes('bank') && !info.includes('trai');
      }
      if (incidentType === 'sextortion') {
        return info.includes('sextortion') || info.includes('abuse') || info.includes('women') || info.includes('blackmail');
      }
      if (incidentType === 'job_scam') {
        return info.includes('job') || info.includes('consumer') || info.includes('scam');
      }
      if (incidentType === 'loan_fraud') {
        return info.includes('loan') || info.includes('rbi') || info.includes('ombudsman');
      }
      return true;
    }

    const allowed = new Set(CATEGORY_PORTAL_IDS[incidentType] || ['cybercrime']);
    if (portal.id === 'cybercrime') return true;
    if (FINANCIAL_INCIDENTS.has(incidentType) && portal.id === 'rbi') return true;
    return allowed.has(portal.id);
  });

  const stateCell = cyberCell?.nearestOffice || cyberCell?.hq;
  const mapQuery = stateCell?.address || (stateCell?.lat && stateCell?.lng ? `${stateCell.lat},${stateCell.lng}` : '');
  const mapSrc = mapQuery
    ? `https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=13&output=embed`
    : '';

  return (
    <PageShell maxWidth="4xl">
      <PageHeader
        icon={FileText}
        title={t('Complaint hub', 'आधिकारिक शिकायत एवं कानूनी केंद्र')}
        subtitle={t(
          'Find a cyber cell, prepare a draft and choose where to report the incident.',
          'आधिकारिक रिपोर्टिंग पोर्टल, निकटतम राज्य साइबर सेल और औपचारिक शिकायत ड्राफ्ट।'
        )}
        accent="danger"
      />

      {/* Urgent 1930 Banner */}
      <NoticeBanner
        icon={Clock}
        tone="danger"
        className="mb-8"
        action={
          <a
            href="tel:1930"
            className="inline-flex items-center gap-2 h-9 px-3.5 bg-red-700 hover:bg-red-800 text-white text-sm font-semibold rounded-[8px] whitespace-nowrap transition-colors"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>{t('Call 1930', '1930 कॉल करें')}</span>
          </a>
        }
      >
        <p className="text-sm font-medium text-red-800">
          {t(
            'Lost money to online fraud? Call 1930 immediately to report it.',
            'ऑनलाइन धोखाधड़ी में पैसे खोए हैं? रिपोर्ट करने के लिए तुरंत 1930 पर कॉल करें।'
          )}
        </p>
      </NoticeBanner>

      {/* Complaint Portals */}
      <section className="mb-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="font-display text-xl font-semibold text-veyron-ink">
            {t('Complaint Portals', 'शिकायत पोर्टल')}
          </h2>

          <div className="flex items-center gap-3">
            <label htmlFor="incident-type-select" className="text-xs text-veyron-muted whitespace-nowrap">
              {t('Incident type:', 'घटना प्रकार:')}
            </label>
            <select
              id="incident-type-select"
              value={incidentType}
              onChange={(e) => setIncidentType(e.target.value)}
              className="v-input px-3 h-9 text-sm"
            >
              <option value="upi_fraud">UPI Fraud</option>
              <option value="fake_app">Fake App</option>
              <option value="deepfake">Deepfake</option>
              <option value="sextortion">Sextortion</option>
              <option value="job_scam">Job Scam</option>
              <option value="loan_fraud">Loan Fraud</option>
            </select>
          </div>
        </div>

        {(helplineLoading || helplineError) && (
          <div className="mb-3 text-xs">
            {helplineLoading && <span className="text-veyron-muted">{t('Loading helplines...', 'हेल्पलाइन लोड हो रही हैं...')}</span>}
            {helplineError && <span className="text-amber-800">{helplineError}</span>}
          </div>
        )}

        <div className="space-y-2.5">
          {filteredPortals.map((portal) => {
            const Icon = portal.icon;
            const expanded = expandedPortal === portal.id;
            return (
              <Surface key={portal.id} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedPortal(expanded ? null : portal.id)}
                  aria-expanded={expanded}
                  className="w-full flex items-center gap-3.5 p-4 text-left hover:bg-veyron-raised transition-colors"
                >
                  <div className="w-9 h-9 rounded-[8px] bg-veyron-raised border border-veyron-line flex items-center justify-center flex-shrink-0 text-veyron-brand">
                    <Icon className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2 mb-0.5">
                      <span className="text-veyron-ink font-medium text-sm">{portal.shortName}</span>
                      <span className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded-[5px] border ${portal.badgeColor}`}>
                        {portal.badge}
                      </span>
                    </div>
                    <p className="text-veyron-secondary text-xs leading-relaxed">{portal.useCase}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {portal.phone && (
                      <a
                        href={`tel:${portal.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="p-2 text-veyron-brand hover:bg-veyron-raised rounded-[6px] transition-colors"
                        aria-label={`Call ${portal.phone}`}
                      >
                        <Phone className="w-4 h-4" />
                      </a>
                    )}
                    {expanded ? <ChevronUp className="w-4 h-4 text-veyron-muted" /> : <ChevronDown className="w-4 h-4 text-veyron-muted" />}
                  </div>
                </button>

                {expanded && (
                  <div className="px-4 pb-4 border-t border-veyron-line pt-4">
                    <p className="text-veyron-ink text-xs font-medium mb-2">{t('How to file', 'कैसे दर्ज करें')}</p>
                    <ol className="space-y-1.5 mb-4">
                      {portal.steps.map((step, i) => (
                        <li key={i} className="flex gap-2.5 text-sm text-veyron-secondary">
                          <span className="text-veyron-brand font-mono text-xs font-semibold flex-shrink-0 mt-0.5">{i + 1}.</span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                    <a
                      href={portal.url}
                      target={portal.url.startsWith('http') ? '_blank' : undefined}
                      rel={portal.url.startsWith('http') ? 'noopener noreferrer' : undefined}
                      className="inline-flex items-center gap-2 px-3.5 h-9 bg-veyron-raised hover:bg-veyron-elevated border border-veyron-edge text-veyron-ink text-xs font-medium rounded-[8px] transition-colors"
                    >
                      {portal.url.startsWith('http') ? (
                        <>
                          <ExternalLink className="w-3.5 h-3.5 text-veyron-brand" />
                          <span>{t('Open Portal', 'पोर्टल खोलें')}</span>
                        </>
                      ) : (
                        <>
                          <Phone className="w-3.5 h-3.5 text-veyron-brand" />
                          <span>{t('Call Now', 'अभी कॉल करें')}</span>
                        </>
                      )}
                    </a>
                  </div>
                )}
              </Surface>
            );
          })}
        </div>
      </section>

      {/* State Cyber Cell Locator */}
      <section className="mb-12">
        <h2 className="font-display text-xl font-semibold text-veyron-ink mb-4 flex items-center gap-2">
          <MapPin className="w-5 h-5 text-veyron-brand" strokeWidth={1.75} />
          <span>{t('Nearest State Cyber Cell', 'निकटतम राज्य साइबर सेल')}</span>
        </h2>

        <Surface className="p-5 sm:p-6">
          <div className="mb-5 pb-5 border-b border-veyron-line">
            <label htmlFor="state-select" className="text-veyron-secondary text-sm font-medium block mb-2">
              {t('Select state or use GPS location', 'अपना राज्य चुनें या लोकेशन का उपयोग करें')}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <select
                id="state-select"
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                className="v-input px-3.5 h-10 text-sm w-full sm:w-64"
              >
                {(cyberCell?.states?.length ? cyberCell.states : [selectedState]).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <ActionButton
                type="button"
                variant="secondary"
                size="md"
                onClick={detectLocation}
                busyLabel={cyberCellLoading && t('Loading', 'लोड हो रहा है')}
              >
                <Navigation className="w-4 h-4 text-veyron-brand" />
                <span>{t('Use My Location', 'मेरी लोकेशन')}</span>
              </ActionButton>
            </div>
            {cyberCellError && <p className="text-red-700 text-sm mt-3">{cyberCellError}</p>}
          </div>

          {stateCell && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div>
                  <p className="text-veyron-ink font-semibold text-base">{cyberCell?.state} Cyber Cell</p>
                  <p className="text-veyron-secondary text-sm mt-0.5">
                    {stateCell.city}
                    {stateCell.distanceKm != null ? ` · ${stateCell.distanceKm} km (straight-line distance)` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={`tel:${stateCell.phone}`}
                    className="inline-flex items-center gap-1.5 px-3 h-9 bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded-[8px] text-xs font-medium transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" /> Call
                  </a>
                  <a
                    href={`mailto:${stateCell.email}`}
                    className="inline-flex items-center gap-1.5 px-3 h-9 bg-veyron-raised border border-veyron-line text-veyron-ink hover:bg-veyron-elevated rounded-[8px] text-xs font-medium transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-veyron-brand" /> Email
                  </a>
                  <a
                    href={stateCell.googleMapsLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 h-9 bg-blue-50 border border-blue-200 text-veyron-deep hover:bg-blue-100 rounded-[8px] text-xs font-medium transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" /> Directions
                  </a>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <div className="bg-veyron-raised border border-veyron-line rounded-[10px] p-3.5">
                  <p className="text-veyron-muted text-xs mb-1">{t('Address', 'पता')}</p>
                  <p className="text-veyron-ink leading-relaxed">{stateCell.address}</p>
                </div>
                <div className="bg-veyron-raised border border-veyron-line rounded-[10px] p-3.5 space-y-2">
                  <div>
                    <p className="text-veyron-muted text-xs mb-0.5">{t('Phone', 'फोन')}</p>
                    <a href={`tel:${stateCell.phone}`} className="text-veyron-brand font-mono text-sm hover:text-veyron-deep transition-colors">
                      {stateCell.phone}
                    </a>
                  </div>
                  <div>
                    <p className="text-veyron-muted text-xs mb-0.5">{t('Email', 'ईमेल')}</p>
                    <a href={`mailto:${stateCell.email}`} className="text-veyron-brand text-sm hover:text-veyron-deep transition-colors truncate block">
                      {stateCell.email}
                    </a>
                  </div>
                </div>
              </div>

              {mapSrc && (
                <iframe
                  title="Nearest cyber cell map"
                  src={mapSrc}
                  className="w-full h-64 rounded-[10px] border border-veyron-line"
                  loading="lazy"
                />
              )}
            </div>
          )}
        </Surface>
      </section>

      {/* Auto Complaint Draft Generator */}
      <section>
        <h2 className="font-display text-xl font-semibold text-veyron-ink mb-4 flex items-center gap-2">
          <FileText className="w-5 h-5 text-veyron-brand" strokeWidth={1.75} />
          <span>{t('Complaint Draft Generator', 'स्वचालित शिकायत ड्राफ्ट')}</span>
        </h2>

        <Surface className="p-5 sm:p-6 mb-4">
          <label htmlFor="complaint-desc-input" className="text-veyron-secondary text-sm font-medium block mb-2">
            {t('Describe your incident briefly', 'अपनी घटना संक्षेप में बताएं')}
          </label>
          <textarea
            id="complaint-desc-input"
            value={incidentDesc}
            onChange={(e) => setIncidentDesc(e.target.value)}
            placeholder={t('e.g., I received a UPI fraud call and lost Rs. 50,000...', 'जैसे: मुझे UPI धोखाधड़ी का कॉल आया और Rs. 50,000 गए...')}
            rows={3}
            className="w-full v-input px-3.5 py-3 text-sm resize-none"
          />
          <div className="mt-4">
            <ActionButton
              variant="primary"
              size="md"
              onClick={generateComplaint}
              busyLabel={generating && t('Generating', 'ड्राफ़्ट बन रहा है')}
              disabled={!incidentDesc.trim()}
            >
              {t('Generate Draft', 'ड्राफ्ट बनाएं')}
            </ActionButton>
          </div>
        </Surface>

        {draft && (
          <Surface className="p-5 sm:p-6">
            <pre className="text-veyron-ink text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] font-sans bg-veyron-canvas border border-veyron-line rounded-[10px] p-4 mb-4">
              {draft}
            </pre>
            <div className="flex flex-wrap gap-3">
              <CopyButton text={draft} label={t('Copy draft', 'ड्राफ़्ट कॉपी करें')} variant="primary" size="md" />
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 h-10 bg-veyron-raised hover:bg-veyron-elevated border border-veyron-line text-veyron-ink font-medium rounded-[8px] transition-colors text-sm"
              >
                <ExternalLink className="w-4 h-4 text-veyron-brand" />
                <span>{t('Submit on cybercrime.gov.in', 'cybercrime.gov.in पर जमा करें')}</span>
              </a>
            </div>
          </Surface>
        )}
      </section>
    </PageShell>
  );
}
