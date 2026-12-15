import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdminOverview, usePlatformMetrics } from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatINR } from '../lib/format';
import { EmptyState, ErrorState, SkeletonBlock } from './SharedUI';

export default function OverviewView() {
  const navigate = useNavigate();
  const [chartMetric, setChartMetric] = useState('revenue');
  const overviewQuery = useAdminOverview();
  const metricsQuery = usePlatformMetrics();

  if (overviewQuery.isLoading || metricsQuery.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <SkeletonBlock className="h-36" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-28" />
          ))}
        </div>
        <SkeletonBlock className="h-52" />
      </div>
    );
  }

  if (overviewQuery.isError) {
    return <ErrorState message={getFriendlyError(overviewQuery.error)} onRetry={overviewQuery.refetch} />;
  }
  if (metricsQuery.isError) {
    return <ErrorState message={getFriendlyError(metricsQuery.error)} onRetry={metricsQuery.refetch} />;
  }

  const data = overviewQuery.data;
  const metrics = metricsQuery.data;

  if (!data || !metrics) {
    return <EmptyState icon="dashboard" title="No overview data available" />;
  }

  const attentionItems = [
    {
      key: 'pendingApplications',
      label: 'Clinician applications awaiting review',
      count: metrics.counts.pendingApplications,
      icon: 'verified_user',
      to: '/clinicians?tab=applications',
      tone: 'bg-light-secondary-container/70 text-light-on-secondary-container',
    },
    {
      key: 'refundDue',
      label: 'Refunds due',
      count: metrics.counts.refundDue,
      icon: 'currency_rupee',
      to: '/sessions?status=refund_pending',
      tone: 'bg-light-error-container text-light-on-error-container',
    },
    {
      key: 'payoutsMissingUpi',
      label: 'Payouts owed but clinician has no UPI ID',
      count: metrics.counts.payoutsMissingUpi,
      icon: 'account_balance',
      to: '/payouts?status=pending',
      tone: 'bg-light-secondary-container/70 text-light-on-secondary-container',
    },
    {
      key: 'needsReview',
      label: 'Sessions needing review',
      count: metrics.counts.needsReview,
      icon: 'rate_review',
      to: '/sessions?status=needs_review',
      tone: 'bg-light-secondary-container/70 text-light-on-secondary-container',
    },
    {
      key: 'sessionsNext24h',
      label: 'Sessions starting in the next 24 hours',
      count: metrics.counts.sessionsNext24h,
      icon: 'schedule',
      to: '/sessions?status=confirmed',
      tone: 'bg-light-primary/10 text-light-primary',
    },
  ].filter((item) => item.count > 0);

  const weekly = Array.isArray(data.weekly) ? data.weekly : [];
  const maxChartVal = Math.max(
    ...weekly.map((d) => (chartMetric === 'revenue' ? Number(d.revenue_paise || 0) : Number(d.sessions || 0))),
    1
  );

  const peakDay =
    weekly.length > 0
      ? weekly.reduce((best, cur) => {
          const curVal = chartMetric === 'revenue' ? Number(cur.revenue_paise || 0) : Number(cur.sessions || 0);
          const bestVal = chartMetric === 'revenue' ? Number(best.revenue_paise || 0) : Number(best.sessions || 0);
          return curVal > bestVal ? cur : best;
        }, weekly[0])
      : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Needs Attention Action Center */}
      <section className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-5 shadow-[0_2px_12px_rgba(25,28,28,0.04)] flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-[20px] text-light-on-surface">Needs attention</h2>
            <p className="font-body text-[12px] text-light-on-surface-variant">
              Operational items requiring action
            </p>
          </div>
          {attentionItems.length > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-light-primary/10 text-light-primary font-mono text-[11px] font-bold">
              {attentionItems.reduce((sum, item) => sum + item.count, 0)} open
            </span>
          )}
        </div>

        {attentionItems.length === 0 ? (
          <div className="flex items-center gap-2.5 p-3.5 rounded-md bg-success/10 text-success font-body text-[13px] font-bold">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              check_circle
            </span>
            <span>All clear — nothing needs your attention right now.</span>
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant/25 border border-light-outline-variant/30 rounded-md overflow-hidden">
            {attentionItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.to)}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-light-surface-container-lowest hover:bg-light-surface-container-low/70 text-left transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${item.tone}`}>
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {item.icon}
                    </span>
                  </span>
                  <span className="font-body text-[13px] font-bold text-light-on-surface truncate">
                    {item.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container font-mono text-[12px] font-bold text-light-on-surface tabular-nums">
                    {item.count}
                  </span>
                  <span className="material-symbols-outlined text-[18px] text-light-outline" aria-hidden="true">
                    chevron_right
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Today's sessions"
          value={String(metrics.counts.todaysSessions)}
          subtext={`${metrics.counts.upcoming} upcoming · ${metrics.counts.totalSessions} total`}
          icon="today"
          onClick={() => navigate('/sessions?status=confirmed')}
        />
        <KpiCard
          label="This week's revenue"
          value={formatINR(metrics.money.thisWeeksRevenuePaise)}
          subtext={`Total platform revenue: ${formatINR(metrics.money.platformRevenuePaise)}`}
          icon="trending_up"
          onClick={() => navigate('/payouts')}
        />
        <KpiCard
          label="Owed to clinicians"
          value={formatINR(metrics.money.owedToCliniciansPaise)}
          subtext={`Paid out: ${formatINR(metrics.money.paidOutPaise)}`}
          icon="payments"
          onClick={() => navigate('/payouts?status=pending')}
        />
        <KpiCard
          label="Pending refunds"
          value={formatINR(metrics.money.pendingRefundsPaise)}
          subtext={`${metrics.counts.refundDue} cancelled not yet refunded`}
          icon="currency_rupee"
          onClick={() => navigate('/sessions?status=refund_pending')}
        />
      </section>

      {/* Compact Weekly Chart */}
      <section className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-5 shadow-[0_2px_12px_rgba(25,28,28,0.04)] flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-headline text-[18px] text-light-on-surface">Weekly Session &amp; Revenue Pace</h2>
            <p className="font-body text-[12px] text-light-on-surface-variant">
              Last 7 days in IST across paid sessions
            </p>
          </div>
          <div className="inline-flex rounded-md bg-light-surface-container-low p-1">
            <button
              type="button"
              onClick={() => setChartMetric('revenue')}
              className={`px-3 py-1 rounded text-[12px] font-bold transition-colors ${
                chartMetric === 'revenue'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Revenue
            </button>
            <button
              type="button"
              onClick={() => setChartMetric('sessions')}
              className={`px-3 py-1 rounded text-[12px] font-bold transition-colors ${
                chartMetric === 'sessions'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Sessions
            </button>
          </div>
        </div>

        {weekly.length === 0 ? (
          <div className="h-28 flex items-center justify-center font-body text-[13px] text-light-outline">
            No session activity in the last 7 days.
          </div>
        ) : (
          <div className="grid grid-cols-7 gap-3 items-end h-28 pt-2">
            {weekly.map((day) => {
              const rawVal =
                chartMetric === 'revenue' ? Number(day.revenue_paise || 0) : Number(day.sessions || 0);
              const pct = Math.max(8, Math.round((rawVal / maxChartVal) * 100));
              const displayVal = chartMetric === 'revenue' ? formatINR(rawVal) : `${rawVal}`;

              return (
                <div key={day.date || day.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono text-[10px] text-light-on-surface-variant tabular-nums">
                    {displayVal}
                  </span>
                  <div className="w-full max-w-[38px] flex-1 flex items-end">
                    <div
                      className="w-full rounded-t-md bg-light-primary/85 hover:bg-light-primary transition-all"
                      style={{ height: `${pct}%` }}
                      title={`${day.day}: ${displayVal}`}
                    />
                  </div>
                  <span className="font-body text-[11px] font-bold text-light-on-surface-variant">{day.day}</span>
                </div>
              );
            })}
          </div>
        )}

        {peakDay && (
          <div className="mt-3 pt-2.5 border-t border-light-outline-variant/30 flex items-center justify-between font-body text-[12px] text-light-on-surface-variant">
            <span>
              Peak day:{' '}
              <strong className="text-light-on-surface">
                {peakDay.day} ({chartMetric === 'revenue' ? formatINR(peakDay.revenue_paise) : `${peakDay.sessions} sessions`})
              </strong>
            </span>
            <button
              type="button"
              onClick={() => navigate('/sessions')}
              className="font-bold text-light-primary hover:underline"
            >
              View all sessions →
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function KpiCard({ label, value, subtext, icon, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-4 shadow-[0_2px_12px_rgba(25,28,28,0.04)] hover:border-light-primary/50 transition-all flex flex-col gap-2"
    >
      <div className="flex items-center justify-between">
        <span className="font-body text-[13px] font-bold text-light-on-surface-variant">{label}</span>
        <span className="w-8 h-8 rounded-md bg-light-primary/10 text-light-primary flex items-center justify-center">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {icon}
          </span>
        </span>
      </div>
      <div className="font-headline text-[26px] leading-tight text-light-on-surface tabular-nums">{value}</div>
      <span className="font-body text-[12px] text-light-on-surface-variant truncate">{subtext}</span>
    </button>
  );
}
