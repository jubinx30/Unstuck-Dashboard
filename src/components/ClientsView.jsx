import { useEffect, useState } from 'react';
import {
  PAGE_SIZE,
  useAdminCounts,
  useBookingsList,
  useClientsList,
  useSetClientStatus,
} from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatDateIST, formatINR, formatSlotIST } from '../lib/format';
import { BOOKING_STATUS, CLIENT_STATUS, FORMAT_LABELS, getStatusMeta, PAYMENT_STATUS } from '../lib/labels';
import CallLogsSection from './CallLogsSection';
import { EmptyState, ErrorState, PaginationBar, TableSkeleton } from './SharedUI';

const CLIENT_CHIPS = [
  { key: 'all', label: 'All', status: null },
  { key: 'active', label: 'Active', status: 'active', countKey: 'active' },
  { key: 'flagged', label: 'Flagged', status: 'flagged', countKey: 'flagged' },
  { key: 'suspended', label: 'Suspended', status: 'suspended', countKey: 'suspended' },
];

export default function ClientsView({ search, onNotify }) {
  const [chip, setChip] = useState('all');
  const [offset, setOffset] = useState(0);
  const [selectedClient, setSelectedClient] = useState(null);

  useEffect(() => {
    setOffset(0);
  }, [search, chip]);

  const activeChip = CLIENT_CHIPS.find((c) => c.key === chip) || CLIENT_CHIPS[0];
  const countsQuery = useAdminCounts();
  const clientsQuery = useClientsList({ search, status: activeChip.status, offset });

  const rows = clientsQuery.data || [];
  const totalCount = rows[0]?.total_count ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        {CLIENT_CHIPS.map((c) => {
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
              {count !== null && (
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
                  <th className="py-3 px-4">Last Sign-in</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4">Sessions</th>
                  <th className="py-3 px-4">Total Spend</th>
                  <th className="py-3 px-4">Primary Clinician</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/25 font-body text-[13px]">
                {rows.map((client) => {
                  const statusMeta = getStatusMeta(CLIENT_STATUS, client.account_status);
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
                      <td className="py-3 px-4 text-light-on-surface-variant">
                        {FORMAT_LABELS[client.default_format] || client.default_format || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-light-on-surface tabular-nums">
                        {client.sessions_count ?? 0}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-light-on-surface tabular-nums">
                        {formatINR(client.total_spend_paise)}
                      </td>
                      <td className="py-3 px-4 text-light-on-surface-variant">
                        {client.primary_therapist || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.badge}`}>
                          {statusMeta.label}
                        </span>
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
          onClose={() => setSelectedClient(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function ClientDetailDrawer({ client, onClose, onNotify }) {
  const [suspendMode, setSuspendMode] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [mountNow] = useState(() => Date.now());

  const bookingsQuery = useBookingsList({ clientId: client.id, limit: 25 });
  const setClientStatus = useSetClientStatus();

  const statusMeta = getStatusMeta(CLIENT_STATUS, client.account_status);
  const linkedSessions = bookingsQuery.data || [];

  const handleStatusChange = async (nextStatus, reason = null) => {
    try {
      await setClientStatus.mutateAsync({
        clientId: client.id,
        status: nextStatus,
        reason,
      });
      onNotify?.(`User marked ${nextStatus}`);
      setSuspendMode(false);
      onClose();
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-light-on-surface/40">
      <div className="w-full max-w-[582px] bg-light-surface-container-lowest h-full overflow-y-auto shadow-2xl p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3 border-b border-light-outline-variant/30 pb-4">
          <div>
            <h2 className="font-headline text-[22px] text-light-on-surface">{client.full_name}</h2>
            <p className="font-mono text-[12px] text-light-outline">{client.email}</p>
            <span className={`inline-block mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.badge}`}>
              {statusMeta.label}
            </span>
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

        <div className="grid grid-cols-2 gap-3 p-4 rounded-md bg-light-surface-container-low font-body text-[13px]">
          <div>
            <span className="text-[11px] text-light-outline block">Sessions</span>
            <span className="font-mono font-bold">{client.sessions_count ?? 0}</span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">Total Spend</span>
            <span className="font-mono font-bold">{formatINR(client.total_spend_paise)}</span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">Default Format</span>
            <span className="font-bold">
              {FORMAT_LABELS[client.default_format] || client.default_format || '—'}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-light-outline block">Reminders</span>
            <span className="font-bold">{client.reminders_enabled ? 'Enabled' : 'Disabled'}</span>
          </div>
          {client.status_reason && (
            <div className="col-span-2">
              <span className="text-[11px] text-light-outline block">Status Reason</span>
              <span className="text-light-on-surface">{client.status_reason}</span>
            </div>
          )}
        </div>

        {/* Account Actions */}
        <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant/30">
          <p className="font-body text-[12px] text-light-on-surface-variant">
            Suspended users cannot book new sessions.
          </p>
          <div className="flex flex-wrap gap-2">
            {client.account_status !== 'flagged' && (
              <button
                type="button"
                disabled={setClientStatus.isPending}
                onClick={() => handleStatusChange('flagged')}
                className="px-3.5 py-1.5 rounded-md bg-light-secondary-container text-light-on-secondary-container font-body text-[12px] font-bold disabled:opacity-50"
              >
                Flag
              </button>
            )}
            {client.account_status !== 'suspended' && (
              <button
                type="button"
                disabled={setClientStatus.isPending}
                onClick={() => setSuspendMode(true)}
                className="px-3.5 py-1.5 rounded-md bg-light-error-container text-light-on-error-container font-body text-[12px] font-bold disabled:opacity-50"
              >
                Suspend
              </button>
            )}
            {client.account_status !== 'active' && (
              <button
                type="button"
                disabled={setClientStatus.isPending}
                onClick={() => handleStatusChange('active')}
                className="px-3.5 py-1.5 rounded-md bg-success text-white font-body text-[12px] font-bold disabled:opacity-50"
              >
                Reactivate
              </button>
            )}
          </div>

          {suspendMode && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!suspendReason.trim()) return;
                handleStatusChange('suspended', suspendReason.trim());
              }}
              className="mt-2 p-3 rounded-md bg-light-error-container/25 border border-light-error/30 flex flex-col gap-2"
            >
              <label className="font-body text-[12px] font-bold text-light-on-surface">
                Suspension reason *
              </label>
              <input
                type="text"
                required
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Reason for suspending user..."
                className="px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSuspendMode(false)}
                  className="px-3 py-1 rounded-md border border-light-outline-variant text-[12px] font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!suspendReason.trim() || setClientStatus.isPending}
                  className="px-3 py-1 rounded-md bg-light-error text-light-on-error text-[12px] font-bold disabled:opacity-50"
                >
                  Confirm Suspend
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Linked Sessions (Upcoming & Past) + Payment Info */}
        <div className="flex flex-col gap-3 pt-3 border-t border-light-outline-variant/30">
          <h3 className="font-headline text-[17px] text-light-on-surface">
            Sessions & Payment Info
          </h3>
          {bookingsQuery.isLoading ? (
            <p className="font-body text-[12px] text-light-outline">Loading sessions…</p>
          ) : (() => {
            const upcomingSessions = linkedSessions.filter((b) => {
              const isPastTime = b.starts_at ? new Date(b.starts_at).getTime() < mountNow : false;
              return !isPastTime && b.status !== 'completed' && b.status !== 'cancelled';
            });
            const pastSessions = linkedSessions.filter(
              (b) => !upcomingSessions.includes(b)
            );

            const renderSessionCard = (b) => {
              const bMeta = getStatusMeta(BOOKING_STATUS, b.status);
              const pMeta = getStatusMeta(PAYMENT_STATUS, b.payment_status, '—');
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
                    <div className="flex items-center gap-1.5">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${bMeta.badge}`}>
                        {bMeta.label}
                      </span>
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${pMeta.badge}`}>
                        Pay: {pMeta.label}
                      </span>
                    </div>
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
