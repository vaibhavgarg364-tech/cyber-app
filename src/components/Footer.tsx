import { lazy, Suspense, useId, useRef, useState } from 'react';
import LoadBoundary from './LoadBoundary';
import { Shield, Globe, Globe2, AlertCircle, X } from 'lucide-react';
import { useLang } from '../context/LanguageContext';

const CyberGlobe = lazy(() => import('./3d/CyberGlobe.jsx'));

function GlobePreview() {
  const { t } = useLang();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => { setOpen(true); dialog.current?.showModal(); }}
        className="inline-flex items-center gap-2 text-[#c6d4ee] text-sm hover:underline hover:text-white underline-offset-4"
      >
        <Globe2 size={16} />
        {t('Explore the network globe', 'नेटवर्क ग्लोब देखें')}
      </button>
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-labelledby={title}
        className="bg-white text-veyron-ink w-[min(92vw,800px)] rounded-panel border border-veyron-line backdrop:bg-[#061633]/70">
        <header className="flex items-center justify-between py-3 px-5 border-b border-veyron-line">
          <div>
            <h2 className="font-semibold" id={title}>{t('Network globe', 'नेटवर्क ग्लोब')}</h2>
            <p className="text-xs text-veyron-secondary mt-1">
              {t('Illustrative connections · Drag to rotate', 'उदाहरण के लिए कनेक्शन · घुमाने के लिए खींचें')}
            </p>
          </div>
          <button className="p-2" onClick={() => dialog.current?.close()} aria-label={t('Close globe', 'ग्लोब बंद करें')}><X size={20} /></button>
        </header>
        <div className="relative h-[min(68dvh,80vw)] overflow-hidden grid place-items-center bg-[#07162c] text-white">
          {open && (
            <LoadBoundary fallback={<p className="text-sm p-5">{t('The 3D view is unavailable in this browser.', 'यहाँ 3D दृश्य उपलब्ध नहीं है।')}</p>}>
              <Suspense fallback={<p role="status">{t('Loading globe…', 'ग्लोब लोड हो रहा है…')}</p>}>
                <CyberGlobe />
              </Suspense>
            </LoadBoundary>
          )}
        </div>
      </dialog>
    </>
  );
}

interface FooterProps {
  setPage?: (page: string) => void;
}

export default function Footer({ setPage }: FooterProps) {
  const { t } = useLang();

  const footerSections: Array<{
    title: { en: string; hi: string };
    icon: typeof AlertCircle;
    items: Array<{ text: { en: string; hi: string }; link?: string; page?: string }>;
  }> = [
    {
      title: { en: 'Emergency', hi: 'आपातकाल' },
      icon: AlertCircle,
      items: [
        { text: { en: 'National Cyber Helpline: 1930', hi: 'राष्ट्रीय साइबर हेल्पलाइन: 1930' }, link: 'tel:1930' },
        { text: { en: 'Cybercrime Portal', hi: 'साइबर क्राइम पोर्टल' }, link: 'https://cybercrime.gov.in' },
        { text: { en: 'iCall Support: 9152987821', hi: 'iCall सहायता: 9152987821' }, link: 'tel:9152987821' },
      ],
    },
    {
      title: { en: 'Verification tools', hi: 'जाँच उपकरण' },
      icon: Shield,
      items: [
        { text: { en: 'Deepfake detector', hi: 'डीपफेक डिटेक्टर' }, page: 'deepfake' },
        { text: { en: 'Link scanner', hi: 'लिंक स्कैनर' }, page: 'scanner' },
        { text: { en: 'QR Shield', hi: 'क्यूआर शील्ड' }, page: 'qrshield' },
        { text: { en: 'App checker', hi: 'ऐप चेकर' }, page: 'app' },
        { text: { en: 'Email breach check', hi: 'ईमेल ब्रीच चेक' }, page: 'spam' },
      ],
    },
    {
      title: { en: 'Official reporting', hi: 'आधिकारिक शिकायत' },
      icon: Globe,
      items: [
        { text: { en: 'Cybercrime.gov.in', hi: 'Cybercrime.gov.in' }, link: 'https://cybercrime.gov.in' },
        { text: { en: 'RBI Complaint Portal', hi: 'RBI शिकायत पोर्टल' }, link: 'https://cms.rbi.org.in' },
        { text: { en: 'Consumer Helpline', hi: 'उपभोक्ता हेल्पलाइन' }, link: 'https://consumerhelpline.gov.in' },
      ],
    },
  ];

  return (
    <footer className="bg-[#0c2144] text-white relative">
      <div className="v-frame pt-10 pb-8 lg:pt-12">
        <div className="grid gap-8 lg:grid-cols-[1fr_2fr] pb-8 border-b border-white/15">
          {/* Brand summary */}
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <img src="/veyron-shield.png" alt="" width="37" height="44" />
              <span className="font-display font-bold text-2xl text-white tracking-tight">Veyron</span>
            </div>
            <p className="text-[#c6d4ee] text-sm leading-relaxed max-w-[20rem]">
              {t(
                'Check for scams, protect your accounts and get help reporting cybercrime in India.',
                'भारतीय नागरिकों के लिए व्यावहारिक साइबर सुरक्षा उपकरण, धोखाधड़ी जाँच और घटना सहायता।'
              )}
            </p>
          </div>

          {/* Columns */}
          <div className="grid min-[360px]:grid-cols-2 sm:grid-cols-3 gap-6">
            {footerSections.map((section, idx) => (
              <div key={idx}>
                <div className="flex items-center gap-2 mb-3">
                  <section.icon className="w-4 h-4 text-[#aebfde]" strokeWidth={1.75} />
                  <h4 className="text-white font-medium text-sm">
                    {t(section.title.en, section.title.hi)}
                  </h4>
                </div>
                <ul className="space-y-2">
                  {section.items.map((item, i) => (
                    <li key={i}>
                      {item.link ? (
                        <a
                          href={item.link}
                          target={item.link.startsWith('http') ? '_blank' : undefined}
                          rel={item.link.startsWith('http') ? 'noopener noreferrer' : undefined}
                          className="text-[#c6d4ee] hover:text-white text-sm transition-colors"
                        >
                          {t(item.text.en, item.text.hi)}
                        </a>
                      ) : item.page && setPage ? (
                        <button
                          type="button"
                          onClick={() => setPage(item.page!)}
                          className="text-[#c6d4ee] hover:text-white text-sm text-left transition-colors"
                        >
                          {t(item.text.en, item.text.hi)}
                        </button>
                      ) : (
                        <span className="text-[#c6d4ee] text-sm">
                          {t(item.text.en, item.text.hi)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[#aebfde] text-xs">
            {t('© 2026 Veyron. Free citizen cyber safety platform.', '© 2026 Veyron. निःशुल्क नागरिक साइबर सुरक्षा मंच।')}
          </p>
          <GlobePreview />
        </div>
      </div>
    </footer>
  );
}
