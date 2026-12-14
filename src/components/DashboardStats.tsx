import { useState, useEffect } from 'react';
import { ChevronDown, History, Trash2 } from 'lucide-react';
import { clearUserActivity, formatActivityPresentation, formatActivityTime, getUserActivity } from '../lib/userStats';
import { useLang } from '../context/LanguageContext';

export default function DashboardStats() {
  const { lang, t } = useLang();
  const [stats, setStats] = useState(getUserActivity);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setStats(getUserActivity());
      setConfirm(false);
      setError(false);
    };
    window.addEventListener('veyron-activity-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('veyron-activity-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const { completedChecks, suspiciousChecks, dangerousChecks } = stats;
  const levels = {
    dangerous: { label: t('High risk', 'गंभीर'), color: 'text-red-700', count: dangerousChecks },
    suspicious: { label: t('Caution', 'सावधानी'), color: 'text-amber-800', count: suspiciousChecks },
    safe: { label: t('Low risk', 'कम जोखिम'), color: 'text-emerald-700', count: completedChecks - suspiciousChecks - dangerousChecks },
  };

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
        <h2 className="section-title">
          {completedChecks ? t('Recent browser scan activity', 'हालिया ब्राउज़र स्कैन गतिविधि') : t('Local scan activity', 'स्थानीय स्कैन गतिविधि')}
        </h2>
        {completedChecks > 0 && (
          <button className="inline-flex items-center gap-2 text-xs text-veyron-secondary hover:text-red-700" onClick={() => setConfirm(true)}>
            <Trash2 size={14} /> {t('Clear history', 'इतिहास मिटाएँ')}
          </button>
        )}
      </div>
      {!completedChecks ? (
        <div className="v-surface min-h-40 lg:min-h-[197px] flex flex-col items-center justify-center p-5 text-center">
          <History size={30} strokeWidth={1.5} className="text-veyron-brand mb-3" />
          <p className="font-medium text-[15px]">{t('No checks recorded in this browser yet.', 'इस ब्राउज़र में अभी तक कोई जाँच दर्ज नहीं है।')}</p>
          <p className="text-sm text-veyron-secondary mt-1.5">{t('Your recent scan results will appear here.', 'हाल की जाँच के नतीजे यहाँ दिखेंगे।')}</p>
        </div>
      ) : (
        <div className="v-surface px-4 sm:px-5">
          {confirm && (
            <div className="flex flex-wrap items-center gap-3 py-4 border-b border-veyron-line text-sm">
              <p className="mr-auto">{t('Delete all saved checks from this browser?', 'इस ब्राउज़र की सभी जाँच मिटाएँ?')}</p>
              <button className="p-1" onClick={() => setConfirm(false)}>{t('Cancel', 'रद्द करें')}</button>
              <button className="py-1 px-2.5 rounded-md bg-red-50 text-red-700" onClick={() => setError(!clearUserActivity())}>{t('Delete all', 'सभी मिटाएँ')}</button>
              {error && <p role="alert" className="text-red-700">{t('Unable to clear browser history.', 'ब्राउज़र का इतिहास मिटाया नहीं जा सका।')}</p>}
            </div>
          )}
          <div data-testid="stats-grid" className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4 text-xs tabular-nums border-b border-veyron-line">
            <span className="text-veyron-secondary mr-auto">{completedChecks} {t('recorded locally', 'स्थानीय रूप से दर्ज')}</span>
            {Object.values(levels).map(({ label, color, count }) => (
              <span key={label} className={color}>{count} {label}</span>
            ))}
          </div>
          <div data-testid="activity-list" className="divide-y divide-veyron-line">
            {stats.recent.slice(0, 3).map(activity => {
              const { headline, technicalDetail, toolLabel } = formatActivityPresentation(activity, lang);
              const time = formatActivityTime(activity.timestamp, lang);
              const isExpanded = expanded === activity.id;
              const level = levels[activity.verdict];
              return (
                <div key={activity.id} className="py-3">
                  <div className="flex items-baseline gap-2 justify-between">
                    <span data-testid="activity-meta" className="text-xs text-veyron-secondary tabular-nums">
                      {toolLabel}{time && ' · ' + time}
                    </span>
                    <span className={`text-xs shrink-0 ${level.color}`}>{level.label}</span>
                  </div>
                  <p className="mt-1 text-sm [overflow-wrap:anywhere]">{headline}</p>
                  {technicalDetail && (
                    <>
                      <button data-testid="activity-details-toggle" aria-expanded={isExpanded}
                        aria-controls={'detail-' + activity.id} onClick={() => setExpanded(isExpanded ? null : activity.id)}
                        className="inline-flex items-center gap-1 text-xs text-veyron-brand py-1">
                        {isExpanded ? t('Hide technical details', 'तकनीकी विवरण छिपाएँ') : t('Technical details', 'तकनीकी विवरण')}
                        <ChevronDown size={14} className={isExpanded ? 'rotate-180' : ''} />
                      </button>
                      {isExpanded && <p id={'detail-' + activity.id} data-testid="activity-technical-detail"
                        className="font-mono text-xs text-veyron-secondary [overflow-wrap:anywhere]">{technicalDetail}</p>}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
