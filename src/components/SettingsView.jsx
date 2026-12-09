import { useEffect, useState } from 'react';
import { listAuditLog } from '../api/audit';
import { useAuditLog, usePlatformSettings, useUpdateSettings } from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatDateTimeIST } from '../lib/format';
import { EmptyState, ErrorState, SkeletonBlock } from './SharedUI';

const AUDIT_CATEGORIES = [
  { key: null, label: 'All' },
  { key: 'sessions', label: 'Sessions' },
  { key: 'clinicians', label: 'Clinicians' },
  { key: 'applications', label: 'Applications' },
  { key: 'clients', label: 'Clients' },
  { key: 'payouts', label: 'Payouts' },
  { key: 'settings', label: 'Settings' },
];

export default function SettingsView({ onNotify }) {
  const settingsQuery = usePlatformSettings();
  const updateSettings = useUpdateSettings();

  const [category, setCategory] = useState(null);
  const [extraRows, setExtraRows] = useState([]);
  const [loadingMore, setLoadingMore] = useState(false);

  const auditQuery = useAuditLog({ category });

  const [commissionPct, setCommissionPct] = useState(15);

  useEffect(() => {
    if (settingsQuery.data?.commission_bps != null) {
      setCommissionPct(Math.round(settingsQuery.data.commission_bps / 100));
    }
  }, [settingsQuery.data?.commission_bps]);

  useEffect(() => {
    setExtraRows([]);
  }, [category, auditQuery.data]);

  const handleSaveCommission = async () => {
    try {
      await updateSettings.mutateAsync({ commissionBps: commissionPct * 100 });
      onNotify?.(`Commission updated to ${commissionPct}% (applies to new bookings only)`);
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleToggleCrisisBanner = async () => {
    const next = !settingsQuery.data?.crisis_banner_enabled;
    try {
      await updateSettings.mutateAsync({ crisisBannerEnabled: next });
      onNotify?.(next ? 'Crisis support banner enabled' : 'Crisis support banner disabled');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleToggleRequireLicense = async () => {
    const next = !settingsQuery.data?.require_license_number;
    try {
      await updateSettings.mutateAsync({ requireLicenseNumber: next });
      onNotify?.(
        next
          ? 'Licence number now required before approving a clinician'
          : 'Licence number gate disabled'
      );
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const auditRows = [...(auditQuery.data || []), ...extraRows];
  const canLoadMore = (auditQuery.data?.length || 0) >= 50 || extraRows.length > 0;

  const handleLoadMore = async () => {
    if (auditRows.length === 0) return;
    const smallestId = auditRows[auditRows.length - 1]?.id;
    if (!smallestId) return;
    setLoadingMore(true);
    try {
      const more = await listAuditLog({ category, limit: 50, before: smallestId });
      if (more && more.length > 0) {
        setExtraRows((prev) => [...prev, ...more]);
      } else {
        onNotify?.('No older audit entries');
      }
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const savedCommissionPct =
    settingsQuery.data?.commission_bps != null
      ? Math.round(settingsQuery.data.commission_bps / 100)
      : 15;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Platform Configuration */}
      <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-5 shadow-[0_2px_12px_rgba(25,28,28,0.04)] flex flex-col gap-5">
        <div>
          <h2 className="font-headline text-[22px] text-light-on-surface">Platform Controls</h2>
          <p className="font-body text-[13px] text-light-on-surface-variant">
            Configure clinical fee splits, safety banners, and onboarding rules.
          </p>
        </div>

        {settingsQuery.isLoading ? (
          <SkeletonBlock className="h-48" />
        ) : settingsQuery.isError ? (
          <ErrorState message={getFriendlyError(settingsQuery.error)} onRetry={settingsQuery.refetch} />
        ) : (
          <>
            <div className="flex flex-col gap-2.5 p-4 rounded-md bg-light-surface-container-low">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="commission-slider"
                  className="font-body text-[14px] font-bold text-light-on-surface"
                >
                  Unstuck Platform Commission
                </label>
                <span className="font-mono text-[14px] font-semibold text-light-primary tabular-nums">
                  {commissionPct}% (Clinician keeps {100 - commissionPct}%)
                </span>
              </div>
              <input
                id="commission-slider"
                type="range"
                min={5}
                max={30}
                step={1}
                value={commissionPct}
                onChange={(e) => setCommissionPct(Number(e.target.value))}
                className="accent-[#004643] cursor-pointer"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-body text-[12px] text-light-on-surface-variant">
                  Applies to new bookings only. Existing bookings keep the rate they were booked at.
                </p>
                {commissionPct !== savedCommissionPct && (
                  <button
                    type="button"
                    disabled={updateSettings.isPending}
                    onClick={handleSaveCommission}
                    className="px-3 py-1 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold disabled:opacity-50"
                  >
                    {updateSettings.isPending ? 'Saving…' : 'Save rate'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between py-3 border-b border-light-outline-variant/30">
              <div>
                <p className="font-body text-[14px] font-bold text-light-on-surface">
                  24/7 Crisis Support Banner
                </p>
                <p className="font-body text-[12px] text-light-on-surface-variant">
                  Display emergency helpline on client Account screens
                </p>
              </div>
              <button
                type="button"
                disabled={updateSettings.isPending}
                onClick={handleToggleCrisisBanner}
                aria-pressed={Boolean(settingsQuery.data?.crisis_banner_enabled)}
                className={`w-12 h-7 rounded-full transition-colors p-1 disabled:opacity-50 ${
                  settingsQuery.data?.crisis_banner_enabled ? 'bg-light-primary' : 'bg-light-outline-variant'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    settingsQuery.data?.crisis_banner_enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between py-3">
              <div>
                <p className="font-body text-[14px] font-bold text-light-on-surface">
                  Require licence number before approving a clinician
                </p>
                <p className="font-body text-[12px] text-light-on-surface-variant">
                  Blocks clinician approval unless a licence number is on file
                </p>
              </div>
              <button
                type="button"
                disabled={updateSettings.isPending}
                onClick={handleToggleRequireLicense}
                aria-pressed={Boolean(settingsQuery.data?.require_license_number)}
                className={`w-12 h-7 rounded-full transition-colors p-1 disabled:opacity-50 ${
                  settingsQuery.data?.require_license_number ? 'bg-light-primary' : 'bg-light-outline-variant'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    settingsQuery.data?.require_license_number ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Audit Log */}
      <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-5 shadow-[0_2px_12px_rgba(25,28,28,0.04)] flex flex-col gap-4">
        <div>
          <h2 className="font-headline text-[22px] text-light-on-surface">Administrative Audit Log</h2>
          <p className="font-body text-[13px] text-light-on-surface-variant">
            Database-recorded trail of administrative actions.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {AUDIT_CATEGORIES.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => setCategory(c.key)}
              className={`px-3 py-1 rounded-full font-body text-[12px] font-bold transition-colors ${
                category === c.key
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {auditQuery.isLoading ? (
          <SkeletonBlock className="h-64" />
        ) : auditQuery.isError ? (
          <ErrorState message={getFriendlyError(auditQuery.error)} onRetry={auditQuery.refetch} />
        ) : auditRows.length === 0 ? (
          <EmptyState icon="history" title="No audit events" description="Actions will appear here." />
        ) : (
          <div className="flex flex-col gap-2 max-h-[420px] overflow-y-auto pr-1">
            {auditRows.map((entry) => (
              <div
                key={entry.id}
                className="p-3 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/25 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-body text-[13px] text-light-on-surface">
                    <span className="font-bold">{entry.actor_name || 'Admin'}</span> · {entry.action}
                  </p>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded bg-light-surface-container font-mono text-[10px] uppercase text-light-on-surface-variant">
                    {entry.category}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-light-outline whitespace-nowrap shrink-0">
                  {formatDateTimeIST(entry.created_at)}
                </span>
              </div>
            ))}

            {canLoadMore && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="mt-2 py-2 px-4 rounded-md border border-light-outline-variant font-body text-[12px] font-bold text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-50"
              >
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
