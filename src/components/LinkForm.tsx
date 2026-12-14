import BusyLabel from './ui/BusyLabel';
import { useState } from 'react';
import { ArrowRight, Link2, Info } from 'lucide-react';
import { useLang } from '../context/LanguageContext';

interface LinkFormProps {
  value: string;
  onChange: (value: string) => void;
  onScan: (url: string) => void;
  loading?: boolean;
}

export default function LinkForm({ value, onChange, onScan, loading }: LinkFormProps) {
  const { t } = useLang();
  const [invalid, setInvalid] = useState(false);
  const hint = t('Links may be sent to security providers. Avoid private URLs.', 'लिंक सुरक्षा सेवाओं को भेजे जा सकते हैं। निजी लिंक साझा न करें।');

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    const raw = value.trim();
    const url = /^https?:\/\//i.test(raw) ? raw : 'https://' + raw;
    try {
      const parsed = new URL(url);
      if (!raw || parsed.username || parsed.password || !parsed.hostname.includes('.') ||
        /^(?!https?:)[a-z][\w+.-]*:\/\//i.test(raw)) {
        setInvalid(true);
        return;
      }
    } catch {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onScan(url);
  }

  return (
    <form onSubmit={submit} aria-busy={loading}>
      <label className="sr-only" htmlFor="link-scanner-input">{t('Link or domain', 'लिंक या डोमेन')}</label>
      <div className="scan-field">
        <Link2 size={21} className="hidden min-[400px]:block text-veyron-muted -rotate-45 shrink-0" />
        <input
          id="link-scanner-input" type="text" inputMode="url" dir="ltr"
          autoComplete="off" autoCapitalize="off" spellCheck={false}
          aria-describedby="url-hint" aria-invalid={invalid} readOnly={loading}
          className="flex-1 min-w-0 px-0.5 sm:px-1.5 bg-transparent text-base placeholder:text-veyron-muted text-veyron-ink focus:outline-none"
          placeholder={t('Paste link or domain', 'लिंक या डोमेन डालें')}
          value={value} onChange={event => { setInvalid(false); onChange(event.target.value); }}
        />
        <button type="submit" disabled={loading} aria-busy={loading}
          className="flex items-center justify-center gap-2.5 rounded-[7px] h-11 sm:h-12 px-3 sm:px-6 text-sm sm:text-[15px] whitespace-nowrap font-semibold bg-veyron-brand hover:bg-veyron-deep text-white v-btn-press disabled:cursor-wait">
          {loading ? (
            <BusyLabel>{t('Scanning', 'जाँच जारी')}</BusyLabel>
          ) : (
            <>{t('Scan link', 'लिंक जाँचें')}<ArrowRight size={18} className="hidden sm:block" /></>
          )}
        </button>
      </div>
      <div id="url-hint" className="flex items-start gap-2 mt-3.5 text-xs sm:text-[13px] text-veyron-secondary leading-5">
        <Info size={14} className="mt-[3px] shrink-0" />
        {invalid
          ? <span role="alert" className="text-red-800">{t('Enter a domain or web address without a username or password.', 'बिना यूज़रनेम या पासवर्ड का डोमेन या वेब पता डालें।')}</span>
          : <span>{hint}</span>}
      </div>
    </form>
  );
}
