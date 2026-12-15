import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAuditLog } from '../api/audit';
import { useAuditLog, usePlatformSettings, useSetMinFee, useUpdateSettings } from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatDateTimeIST } from '../lib/format';
import { EmptyState, ErrorState, SkeletonBlock } from './SharedUI';

const AUDIT_CATEGORIES = [
  { key: null, label: 'All' },
  { key: 'sessions', label: 'Sessions' },
  { key: 'clinicians', label: 'Clinicians' },
  { key: 'applications', label: 'Applications' },
  { key: 'clients', label: 'Users' },
  { key: 'payouts', label: 'Payouts' },
  { key: 'settings', label: 'Settings' },
];

function getAuditTargetLink(entry) {
  const cat = String(entry.category || '').toLowerCase();
  if (cat === 'payouts') {
    return { to: '/payouts?tab=ledger', label: 'View in Ledger →' };
  }
  if (cat === 'sessions') {
    return {
      to: entry.target_id
        ? `/sessions?status=all&search=${encodeURIComponent(entry.target_id)}`
        : '/sessions?status=all',
      label: 'View session →',
    };
  }
  if (cat === 'applications') {
    return { to: '/clinicians?tab=applications', label: 'View applications →' };
  }
  if (cat === 'clinicians') {
    return { to: '/clinicians', label: 'View clinicians →' };
  }
  if (cat === 'clients') {
    return { to: '/clients', label: 'View users →' };
  }
  return null;
}

export default function SettingsView({ onNotify }) {
  const navigate = useNavigate();
  const settingsQuery = usePlatformSettings();
  const updateSettings = useUpdateSettings();
  const setMinFee = useSetMinFee();

  const [category, setCategory] = useState(null);
  const [extraRows, setExtraRows] = useState([]);
  const [loadingMore, setLoadingMore] = useState(false);

  const auditQuery = useAuditLog({ category });

  const [commissionInput, setCommissionInput] = useState('18');
  const [minFeeInput, setMinFeeInput] = useState('200');
  const [confirmCommissionOpen, setConfirmCommissionOpen] = useState(false);
  const [confirmDisableBannerOpen, setConfirmDisableBannerOpen] = useState(false);

  useEffect(() => {
    if (settingsQuery.data?.commission_bps != null) {
      setCommissionInput(String(Math.round(settingsQuery.data.commission_bps / 100)));
    }
  }, [settingsQuery.data?.commission_bps]);

  useEffect(() => {
    if (settingsQuery.data?.min_fee_paise != null) {
      setMinFeeInput(String(Math.round(settingsQuery.data.min_fee_paise / 100)));
    }
  }, [settingsQuery.data?.min_fee_paise]);

  useEffect(() => {
    setExtraRows([]);
  }, [category, auditQuery.data]);

  const savedCommissionPct =
    settingsQuery.data?.commission_bps != null
      ? Math.round(settingsQuery.data.commission_bps / 100)
      : 18;

  const parsedCommission = Number(commissionInput);
  const commissionPct =
    commissionInput === '' || Number.isNaN(parsedCommission)
      ? savedCommissionPct
      : Math.max(0, Math.min(50, Math.round(parsedCommission)));

  const savedMinFeeRupees =
    settingsQuery.data?.min_fee_paise != null
      ? Math.round(settingsQuery.data.min_fee_paise / 100)
      : 200;
  const parsedMinFee = Number(minFeeInput);
  const minFeeRupees =
    minFeeInput === '' || Number.isNaN(parsedMinFee)
      ? savedMinFeeRupees
      : Math.max(0, Math.round(parsedMinFee));

  const handleSaveMinFee = async () => {
    try {
      await setMinFee.mutateAsync({ minFeePaise: minFeeRupees * 100 });
      onNotify?.(`Minimum clinician session fee updated to ₹${minFeeRupees}`);
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleConfirmSaveCommission = async () => {
    try {
      await updateSettings.mutateAsync({ commissionBps: commissionPct * 100 });
      setConfirmCommissionOpen(false);
      onNotify?.(`Platform fee updated to ${commissionPct}% (applies to new bookings only)`);
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleToggleCrisisBanner = async () => {
    const currentlyEnabled = Boolean(settingsQuery.data?.crisis_banner_enabled);
    if (currentlyEnabled) {
      setConfirmDisableBannerOpen(true);
      return;
    }
    try {
      await updateSettings.mutateAsync({ crisisBannerEnabled: true });
      onNotify?.('Crisis support banner enabled');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleConfirmDisableCrisisBanner = async () => {
    try {
      await updateSettings.mutateAsync({ crisisBannerEnabled: false });
      setConfirmDisableBannerOpen(false);
      onNotify?.('Crisis support banner disabled');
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

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Platform Configuration */}
      <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-5 shadow-[0_2px_12px_rgba(25,28,28,0.04)] flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-[22px] text-light-on-surface">Platform Controls</h2>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Configure clinical fee splits, safety banners, and onboarding rules.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant/40 font-mono text-[11px] text-light-on-surface-variant">
            <span className="w-2 h-2 rounded-full bg-success" />
            Fee: {savedCommissionPct}% · Clinician: {100 - savedCommissionPct}%
          </span>
        </div>

        {settingsQuery.isLoading ? (
          <SkeletonBlock className="h-48" />
        ) : settingsQuery.isError ? (
          <ErrorState message={getFriendlyError(settingsQuery.error)} onRetry={settingsQuery.refetch} />
        ) : (
          <>
            {/* Numeric Commission Input (0-50%) */}
            <div className="flex flex-col gap-2.5 p-4 rounded-md bg-light-surface-container-low">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="commission-input"
                  className="font-body text-[14px] font-bold text-light-on-surface"
                >
                  Unstuck Platform Commission (%)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="commission-input"
                    type="number"
                    min={0}
                    max={50}
                    step={1}
                    value={commissionInput}
                    onChange={(e) => setCommissionInput(e.target.value)}
                    onBlur={() => setCommissionInput(String(commissionPct))}
                    className="w-20 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[14px] font-bold text-center text-light-on-surface"
                  />
                  <span className="font-mono text-[13px] text-light-on-surface-variant">
                    % (Clinician keeps {100 - commissionPct}%)
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-body text-[12px] text-light-on-surface-variant">
                  Range 0–50%. Applies to new bookings only; existing bookings keep their original rate.
                </p>
                {commissionPct !== savedCommissionPct && (
                  <button
                    type="button"
                    disabled={updateSettings.isPending}
                    onClick={() => setConfirmCommissionOpen(true)}
                    className="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold disabled:opacity-50"
                  >
                    Save rate
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3 pb-4 border-b border-light-outline-variant/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="min-fee-input" className="font-body text-[14px] font-bold text-light-on-surface">
                  Minimum Clinician Session Fee (₹)
                </label>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[13px] text-light-outline">₹</span>
                  <input
                    id="min-fee-input"
                    type="number"
                    min="0"
                    step="50"
                    value={minFeeInput}
                    onChange={(e) => setMinFeeInput(e.target.value)}
                    className="w-24 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[14px] font-bold text-light-primary text-right"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-body text-[12px] text-light-on-surface-variant">
                  Clinicians cannot set their 1-hour session rate below this floor.
                </p>
                {minFeeRupees !== savedMinFeeRupees && (
                  <button
                    type="button"
                    disabled={setMinFee.isPending}
                    onClick={handleSaveMinFee}
                    className="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold disabled:opacity-50"
                  >
                    {setMinFee.isPending ? 'Saving…' : 'Save minimum fee'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between py-3 border-b border-light-outline-variant/30 gap-3">
              <div>
                <p className="font-body text-[14px] font-bold text-light-on-surface">
                  24/7 Crisis Support Banner
                </p>
                <p className="font-body text-[12px] text-light-on-surface-variant">
                  Display emergency helpline on user Account screens
                </p>
              </div>
              <button
                type="button"
                disabled={updateSettings.isPending}
                onClick={handleToggleCrisisBanner}
                aria-pressed={Boolean(settingsQuery.data?.crisis_banner_enabled)}
                className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 disabled:opacity-50 ${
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

            <div className="flex items-center justify-between py-3 gap-3">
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
                className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 disabled:opacity-50 ${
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
            {auditRows.map((entry) => {
              const targetLink = getAuditTargetLink(entry);
              return (
                <div
                  key={entry.id}
                  className="p-3 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/25 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-body text-[13px] text-light-on-surface">
                      <span className="font-bold">{entry.actor_name || 'Admin'}</span> · {entry.action}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className="inline-block px-2 py-0.5 rounded bg-light-surface-container font-mono text-[10px] uppercase text-light-on-surface-variant">
                        {entry.category}
                      </span>
                      {targetLink && (
                        <button
                          type="button"
                          onClick={() => navigate(targetLink.to)}
                          className="font-body text-[11px] font-bold text-light-primary hover:underline"
                        >
                          {targetLink.label}
                        </button>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-light-outline whitespace-nowrap shrink-0">
                    {formatDateTimeIST(entry.created_at)}
                  </span>
                </div>
              );
            })}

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

      {/* Confirm Commission Change Dialog */}
      {confirmCommissionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
          <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-md shadow-xl p-6 flex flex-col gap-4">
            <h3 className="font-headline text-[20px] text-light-on-surface">
              Confirm platform fee change
            </h3>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Change platform fee from <strong>{savedCommissionPct}%</strong> to{' '}
              <strong>{commissionPct}%</strong> for new bookings only?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCommissionOpen(false)}
                className="px-4 py-2 rounded-md border border-light-outline-variant text-[13px] font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updateSettings.isPending}
                onClick={handleConfirmSaveCommission}
                className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary text-[13px] font-bold disabled:opacity-50"
              >
                {updateSettings.isPending ? 'Saving…' : 'Confirm Change'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Disable Crisis Banner Dialog */}
      {confirmDisableBannerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
          <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-md shadow-xl p-6 flex flex-col gap-4">
            <h3 className="font-headline text-[20px] text-light-on-surface">
              Disable 24/7 Crisis Support Banner?
            </h3>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Users will no longer see the emergency helpline banner on their Account screen.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDisableBannerOpen(false)}
                className="px-4 py-2 rounded-md border border-light-outline-variant text-[13px] font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updateSettings.isPending}
                onClick={handleConfirmDisableCrisisBanner}
                className="px-4 py-2 rounded-md bg-light-error text-light-on-error text-[13px] font-bold disabled:opacity-50"
              >
                {updateSettings.isPending ? 'Updating…' : 'Disable Banner'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
