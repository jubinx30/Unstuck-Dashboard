import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PAGE_SIZE,
  useAdminCounts,
  useBookingsList,
  useClientsList,
  usePlatformMetrics,
  useSetClientStatus,
} from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatDateIST, formatINR, formatRelativeFuture, formatSlotIST } from '../lib/format';
import { CLIENT_STATUS, FORMAT_LABELS, getStatusMeta } from '../lib/labels';
import { getSessionLifecycleMeta, isPaidSession } from '../lib/metrics';
import CallLogsSection from './CallLogsSection';
import { EmptyState, ErrorState, PaginationBar, StatusBadge, TableSkeleton } from './SharedUI';

const CLIENT_CHIPS = [
  { key: 'all', label: 'All', status: null },
  { key: 'active', label: 'Active', status: 'active', countKey: 'active' },
  { key: 'flagged', label: 'Flagged', status: 'flagged', countKey: 'flagged', hideWhenZero: true },
  { key: 'suspended', label: 'Suspended', status: 'suspended', countKey: 'suspended', hideWhenZero: true },
];

export default function ClientsView({ search, onNotify }) {
  const [chip, setChip] = useState('all');
  const [offset, setOffset] = useState(0);
  const [selectedClient, setSelectedClient] = useState(null);
  const [mountNow] = useState(() => Date.now());

  useEffect(() => {
    setOffset(0);
  }, [search, chip]);

  const activeChip = CLIENT_CHIPS.find((c) => c.key === chip) || CLIENT_CHIPS[0];
  const countsQuery = useAdminCounts();
  const clientsQuery = useClientsList({ search, status: activeChip.status, offset });
  const metricsQuery = usePlatformMetrics();

  const rows = clientsQuery.data || [];
  const totalCount = rows[0]?.total_count ?? 0;

  // Build per-user session summaries from shared metrics (paid sessions only)
  const userStatsMap = useMemo(() => {
    const map = new Map();
    const paidSessions = metricsQuery.data?.paidSessions || [];
    for (const s of paidSessions) {
      if (!s.client_id) continue;
      let entry = map.get(s.client_id);
      if (!entry) {
        entry = { completed: 0, upcoming: 0, nextStartsAt: null, paidPaise: 0, refundedPaise: 0 };
        map.set(s.client_id, entry);
      }
      if (s.status === 'completed') entry.completed += 1;
      if (s.status === 'confirmed') {
        entry.upcoming += 1;
        if (s.starts_at && new Date(s.starts_at).getTime() >= mountNow) {
          if (!entry.nextStartsAt || new Date(s.starts_at) < new Date(entry.nextStartsAt)) {
            entry.nextStartsAt = s.starts_at;
          }
        }
      }
      if (s.payment_status === 'refunded') {
        entry.refundedPaise += Number(s.fee_paise) || 0;
      } else if (s.payment_status === 'verified' || s.payment_status === 'refund_pending') {
        entry.paidPaise += Number(s.fee_paise) || 0;
      }
    }
    return map;
  }, [metricsQuery.data?.paidSessions, mountNow]);

  const visibleChips = CLIENT_CHIPS.filter((c) => {
    if (!c.hideWhenZero || !c.countKey) return true;
    const count = countsQuery.data?.clients?.[c.countKey] ?? 0;
    return count > 0 || chip === c.key;
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        {visibleChips.map((c) => {
          const isActive = chip === c.key;
          const count = c.countKey ? (countsQuery.data?.clients?.[c.countKey] ?? 0) : null;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => setChip(c.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-body text-[13px] font-bold transition-colors ${
                isActive
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant/50 text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span>{c.label}</span>
              {count !== null && count > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full font-mono text-[11px] tabular-nums ${
                    isActive
                      ? 'bg-light-on-primary/20 text-light-on-primary'
                      : 'bg-light-surface-container text-light-on-surface'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {clientsQuery.isLoading ? (
        <TableSkeleton rows={6} />
      ) : clientsQuery.isError ? (
        <ErrorState message={getFriendlyError(clientsQuery.error)} onRetry={clientsQuery.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="group"
          title="No users found"
          description="Try clearing the search or switching account status filters."
        />
      ) : (
        <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 shadow-[0_2px_12px_rgba(25,28,28,0.04)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant/40 bg-light-surface-container-low/60 font-body text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4">Last sign-in</th>
                  <th className="py-3 px-4">Sessions (Comp / Upc)</th>
                  <th className="py-3 px-4">Next session</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/25 font-body text-[13px]">
                {rows.map((client) => {
                  const statusMeta = getStatusMeta(CLIENT_STATUS, client.account_status);
                  const stats = userStatsMap.get(client.id);
                  const completed = stats?.completed ?? 0;
                  const upcoming = stats?.upcoming ?? 0;
                  const nextRel = stats?.nextStartsAt
                    ? formatRelativeFuture(stats.nextStartsAt, mountNow)
                    : null;

                  return (
                    <tr
                      key={client.id}
                      onClick={() => setSelectedClient(client)}
                      className="hover:bg-light-surface-container-low/60 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-light-primary/12 text-light-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                            {client.initials || client.full_name?.slice(0, 2).toUpperCase() || '?'}
                          </div>
                          <div>
                            <div className="font-bold text-light-on-surface">{client.full_name}</div>
                            <div className="font-mono text-[11px] text-light-outline">{client.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-light-on-surface-variant whitespace-nowrap">
                        {formatDateIST(client.created_at)}
                      </td>
                      <td className="py-3 px-4 text-light-on-surface-variant whitespace-nowrap">
                        {client.last_sign_in_at ? formatDateIST(client.last_sign_in_at) : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-light-on-surface tabular-nums">
                        {completed} / {upcoming}
                      </td>
                      <td className="py-3 px-4 text-light-on-surface whitespace-nowrap">
                        {stats?.nextStartsAt ? (
                          <div>
                            <div>{formatSlotIST(stats.nextStartsAt)}</div>
                            {nextRel && (
                              <div className="font-mono text-[11px] text-light-primary">{nextRel}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-light-outline">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge meta={statusMeta} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            offset={offset}
            limit={PAGE_SIZE}
            count={rows.length}
            totalCount={totalCount}
            onPageChange={setOffset}
          />
        </div>
      )}

      {selectedClient && (
        <ClientDetailDrawer
          client={selectedClient}
          stats={userStatsMap.get(selectedClient.id)}
          onClose={() => setSelectedClient(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function ClientDetailDrawer({ client, stats, onClose, onNotify }) {
  const navigate = useNavigate();
  const [actionMode, setActionMode] = useState(null); // 'flagged' | 'suspended' | null
  const [actionReason, setActionReason] = useState('');
  const [mountNow] = useState(() => Date.now());

  const bookingsQuery = useBookingsList({ clientId: client.id, limit: 25 });
  const setClientStatus = useSetClientStatus();

  const statusMeta = getStatusMeta(CLIENT_STATUS, client.account_status);
  const linkedSessions = bookingsQuery.data || [];
  const paidClientSessions = linkedSessions.filter(isPaidSession);

  const paidPaise = stats?.paidPaise ?? 0;
  const refundedPaise = stats?.refundedPaise ?? 0;
  const netPaise = Math.max(0, paidPaise - refundedPaise);

  const handleStatusChange = async (nextStatus, reason = null) => {
    try {
      await setClientStatus.mutateAsync({
        clientId: client.id,
        status: nextStatus,
        reason,
      });
      onNotify?.(`User marked ${nextStatus}`);
      setActionMode(null);
      setActionReason('');
      onClose();
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-light-on-surface/40">
      <div className="w-full max-w-full sm:max-w-[582px] bg-light-surface-container-lowest h-full overflow-y-auto shadow-2xl p-4 sm:p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3 border-b border-light-outline-variant/30 pb-4">
          <div>
            <h2 className="font-headline text-[22px] text-light-on-surface">{client.full_name}</h2>
            <p className="font-mono text-[12px] text-light-outline">{client.email}</p>
            <StatusBadge meta={statusMeta} className="mt-2" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-8 h-8 rounded-md flex items-center justify-center text-light-outline hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Privacy note */}
        <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-light-primary/8 text-light-primary font-body text-[11px]">
          <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
            lock
          </span>
          <span>
            Operational data only — no session recordings, clinical notes, or medical records are visible to admins.
          </span>
        </div>

        {/* Operational & Financial Summary */}
        <div className="grid grid-cols-2 gap-3 p-4 rounded-md bg-light-surface-container-low font-body text-[13px]">
          <div>
            <span className="text-[11px] text-light-outline block">Sessions (Comp / Upc)</span>
            <span className="font-mono font-bold">
              {stats?.completed ?? 0} / {stats?.upcoming ?? 0}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">Paid / Refunded (Net)</span>
            <span className="font-mono font-bold">
              {formatINR(paidPaise)} / {formatINR(refundedPaise)} ({formatINR(netPaise)})
            </span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">Primary Clinician</span>
            <span className="font-bold">{client.primary_therapist || '—'}</span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">Format preference</span>
            <span className="font-bold">
              {FORMAT_LABELS[client.default_format] || client.default_format || '—'}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">Reminders</span>
            <span className="font-bold">{client.reminders_enabled ? 'Enabled' : 'Disabled'}</span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">Sessions Link</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(
                  `/sessions?status=all&search=${encodeURIComponent(client.email || client.full_name)}`
                );
              }}
              className="font-body text-[12px] font-bold text-light-primary hover:underline"
            >
              View sessions →
            </button>
          </div>
          {client.status_reason && (
            <div className="col-span-2 pt-1 border-t border-light-outline-variant/25">
              <span className="text-[11px] text-light-outline block">Status Reason</span>
              <span className="text-light-on-surface">{client.status_reason}</span>
            </div>
          )}
        </div>

        {/* Account Actions */}
        <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant/30">
          <p className="font-body text-[12px] text-light-on-surface-variant">
            Flagging or suspending requires a reason and is recorded in the audit log.
          </p>
          <div className="flex flex-wrap gap-2">
            {client.account_status !== 'flagged' && (
              <button
                type="button"
                disabled={setClientStatus.isPending}
                onClick={() => {
                  setActionReason('');
                  setActionMode('flagged');
                }}
                className="px-3.5 py-1.5 rounded-md bg-light-secondary-container text-light-on-secondary-container font-body text-[12px] font-bold disabled:opacity-50"
              >
                Flag
              </button>
            )}
            {client.account_status !== 'suspended' && (
              <button
                type="button"
                disabled={setClientStatus.isPending}
                onClick={() => {
                  setActionReason('');
                  setActionMode('suspended');
                }}
                className="px-3.5 py-1.5 rounded-md bg-light-error-container text-light-on-error-container font-body text-[12px] font-bold disabled:opacity-50"
              >
                Suspend
              </button>
            )}
            {client.account_status !== 'active' && (
              <button
                type="button"
                disabled={setClientStatus.isPending}
                onClick={() => handleStatusChange('active', 'Restored by admin')}
                className="px-3.5 py-1.5 rounded-md bg-success text-white font-body text-[12px] font-bold disabled:opacity-50"
              >
                Restore Active
              </button>
            )}
          </div>

          {actionMode && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!actionReason.trim()) return;
                handleStatusChange(actionMode, actionReason.trim());
              }}
              className={`mt-2 p-3 rounded-md border flex flex-col gap-2 ${
                actionMode === 'suspended'
                  ? 'bg-light-error-container/25 border-light-error/30'
                  : 'bg-light-secondary-container/25 border-light-secondary/30'
              }`}
            >
              <label className="font-body text-[12px] font-bold text-light-on-surface">
                {actionMode === 'suspended' ? 'Suspension reason *' : 'Flag reason *'}
              </label>
              <input
                type="text"
                required
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder={
                  actionMode === 'suspended'
                    ? 'Reason for suspending user...'
                    : 'Reason for flagging user...'
                }
                className="px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActionMode(null)}
                  className="px-3 py-1 rounded-md border border-light-outline-variant text-[12px] font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!actionReason.trim() || setClientStatus.isPending}
                  className={`px-3 py-1 rounded-md text-[12px] font-bold disabled:opacity-50 ${
                    actionMode === 'suspended'
                      ? 'bg-light-error text-light-on-error'
                      : 'bg-light-primary text-light-on-primary'
                  }`}
                >
                  {actionMode === 'suspended' ? 'Confirm Suspend' : 'Confirm Flag'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Linked Sessions (Upcoming & Past) */}
        <div className="flex flex-col gap-3 pt-3 border-t border-light-outline-variant/30">
          <h3 className="font-headline text-[17px] text-light-on-surface">Sessions</h3>
          {bookingsQuery.isLoading ? (
            <p className="font-body text-[12px] text-light-outline">Loading sessions…</p>
          ) : (() => {
            const upcomingSessions = paidClientSessions.filter((b) => {
              const isPastTime = b.starts_at ? new Date(b.starts_at).getTime() < mountNow : false;
              return !isPastTime && b.status !== 'completed' && b.status !== 'cancelled';
            });
            const pastSessions = paidClientSessions.filter((b) => !upcomingSessions.includes(b));

            const renderSessionCard = (b) => {
              const bMeta = getSessionLifecycleMeta(b);
              return (
                <div
                  key={b.id}
                  className="p-3 rounded-md bg-light-surface-container-low flex flex-col gap-1.5 text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-body text-[13px] font-bold text-light-on-surface truncate">
                        {b.therapist_name}
                      </p>
                      <p className="font-body text-[11px] text-light-outline">
                        {formatSlotIST(b.starts_at)} · {FORMAT_LABELS[b.format] || b.format}
                      </p>
                    </div>
                    <p className="font-mono text-[12px] font-bold shrink-0">
                      {formatINR(b.fee_paise)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-light-outline-variant/20">
                    <StatusBadge meta={bMeta} />
                    {b.payment_reference && (
                      <span className="font-mono text-[10px] text-light-outline truncate max-w-[160px]">
                        Ref: {b.payment_reference}
                      </span>
                    )}
                  </div>
                </div>
              );
            };

            return (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-body text-[12px] font-bold text-light-on-surface">
                      Upcoming Slots
                    </span>
                    <span className="font-mono text-[11px] text-light-outline">
                      {upcomingSessions.length}
                    </span>
                  </div>
                  {upcomingSessions.length === 0 ? (
                    <p className="font-body text-[12px] text-light-outline">No upcoming sessions.</p>
                  ) : (
                    <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
                      {upcomingSessions.map(renderSessionCard)}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant/20">
                  <div className="flex items-center justify-between">
                    <span className="font-body text-[12px] font-bold text-light-on-surface-variant">
                      Past Slots
                    </span>
                    <span className="font-mono text-[11px] text-light-outline">
                      {pastSessions.length}
                    </span>
                  </div>
                  {pastSessions.length === 0 ? (
                    <p className="font-body text-[12px] text-light-outline">No past sessions.</p>
                  ) : (
                    <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
                      {pastSessions.map(renderSessionCard)}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        <CallLogsSection clientId={client.id} />
      </div>
    </div>
  );
}
