import { lazy, memo, Suspense, useState } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, ChevronRight, MessageCircle, PhoneCall, ScanLine } from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { checks, complaints, explainer } from '../lib/navigation';
import DashboardStats from '../components/DashboardStats';
import ToolSymbol from '../components/ToolSymbol';
import LinkForm from '../components/LinkForm';
import LoadBoundary from '../components/LoadBoundary';

const CyberGlobe = lazy(() => import('../components/3d/CyberGlobe.jsx'));

const HeroGlobe = memo(function HeroGlobe() {
  const { t } = useLang();
  const poster = <img src="/globe-poster.webp" className="w-full h-full" alt="" />;
  return (
    <div className="hero-globe">
      <LoadBoundary fallback={poster}>
        <Suspense fallback={poster}>
          {typeof window.WebGL2RenderingContext === 'function'
            ? <CyberGlobe hero label={t('Illustrative network globe. Drag or use arrow keys to rotate. Press Space to pause or resume.', 'नेटवर्क ग्लोब। घुमाने के लिए खींचें या तीर कुंजियाँ दबाएँ। रोकने या चलाने के लिए स्पेस दबाएँ।')} />
            : poster}
        </Suspense>
      </LoadBoundary>
    </div>
  );
});

interface HomeProps {
  setPage: (page: string) => void;
  onScan: (url: string) => void;
  onOpenChat: () => void;
}

export default function Home({ setPage, onScan, onOpenChat }: HomeProps) {
  const { t } = useLang();
  const [url, setUrl] = useState('');
  const help = [
    { ...complaints, en: 'Prepare a complaint', hi: 'शिकायत तैयार करें' },
    { ...explainer, en: 'Understand a scam', hi: 'धोखाधड़ी का तरीका समझें' },
    { key: 'chat', icon: MessageCircle, en: 'Talk to CyberSaathi', hi: 'CyberSaathi से बात करें' },
  ];

  return (
    <div className="pt-16 lg:pt-[74px] bg-white">
      <section className="scan-hero">
        <div className="v-frame">
          <div className="scan-intro">
            <div className="flex items-center gap-2.5 text-[12px] tracking-[.13em] uppercase font-bold text-veyron-brand">
              <ScanLine size={19} aria-hidden="true" />
              {t('Link scanner', 'लिंक स्कैनर')}
            </div>
            <h1 className="mt-3.5">
              {t('Is this link safe?', 'क्या यह लिंक सुरक्षित है?')}
            </h1>
            <p className="mt-3 mb-6 sm:mb-7 text-[16px] md:text-[18px] leading-[1.55] text-veyron-secondary">
              {t('Check for phishing and suspicious redirects before you open a link.', 'लिंक खोलने से पहले फ़िशिंग, धोखाधड़ी और असुरक्षित रीडायरेक्ट के संकेत जाँचें।')}
            </p>
            <LinkForm value={url} onChange={setUrl} onScan={onScan} />
          </div>
        </div>
        <HeroGlobe />
      </section>

      <aside className="bg-[#102b57] text-white" aria-label={t('Financial fraud help', 'वित्तीय धोखाधड़ी में मदद')}>
        <div className="v-frame flex items-center gap-x-3.5 gap-y-1 py-3 sm:min-h-[62px]">
          <PhoneCall size={19} className="text-[#bcd5ff] shrink-0 hidden min-[360px]:block" aria-hidden="true" />
          <div className="flex flex-1 flex-wrap items-baseline gap-x-2 text-[13px] sm:text-[15px] leading-[1.6]">
            <span>{t('Lost money to fraud?', 'ऑनलाइन धोखाधड़ी में पैसे गए हैं?')}</span>
            <a href="tel:1930" className="font-semibold decoration-[#aac8ff] underline underline-offset-4 hover:decoration-white">
              {t('Call 1930', '1930 पर कॉल करें')}
            </a>
          </div>
          <button onClick={() => setPage('emergency')}
            className="group inline-flex items-center justify-end gap-2 text-right text-[13px] sm:text-sm font-semibold py-2 hover:underline underline-offset-4">
            {t('Next steps', 'अगले कदम')}
            <ArrowRight size={17} className="group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </aside>

      <section className="v-frame tools-section">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-5 sm:mb-6">
          <h2 className="section-title">{t('Security tools', 'सुरक्षा उपकरण')}</h2>
          <button onClick={() => setPage('awareness')} className="flex items-center gap-2 text-[13px] sm:text-sm text-veyron-brand hover:underline underline-offset-4 font-medium py-1">
            <BookOpen size={17} className="hidden min-[375px]:block" />
            {t('Scam awareness', 'स्कैम जागरूकता')}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 xl:gap-5">
          {checks.map(({ key, en, hi, desc, descHi }) => (
            <button key={key} onClick={() => setPage(key)}
              className="tool-card group">
              <ToolSymbol tool={key} className="w-9 h-9 sm:w-10 sm:h-10 shrink-0" />
              <span className="flex-1">
                <span className="block font-semibold text-[17px] sm:text-[19px] tracking-[-.025em] group-hover:text-veyron-brand">{t(en, hi)}</span>
                <span className="block text-sm leading-[1.55] text-veyron-secondary mt-1 sm:mt-1.5">{t(desc, descHi)}</span>
              </span>
              <ArrowUpRight size={19} aria-hidden="true" className="sm:absolute sm:top-5 sm:right-5 shrink-0 text-veyron-muted transition-transform group-hover:text-veyron-brand group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          ))}
        </div>
      </section>

      <div className="bg-veyron-canvas border-t border-veyron-line">
        <div className="v-frame grid lg:grid-cols-[1.35fr_1fr] gap-9 lg:gap-12 py-10 sm:py-12">
          <DashboardStats />
          <section>
            <h2 className="section-title mb-5">{t('Get help', 'सहायता लें')}</h2>
            <div className="v-surface divide-y divide-veyron-line overflow-hidden">
              {help.map(({ key, icon: Icon, en, hi }) => (
                <button key={key} onClick={key === 'chat' ? onOpenChat : () => setPage(key)}
                  className="w-full flex items-center gap-3 px-5 py-3.5 text-left text-sm font-medium hover:bg-veyron-raised">
                  <Icon size={18} className="text-veyron-brand shrink-0" />
                  {t(en, hi)}
                  <ChevronRight size={16} className="ml-auto text-veyron-muted" />
                </button>
              ))}
              <a href="tel:1930" className="flex items-center gap-3 px-5 py-3.5 text-sm font-medium hover:bg-veyron-raised">
                <PhoneCall size={18} className="text-veyron-brand shrink-0" />
                {t('Cyber fraud helpline', 'साइबर धोखाधड़ी हेल्पलाइन')}
                <strong className="ml-auto">1930</strong>
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
