import BusyLabel from './BusyLabel';
import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import ToolSymbol, { type ToolKey } from '../ToolSymbol';

interface PageShellProps {
  children: ReactNode;
  maxWidth?: '3xl' | '4xl' | '5xl' | '6xl' | '7xl';
  className?: string;
}

const widthMap = {
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
  '6xl': 'max-w-6xl',
  '7xl': 'max-w-7xl',
};

/** Consistent top-level page container with safe navbar offset and footer clearance. */
export function PageShell({ children, maxWidth = '4xl', className = '' }: PageShellProps) {
  return (
    <div className="min-h-screen bg-veyron-canvas pt-16 lg:pt-[74px] pb-16 text-veyron-ink">
      <div className={`${widthMap[maxWidth]} mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-14 ${className}`}>
        {children}
      </div>
    </div>
  );
}

type PageHeaderProps = ({ icon: LucideIcon; tool?: never } | { tool: ToolKey; icon?: never }) & {
  title: string;
  subtitle: string;
  badge?: string;
  accent?: 'brand' | 'danger' | 'amber' | 'neutral';
  action?: ReactNode;
};

const headerAccentMap = {
  brand: 'bg-blue-100/60 border-transparent text-veyron-brand',
  danger: 'bg-red-50 border-red-200 text-red-700',
  amber: 'bg-amber-50 border-amber-200 text-amber-800',
  neutral: 'bg-veyron-raised border-veyron-line text-veyron-secondary',
};

/** Standardized module header with aligned icon mark and crisp hierarchy. */
export function PageHeader({
  icon: Icon,
  tool,
  title,
  subtitle,
  badge,
  accent = 'brand',
  action,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-veyron-line">
      <div className="flex items-start gap-3 sm:gap-4">
        {tool ? (
          <ToolSymbol tool={tool} className="w-9 h-9 sm:w-11 sm:h-11 shrink-0" />
        ) : (
          <div
            className={`w-10 h-10 sm:w-12 sm:h-12 rounded-[12px] border flex items-center justify-center flex-shrink-0 ${headerAccentMap[accent]}`}
            aria-hidden="true"
          >
            <Icon className="w-6 h-6" strokeWidth={1.75} />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[26px] sm:text-[34px] leading-[1.14] font-[675] tracking-[-.035em] text-veyron-ink">
              {title}
            </h1>
            {badge && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] text-[11px] font-mono font-medium bg-veyron-raised text-veyron-secondary border border-veyron-line whitespace-nowrap">
                {badge}
              </span>
            )}
          </div>
          <p className="text-sm sm:text-base text-veyron-secondary mt-2 leading-relaxed">
            {subtitle}
          </p>
        </div>
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </header>
  );
}

interface SurfaceProps {
  children: ReactNode;
  className?: string;
  raised?: boolean;
}

/** Quiet neutral container with hairline border and no artificial glow. */
export function Surface({ children, className = '', raised = false }: SurfaceProps) {
  return (
    <div
      className={`${
        raised ? 'bg-veyron-raised' : 'bg-veyron-surface'
      } border border-veyron-line rounded-card shadow-[0_2px_4px_#0c214405] ${className}`}
    >
      {children}
    </div>
  );
}

interface NoticeBannerProps {
  icon: LucideIcon;
  title?: string;
  children: ReactNode;
  tone?: 'info' | 'warning' | 'danger' | 'safe';
  action?: ReactNode;
  className?: string;
}

const toneMap = {
  info: {
    wrap: 'bg-veyron-surface border-veyron-line',
    icon: 'text-veyron-brand',
    title: 'text-veyron-ink',
  },
  warning: {
    wrap: 'bg-amber-50 border-amber-200',
    icon: 'text-amber-800',
    title: 'text-amber-800',
  },
  danger: {
    wrap: 'bg-red-50 border-red-200',
    icon: 'text-red-700',
    title: 'text-red-800',
  },
  safe: {
    wrap: 'bg-emerald-50 border-emerald-200',
    icon: 'text-emerald-700',
    title: 'text-emerald-800',
  },
};

export function NoticeBanner({
  icon: Icon,
  title,
  children,
  tone = 'info',
  action,
  className = '',
}: NoticeBannerProps) {
  const s = toneMap[tone];
  return (
    <div className={`border rounded-card p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${s.wrap} ${className}`}>
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <Icon className={`w-4 h-4 flex-shrink-0 mt-0.5 ${s.icon}`} strokeWidth={1.75} />
        <div className="text-sm text-veyron-secondary leading-relaxed min-w-0">
          {title && <p className={`font-medium mb-0.5 ${s.title}`}>{title}</p>}
          {children}
        </div>
      </div>
      {action && <div className="flex-shrink-0 sm:ml-2">{action}</div>}
    </div>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  busyLabel?: string | false;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

const btnVariants = {
  primary:
    'bg-veyron-brand text-white hover:bg-veyron-deep border border-transparent font-semibold disabled:bg-veyron-raised disabled:text-veyron-muted disabled:border-veyron-line',
  secondary:
    'bg-veyron-raised text-veyron-ink hover:bg-veyron-elevated border border-veyron-line font-medium disabled:opacity-50',
  danger:
    'bg-red-700 text-white hover:bg-red-800 border border-transparent font-semibold disabled:opacity-50',
  ghost:
    'bg-transparent text-veyron-secondary hover:text-veyron-ink hover:bg-veyron-raised border border-transparent font-medium',
};

const btnSizes = {
  sm: 'min-h-9 py-2 px-3.5 text-xs rounded-[8px]',
  md: 'min-h-10 py-2 px-4 text-sm rounded-[8px]',
  lg: 'min-h-12 py-2 px-5 text-sm sm:text-base rounded-[10px]',
};

/** Unified button primitive with inline icon alignment and tactile press scale. */
export function ActionButton({
  busyLabel,
  disabled,
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 text-center leading-tight v-btn-press disabled:cursor-not-allowed ${btnVariants[variant]} ${btnSizes[size]} ${className}`}
      {...props}
      aria-busy={busyLabel ? true : undefined}
      disabled={!!busyLabel || disabled}
    >
      {busyLabel ? <BusyLabel>{busyLabel}</BusyLabel> : children}
    </button>
  );
}
