import { ReactNode } from 'react';
import { ActionButton } from '../ui/DesignSystem';

interface GlassmorphicPanelProps {
  children: ReactNode;
  className?: string;
  hover?: boolean;
  delay?: number;
}

export function GlassmorphicPanel({
  children,
  className = '',
}: GlassmorphicPanelProps) {
  return (
    <div className={`bg-veyron-surface border border-veyron-line rounded-card p-6 ${className}`}>
      {children}
    </div>
  );
}

export function HolographicText({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`font-display font-semibold text-veyron-ink ${className}`}>
      {children}
    </span>
  );
}

export function CyberBadge({ children, variant = 'cyan' }: { children: ReactNode; variant?: 'cyan' | 'blue' | 'red' }) {
  const variants = {
    cyan: 'bg-veyron-raised border-veyron-line text-veyron-brand',
    blue: 'bg-veyron-raised border-veyron-line text-veyron-secondary',
    red: 'bg-red-50 border-red-200 text-red-700',
  };

  return (
    <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-[6px] border text-xs font-medium ${variants[variant]}`}>
      {children}
    </span>
  );
}

export function PremiumButton({
  children,
  variant = 'primary',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  return (
    <ActionButton variant={variant} size="lg" className={className} {...props}>
      {children}
    </ActionButton>
  );
}

export function CyberGrid() {
  return null;
}
