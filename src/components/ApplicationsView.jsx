import { useState } from 'react';
import {
  PAGE_SIZE,
  useAdminCounts,
  useApplicationsList,
  useSetTherapistStatus,
  useUpdateTherapist,
} from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatDateIST, formatINR } from '../lib/format';
import { EmptyState, ErrorState, PaginationBar, TableSkeleton } from './SharedUI';

const APP_CHIPS = [
  { key: 'pending', label: 'Pending', status: 'pending' },
  { key: 'approved', label: 'Approved', status: 'approved' },
  { key: 'declined', label: 'Declined', status: 'declined' },
  { key: 'all', label: 'All', status: null },
];

export default function ApplicationsView({ onNotify }) {
  const [chip, setChip] = useState('pending');
  const [offset, setOffset] = useState(0);
  const [declineTarget, setDeclineTarget] = useState(null);
  const [declineReason, setDeclineReason] = useState('');
  const [licenseTarget, setLicenseTarget] = useState(null);
  const [licenseInput, setLicenseInput] = useState('');

  const activeChip = APP_CHIPS.find((c) => c.key === chip) || APP_CHIPS[0];
  const countsQuery = useAdminCounts();
  const appsQuery = useApplicationsList({ status: activeChip.status, offset });
  const setStatus = useSetTherapistStatus();
  const updateTherapist = useUpdateTherapist();

  const rows = appsQuery.data || [];
  const totalCount = rows[0]?.total_count ?? 0;
  const pendingCount = countsQuery.data?.clinicians?.pending ?? 0;

  const handleApprove = async (app) => {
    try {
      await setStatus.mutateAsync({ therapistId: app.id, status: 'verified' });
      onNotify?.(`${app.display_name} approved and published`);
    } catch (err) {
      if (err?.message?.includes('license_required')) {
        setLicenseTarget(app);
        setLicenseInput(app.license_number || '');
        onNotify?.('Add the licence number first', 'warning');
      } else {
        onNotify?.(getFriendlyError(err), 'error');
      }
    }
  };

  const handleSaveLicenseAndApprove = async (e) => {
    e.preventDefault();
    if (!licenseTarget || !licenseInput.trim()) return;
    try {
      await updateTherapist.mutateAsync({
        therapistId: licenseTarget.id,
        licenseNumber: licenseInput.trim(),
      });
      await setStatus.mutateAsync({ therapistId: licenseTarget.id, status: 'verified' });
      onNotify?.(`${licenseTarget.display_name} approved and published`);
      setLicenseTarget(null);
      setLicenseInput('');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleConfirmDecline = async (e) => {
    e.preventDefault();
    if (!declineTarget || !declineReason.trim()) return;
    try {
      await setStatus.mutateAsync({
        therapistId: declineTarget.id,
        status: 'rejected',
        note: declineReason.trim(),
      });
      onNotify?.(`${declineTarget.display_name} declined`);
      setDeclineTarget(null);
      setDeclineReason('');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Status Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {APP_CHIPS.map((c) => {
          const isActive = chip === c.key;
          const badge =
            c.key === 'pending'
              ? pendingCount
              : isActive
                ? totalCount
                : null;

          return (
            <button
              key={c.key}
              type="button"
              onClick={() => {
                setChip(c.key);
                setOffset(0);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-body text-[13px] font-bold transition-colors ${
                isActive
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant/50 text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span>{c.label}</span>
              {badge !== null && (
                <span
                  className={`px-1.5 py-0.5 rounded-full font-mono text-[11px] tabular-nums ${
                    isActive
                      ? 'bg-light-on-primary/20 text-light-on-primary'
                      : 'bg-light-surface-container text-light-on-surface'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* List */}
      {appsQuery.isLoading ? (
        <TableSkeleton rows={4} />
      ) : appsQuery.isError ? (
        <ErrorState message={getFriendlyError(appsQuery.error)} onRetry={appsQuery.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="verified_user"
          title="No applications in this queue"
          description="New therapist onboarding applications will appear here."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {rows.map((app) => {
            const focus = Array.isArray(app.focus_areas) ? app.focus_areas : [];
            const langs = Array.isArray(app.languages) ? app.languages : [];
            const isPending = app.verification_status === 'pending';

            return (
              <div
                key={app.id}
                className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-5 shadow-[0_2px_12px_rgba(25,28,28,0.04)] flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="font-headline text-[20px] text-light-on-surface">{app.display_name}</h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-mono text-[11px] font-semibold">
                        {app.application_status || app.verification_status}
                      </span>
                    </div>
                    <p className="font-body text-[13px] text-light-on-surface-variant mt-0.5">
                      {app.credentials_label || 'Credentials not specified'} ·{' '}
                      <span className="font-mono">{app.email}</span>
                    </p>
                  </div>

                  <div className="text-right font-body text-[12px] text-light-on-surface-variant">
                    <div className="font-mono font-bold text-[15px] text-light-on-surface">
                      {formatINR(app.fee_paise)} / session
                    </div>
                    <div>Applied {formatDateIST(app.created_at)}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-md bg-light-surface-container-low font-body text-[13px]">
                  <div>
                    <span className="text-[11px] text-light-outline block">Licence Number</span>
                    <span className="font-mono font-bold text-light-on-surface">
                      {app.license_number || 'Missing'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-light-outline block">Experience</span>
                    <span className="font-bold text-light-on-surface">
                      {app.years_experience ? `${app.years_experience} years` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-light-outline block">Languages</span>
                    <span className="font-bold text-light-on-surface">
                      {langs.length > 0 ? langs.join(', ') : '—'}
                    </span>
                  </div>
                </div>

                {focus.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {focus.map((item) => (
                      <span
                        key={item}
                        className="px-2.5 py-0.5 rounded bg-light-surface-container-low font-body text-[12px] text-light-on-surface-variant"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                )}

                {app.bio_short && (
                  <p className="font-body text-[13px] text-light-on-surface-variant leading-relaxed">
                    {app.bio_short}
                  </p>
                )}

                {app.review_note && (
                  <p className="font-body text-[12px] text-light-on-surface-variant bg-light-surface-container p-2.5 rounded">
                    <strong>Review note:</strong> {app.review_note}
                  </p>
                )}

                {isPending && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-light-outline-variant/30">
                    <span className="font-body text-[12px] text-light-outline">
                      Approving marks this clinician as verified and makes them bookable.
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={setStatus.isPending}
                        onClick={() => setDeclineTarget(app)}
                        className="px-4 py-2 rounded-md border border-light-error/40 text-light-error font-body text-[13px] font-bold hover:bg-light-error-container/30 disabled:opacity-50"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={setStatus.isPending}
                        onClick={() => handleApprove(app)}
                        className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-[13px] font-bold hover:bg-light-primary-container disabled:opacity-50"
                      >
                        {setStatus.isPending ? 'Approving…' : 'Approve & Onboard'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <PaginationBar
            offset={offset}
            limit={PAGE_SIZE}
            count={rows.length}
            totalCount={totalCount}
            onPageChange={setOffset}
          />
        </div>
      )}

      {/* License Required Modal */}
      {licenseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
          <form
            onSubmit={handleSaveLicenseAndApprove}
            className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-md p-6 shadow-xl flex flex-col gap-4"
          >
            <h3 className="font-headline text-[20px] text-light-on-surface">Add Licence Number</h3>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Strict licence verification is enabled. Enter the licence number for{' '}
              <strong>{licenseTarget.display_name}</strong> to approve.
            </p>
            <input
              type="text"
              required
              value={licenseInput}
              onChange={(e) => setLicenseInput(e.target.value)}
              placeholder="e.g. RCI-A12345"
              className="px-3 py-2 rounded-md border border-light-outline-variant font-mono text-[13px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLicenseTarget(null)}
                className="px-4 py-2 rounded-md border border-light-outline-variant text-[13px] font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateTherapist.isPending || setStatus.isPending}
                className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary text-[13px] font-bold disabled:opacity-50"
              >
                Save & Approve
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Decline Modal */}
      {declineTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
          <form
            onSubmit={handleConfirmDecline}
            className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-md p-6 shadow-xl flex flex-col gap-4"
          >
            <h3 className="font-headline text-[20px] text-light-on-surface">Decline Application</h3>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Provide a short reason for declining <strong>{declineTarget.display_name}</strong>.
            </p>
            <textarea
              required
              rows={3}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="Reason for declining..."
              className="px-3 py-2 rounded-md border border-light-outline-variant font-body text-[13px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeclineTarget(null)}
                className="px-4 py-2 rounded-md border border-light-outline-variant text-[13px] font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!declineReason.trim() || setStatus.isPending}
                className="px-4 py-2 rounded-md bg-light-error text-light-on-error text-[13px] font-bold disabled:opacity-50"
              >
                {setStatus.isPending ? 'Declining…' : 'Confirm Decline'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
