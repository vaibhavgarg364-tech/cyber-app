import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Languages, Menu, MessageCircle, Siren, X } from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { complaints, learn, tools } from '../lib/navigation';

interface NavbarProps {
  onOpenChat: () => void;
  currentPage: string;
  setPage: (page: string) => void;
}

const dashboard = { key: 'home', en: 'Dashboard', hi: 'डैशबोर्ड' };
const more = [complaints, learn, { key: 'pro', en: 'Veyron Pro', hi: 'वेरॉन प्रो' }];

export default function Navbar({ currentPage, setPage, onOpenChat }: NavbarProps) {
  const [menu, setMenu] = useState<'mobile' | 'tools' | null>(null);
  const { lang, toggleLang, t } = useLang();
  const nav = useRef<HTMLElement>(null);
  const mobileButton = useRef<HTMLButtonElement>(null);
  const toolsButton = useRef<HTMLButtonElement>(null);
  const activeTool = tools.find(tool => tool.key === currentPage);

  useEffect(() => setMenu(null), [currentPage]);

  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: Event) => {
      if (!nav.current?.contains(event.target as Node)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      (menu === 'tools' ? toolsButton : mobileButton).current?.focus();
      setMenu(null);
    };
    const close = () => setMenu(null);
    const desktop = window.matchMedia('(min-width: 1024px)');
    desktop.addEventListener('change', close);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      desktop.removeEventListener('change', close);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);

  function go(key: string) {
    setMenu(null);
    setPage(key);
  }

  const chatButton = (mobile = false) => (
    <button onClick={() => { setMenu(null); onOpenChat(); }}
      aria-label={t('Open CyberSaathi assistant', 'CyberSaathi खोलें')}
      className={mobile ? 'nav-row min-[440px]:hidden' : 'hidden min-[440px]:inline-flex items-center gap-2 h-10 px-2 text-sm font-medium hover:text-veyron-brand'}>
      <MessageCircle size={18} className="text-veyron-brand" />
      <span className={mobile ? '' : 'hidden xl:inline'}>CyberSaathi</span>
    </button>
  );

  const navButton = (item: typeof dashboard, mobile = false) => (
    <button
      key={item.key}
      onClick={() => go(item.key)}
      className={mobile ? 'nav-row' : 'nav-link'}
      aria-current={currentPage === item.key ? 'page' : undefined}
    >
      {t(item.en, item.hi)}
    </button>
  );

  const toolLinks = tools.map(({ key, icon: Icon, en, hi }) => (
    <button key={key} onClick={() => go(key)} className="nav-row" aria-current={currentPage === key ? 'page' : undefined}>
      <Icon size={17} className="text-veyron-brand" aria-hidden="true" />
      {t(en, hi)}
    </button>
  ));

  return (
    <nav ref={nav} aria-label={t('Main navigation', 'मुख्य मेनू')} className="fixed inset-x-0 top-0 z-50 bg-white border-b border-veyron-line">
      <div className="v-frame flex items-center h-16 lg:h-[74px] gap-2">
        <button onClick={() => go('home')} className="inline-flex items-center gap-1.5 sm:gap-2 mr-auto lg:mr-10 xl:mr-14">
          <img src="/veyron-shield.png" alt="" width="37" height="44" className="w-6 min-[360px]:w-7 sm:w-[37px]" />
          <span className="text-xl min-[360px]:text-[22px] sm:text-[26px] font-[730] tracking-[-.05em]">Veyron</span>
        </button>
        <div className="hidden lg:flex h-full gap-6 xl:gap-8 mr-auto">
          {navButton(dashboard)}
          <div className="relative" onBlur={e => {
            if (!e.currentTarget.contains(e.relatedTarget)) setMenu(null);
          }}>
            <button ref={toolsButton} className="nav-link" data-active={!!activeTool}
              aria-expanded={menu === 'tools'} aria-controls="tool-menu"
              onClick={() => setMenu(menu === 'tools' ? null : 'tools')}>
              {t('Tools', 'उपकरण')}
              <ChevronDown size={15} className={menu === 'tools' ? 'rotate-180' : ''} />
            </button>
            <div id="tool-menu" hidden={menu !== 'tools'} className="absolute top-[calc(100%+8px)] -left-4 w-60 rounded-card border border-veyron-line bg-veyron-surface p-2 shadow-[0_12px_32px_-8px_#0d285333]">
              {toolLinks}
            </div>
          </div>
          {more.map(item => navButton(item))}
        </div>
        {chatButton()}
        <span className="hidden xl:block h-5 border-l border-veyron-line" />
        <button onClick={toggleLang} lang={lang === 'en' ? 'hi' : 'en'}
          aria-label={lang === 'en' ? 'Switch language to Hindi' : 'Switch language to English'}
          className="inline-flex items-center gap-1.5 px-1 sm:px-3 h-10 text-sm font-medium text-veyron-secondary hover:text-veyron-brand">
          <Languages size={18} className="hidden min-[380px]:block" />
          {lang === 'en' ? 'हिंदी' : 'EN'}
        </button>
        <button onClick={() => go('emergency')} className="flex items-center gap-2 rounded-control border border-red-200 text-red-700 bg-red-50 hover:bg-red-100 px-2.5 sm:px-4 h-10 text-xs sm:text-sm font-semibold">
          <Siren size={16} className="hidden min-[360px]:block" />
          {t('Emergency', 'आपातकाल')}
        </button>
        <button ref={mobileButton} className="flex lg:hidden items-center justify-center w-9 h-10"
          onClick={() => setMenu(menu === 'mobile' ? null : 'mobile')}
          aria-label={menu === 'mobile' ? t('Close menu', 'मेनू बंद करें') : t('Open menu', 'मेनू खोलें')}
          aria-expanded={menu === 'mobile'} aria-controls="mobile-menu">
          {menu === 'mobile' ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>
      <div hidden={menu !== 'mobile'} id="mobile-menu" className="lg:hidden p-3 bg-veyron-surface border-t border-veyron-line max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain shadow-[0_12px_32px_-8px_#0d285333]">
        {navButton(dashboard, true)}
        <div className="my-1 py-1 border-y border-veyron-line">{toolLinks}</div>
        {chatButton(true)}
        {more.map(item => navButton(item, true))}
      </div>
    </nav>
  );
}
