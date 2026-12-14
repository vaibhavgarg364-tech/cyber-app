import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useLang } from '../../context/LanguageContext';
import { ActionButton } from './DesignSystem';

interface CopyButtonProps {
  text: string;
  label: string;
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export default function CopyButton({ text, label, variant = 'secondary', size = 'sm', className }: CopyButtonProps) {
  const { t } = useLang();
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => setStatus('idle'), [text]);
  useEffect(() => {
    if (status !== 'copied') return;
    const timer = window.setTimeout(() => setStatus('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  }

  return (
    <div>
      <ActionButton type="button" variant={variant} size={size} className={className} onClick={copy} disabled={!text}>
        {status === 'copied' ? <Check size={16} /> : <Copy size={16} />}
        <span aria-live="polite">{status === 'copied' ? t('Copied', 'कॉपी हुआ') : label}</span>
      </ActionButton>
      {status === 'error' && (
        <p role="alert" className="mt-2 text-sm text-red-700 max-w-xs">
          {t('Could not copy. Select the text and copy it manually.', 'कॉपी नहीं हो सका। टेक्स्ट चुनकर स्वयं कॉपी करें।')}
        </p>
      )}
    </div>
  );
}
