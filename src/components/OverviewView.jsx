import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdminOverview } from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatINR } from '../lib/format';
import { EmptyState, ErrorState, SkeletonBlock } from './SharedUI';

export default function OverviewView() {
  const navigate = useNavigate();
  const [chartMetric, setChartMetric] = useState('revenue');
  const { data, isLoading, isError, error, refetch } = useAdminOverview();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-32" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <SkeletonBlock className="h-72 lg:col-span-2" />
          <SkeletonBlock className="h-72" />
        </div>
      </div>
    );
  }

  if (isError) {
    return <ErrorState message={getFriendlyError(error)} onRetry={refetch} />;
  }

  if (!data) {
    return <EmptyState icon="dashboard" title="No overview data available" />;
  }

  const grossLast7d = Number(data.gross_last_7d_paise || 0);
  const grossPrev7d = Number(data.gross_prev_7d_paise || 0);
  let grossTrend = null;
  let grossTrendPositive = true;
  if (grossPrev7d > 0) {
    const pct = Math.round(((grossLast7d - grossPrev7d) / grossPrev7d) * 100);
    grossTrend = `${pct >= 0 ? '+' : ''}${pct}% vs prior 7 days`;
    grossTrendPositive = pct >= 0;
  }

  const booked30d = Number(data.booked_last_30d || 0);
  const cancelled30d = Number(data.cancelled_last_30d || 0);
  const cancellationTrend =
    booked30d > 0 ? `${Math.round((cancelled30d / booked30d) * 100)}% cancellation (30 d)` : null;

  const newClients7d = Number(data.new_clients_7d || 0);
  const weekly = Array.isArray(data.weekly) ? data.weekly : [];
  const specialties = Array.isArray(data.specialties) ? data.specialties : [];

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

  const maxSpecialtyCount = Math.max(...specialties.map((s) => Number(s.count || 0)), 1);

  return (
    <div className="flex flex-col gap-6">
      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Gross Booking Volume"
          value={formatINR(data.gross_paise)}
          subtext={`Platform net: ${formatINR(data.platform_fee_paise)}`}
          trend={grossTrend}
          trendPositive={grossTrendPositive}
          icon="account_balance_wallet"
          onClick={() => navigate('/payouts')}
        />
        <KpiCard
          label="Active & Upcoming"
          value={String(data.upcoming_count ?? 0)}
          subtext={`${data.completed_count ?? 0} completed · ${data.total_bookings ?? 0} total`}
          trend={cancellationTrend}
          trendPositive={false}
          icon="event_available"
          onClick={() => navigate('/sessions')}
        />
        <KpiCard
          label="Verified Clinicians"
          value={`${data.verified_clinicians ?? 0} / ${data.total_clinicians ?? 0}`}
          subtext={`${data.pending_applications ?? 0} pending`}
          trend={
            Number(data.pending_applications || 0) > 0
              ? `${data.pending_applications} need review`
              : null
          }
          trendPositive={false}
          icon="psychology"
          onClick={() => navigate('/clinicians')}
        />
        <KpiCard
          label="Active Clients"
          value={String(data.active_clients ?? 0)}
          subtext={`${data.total_clients ?? 0} total`}
          trend={newClients7d > 0 ? `+${newClients7d} this week` : null}
          trendPositive
          icon="group"
          onClick={() => navigate('/clients')}
        />
      </section>

      {/* Main Analytics Row */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Weekly Volume Chart */}
        <div className="lg:col-span-2 bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-5 shadow-[0_2px_12px_rgba(25,28,28,0.04)] flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-headline text-[20px] text-light-on-surface">Weekly Session & Revenue Pace</h2>
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Last 7 days in IST across confirmed & completed sessions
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
            <div className="h-44 flex items-center justify-center font-body text-[13px] text-light-outline">
              No session activity in the last 7 days.
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-3 items-end h-44 pt-4">
              {weekly.map((day) => {
                const rawVal =
                  chartMetric === 'revenue' ? Number(day.revenue_paise || 0) : Number(day.sessions || 0);
                const pct = Math.max(8, Math.round((rawVal / maxChartVal) * 100));
                const displayVal = chartMetric === 'revenue' ? formatINR(rawVal) : `${rawVal}`;

                return (
                  <div key={day.date || day.day} className="flex flex-col items-center gap-2 h-full justify-end">
                    <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                      {displayVal}
                    </span>
                    <div className="w-full max-w-[44px] flex-1 flex items-end">
                      <div
                        className="w-full rounded-t-md bg-light-primary/85 hover:bg-light-primary transition-all"
                        style={{ height: `${pct}%` }}
                        title={`${day.day}: ${displayVal}`}
                      />
                    </div>
                    <span className="font-body text-[12px] font-bold text-light-on-surface-variant">{day.day}</span>
                  </div>
                );
              })}
            </div>
          )}

          {peakDay && (
            <div className="mt-4 pt-3 border-t border-light-outline-variant/30 flex items-center justify-between font-body text-[12px] text-light-on-surface-variant">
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
        </div>

        {/* Specialty Coverage */}
        <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-5 shadow-[0_2px_12px_rgba(25,28,28,0.04)] flex flex-col">
          <h2 className="font-headline text-[20px] text-light-on-surface">Specialty Coverage</h2>
          <p className="font-body text-[13px] text-light-on-surface-variant mb-4">
            Verified clinicians by primary focus area
          </p>

          {specialties.length === 0 ? (
            <div className="flex-1 flex items-center justify-center font-body text-[13px] text-light-outline">
              No specialty data yet.
            </div>
          ) : (
            <div className="flex flex-col gap-3 flex-1 justify-center">
              {specialties.map((item) => {
                const count = Number(item.count || 0);
                const widthPct = Math.round((count / maxSpecialtyCount) * 100);
                return (
                  <div key={item.label} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-body font-medium text-light-on-surface truncate">{item.label}</span>
                      <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                        {count}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-light-surface-container-low overflow-hidden">
                      <div
                        className="h-full rounded-full bg-light-primary transition-all"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function KpiCard({ label, value, subtext, trend, trendPositive, icon, onClick }) {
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
      <div className="font-headline text-[28px] leading-tight text-light-on-surface tabular-nums">{value}</div>
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="font-body text-[12px] text-light-on-surface-variant truncate">{subtext}</span>
        {trend && (
          <span
            className={`font-mono text-[11px] font-semibold shrink-0 ${
              trendPositive ? 'text-success' : 'text-accent'
            }`}
          >
            {trend}
          </span>
        )}
      </div>
    </button>
  );
}
