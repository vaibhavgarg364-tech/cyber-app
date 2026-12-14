import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { LanguageProvider, useLang } from './context/LanguageContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import { MessageCircle } from 'lucide-react';
import Home from './pages/Home';
import LoadBoundary from './components/LoadBoundary';
import { tools, complaints, learn } from './lib/navigation';

const CyberSaathi = lazy(() => import('./components/CyberSaathi'));
const Emergency = lazy(() => import('./pages/Emergency'));
const DeepfakeDetector = lazy(() => import('./pages/DeepfakeDetector'));
const LinkScanner = lazy(() => import('./pages/LinkScanner'));
const SpamChecker = lazy(() => import('./pages/SpamChecker'));
const AppChecker = lazy(() => import('./pages/AppChecker'));
const RootCause = lazy(() => import('./pages/RootCause'));
const ComplaintHub = lazy(() => import('./pages/ComplaintHub'));
const Awareness = lazy(() => import('./pages/Awareness'));
const QRShield = lazy(() => import('./pages/QRShield'));
const VeyronPro = lazy(() => import('./pages/VeyronPro'));

type Page = 'home' | 'emergency' | 'deepfake' | 'scanner' | 'spam' | 'app' | 'rootcause' | 'complaints' | 'awareness' | 'qrshield' | 'pro';

function parseHash(hashStr: string): Page | null {
  const clean = hashStr.replace(/^#\/?/, '').toLowerCase().trim();
  if (!clean) return null;
  if (clean === 'home' || clean === 'dashboard') return 'home';
  if (clean === 'deepfake' || clean === 'media') return 'deepfake';
  if (clean === 'scanner' || clean === 'links' || clean === 'link-scanner' || clean === 'linkscanner') return 'scanner';
  if (clean === 'qr' || clean === 'qr-shield' || clean === 'qrshield') return 'qrshield';
  if (clean === 'spam' || clean === 'email' || clean === 'breach' || clean === 'breaches') return 'spam';
  if (clean === 'app' || clean === 'apps' || clean === 'app-check' || clean === 'app-checker') return 'app';
  if (clean === 'rootcause' || clean === 'analysis') return 'rootcause';
  if (clean === 'complaints' || clean === 'complaint') return 'complaints';
  if (clean === 'awareness' || clean === 'learn') return 'awareness';
  if (clean === 'pro' || clean === 'veyronpro' || clean === 'enterprise') return 'pro';
  if (clean === 'emergency') return 'emergency';
  return null;
}

function AppContent() {
  const { t } = useLang();
  const [scanUrl, setScanUrl] = useState('');
  const main = useRef<HTMLElement>(null);
  const [page, setPage] = useState<Page>(() => {
    return parseHash(window.location.hash) || 'home';
  });
  // Keep the conversation mounted after first use, but skip speech and animation code at startup.
  const [chatOpen, setChatOpen] = useState<boolean | null>(null);
  const [chatEmergency, setChatEmergency] = useState(false);

  function navigate(p: string) {
    const target = parseHash(p);
    if (!target) return;
    if (target !== 'scanner') setScanUrl('');
    setPage(target);
    if (window.location.hash.replace(/^#\/?/, '') !== target) {
      window.location.hash = `#/${target}`;
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function startScan(url: string) {
    setScanUrl(url);
    navigate('scanner');
  }

  useEffect(() => {
    const item = [...tools, complaints, learn].find(entry => entry.key === page);
    const title = item ? t(item.en, item.hi) : page === 'pro' ? 'Pro' :
      page === 'emergency' ? t('Emergency', 'आपातकाल') : t('Dashboard', 'डैशबोर्ड');
    document.title = title + ' · Veyron';
  }, [page, t]);

  useEffect(() => {
    main.current?.focus({ preventScroll: true });
  }, [page]);

  function openChat() {
    setChatEmergency(false);
    setChatOpen(true);
  }

  function openEmergencyChat() {
    setChatEmergency(true);
    setChatOpen(true);
  }

  useEffect(() => {
    const handler = (evt: Event) => {
      const custom = evt as CustomEvent<{ page?: string }>;
      if (custom.detail?.page) {
        const resolved = parseHash(custom.detail.page);
        if (!resolved) return;
        navigate(resolved);
        // Minimize drawer on tool navigation so target tool UI is completely unobstructed
        setChatOpen(false);
      }
    };

    const onOpenChatEvt = () => {
      setChatOpen(true);
    };

    const onHashChange = () => {
      const parsed = parseHash(window.location.hash) ?? 'home';
      if (parsed !== 'scanner') setScanUrl('');
      setPage(parsed);
      window.scrollTo({ top: 0, behavior: 'instant' });
    };

    window.addEventListener('cybersaathi:navigate', handler as EventListener);
    window.addEventListener('cybersaathi:open', onOpenChatEvt);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('cybersaathi:navigate', handler as EventListener);
      window.removeEventListener('cybersaathi:open', onOpenChatEvt);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  const showNavAndFooter = page !== 'emergency';

  const handleChatOpenChange = useCallback((isOpen: boolean) => {
    setChatOpen(isOpen);
    if (!isOpen) {
      setChatEmergency(false);
    }
  }, []);

  return (
    <div className="min-h-screen bg-veyron-canvas font-sans text-veyron-ink relative overflow-x-hidden">
      <button className="sr-only focus:not-sr-only focus:fixed focus:z-[60] focus:p-4 focus:bg-veyron-surface" onClick={() => main.current?.focus()}>
        {t('Skip to content', 'मुख्य सामग्री पर जाएँ')}
      </button>
      {showNavAndFooter && <Navbar onOpenChat={openChat} currentPage={page} setPage={navigate} />}

      <main ref={main} tabIndex={-1} className="relative z-10 outline-none">
        <LoadBoundary key={page} fallback={
          <div className="v-frame py-32" role="alert">
            <p>{t('This page could not load.', 'पेज लोड नहीं हो सका।')}</p>
            <button className="text-veyron-brand underline mt-3" onClick={() => window.location.reload()}>{t('Reload page', 'पेज फिर खोलें')}</button>
          </div>
        }>
          <Suspense fallback={<div role="status" className="v-frame py-32 min-h-screen">{t('Loading…', 'लोड हो रहा है…')}</div>}>
            {page === 'home' && <Home setPage={navigate} onScan={startScan} onOpenChat={openChat} />}
            {page === 'emergency' && <Emergency onOpenChat={openEmergencyChat} setPage={navigate} />}
            {page === 'deepfake' && <DeepfakeDetector />}
            {page === 'scanner' && <LinkScanner initialUrl={scanUrl} />}
            {page === 'spam' && <SpamChecker />}
            {page === 'app' && <AppChecker />}
            {page === 'rootcause' && <RootCause />}
            {page === 'complaints' && <ComplaintHub />}
            {page === 'awareness' && <Awareness />}
            {page === 'qrshield' && <QRShield />}
            {page === 'pro' && <VeyronPro />}
          </Suspense>
        </LoadBoundary>
      </main>

      {showNavAndFooter && <Footer setPage={navigate} />}

      {!showNavAndFooter && !chatOpen && (
        <button className="cs-fab" onClick={openEmergencyChat} aria-label={t('Open CyberSaathi assistant', 'CyberSaathi खोलें')}>
          <MessageCircle size={21} />
        </button>
      )}
      {chatOpen !== null && (
        <LoadBoundary fallback={<div role="alert" className="cs-fab">{t('Chat unavailable', 'चैट उपलब्ध नहीं है')}</div>}>
          <Suspense fallback={<div role="status" className="cs-fab">{t('Opening chat…', 'चैट खुल रही है…')}</div>}>
            <CyberSaathi
              autoOpen={chatOpen}
              initialMode={chatEmergency ? 'emergency' : 'normal'}
              onOpenChange={handleChatOpenChange}
            />
          </Suspense>
        </LoadBoundary>
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}
