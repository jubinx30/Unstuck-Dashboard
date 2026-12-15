import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  PAGE_SIZE,
  useAddSlot,
  useAdminCounts,
  useCliniciansList,
  useClinicianSlots,
  useInviteClinician,
  usePlatformSettings,
  useRemoveSlot,
  useSetTherapistStatus,
  useUpdateTherapist,
} from '../hooks/useAdminQueries';
import { getFriendlyError } from '../lib/errors';
import { formatINR, formatSlotIST, istInputToIso, paiseToRupeesNumber, rupeesToPaise } from '../lib/format';
import { CLINICIAN_STATUS, getStatusMeta } from '../lib/labels';
import ApplicationsView from './ApplicationsView';
import { Avatar, EmptyState, ErrorState, PaginationBar, StatusBadge, TableSkeleton } from './SharedUI';

const CHIPS = [
  { key: 'all', label: 'All (Verified & Paused)', status: null },
  { key: 'verified', label: 'Verified', status: 'verified' },
  { key: 'suspended', label: 'Paused', status: 'suspended' },
];

export default function CliniciansView({ search, onNotify, initialSubTab = 'directory' }) {
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const resolvedInitialTab =
    tabParam === 'applications' || tabParam === 'directory' ? tabParam : initialSubTab;
  const [subTab, setSubTab] = useState(resolvedInitialTab);
  const [chip, setChip] = useState('all');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(null);
  const [showInviteModal, setShowInviteModal] = useState(false);

  const countsQuery = useAdminCounts();
  const settingsQuery = usePlatformSettings();
  const minFeeRupees =
    settingsQuery.data?.min_fee_paise != null
      ? Math.round(settingsQuery.data.min_fee_paise / 100)
      : 200;
  const pendingAppsCount = countsQuery.data?.clinicians?.pending ?? 0;

  useEffect(() => {
    if (tabParam === 'applications' || tabParam === 'directory') {
      setSubTab(tabParam);
    }
  }, [tabParam]);

  useEffect(() => {
    setOffset(0);
  }, [search, chip]);

  const activeChip = CHIPS.find((c) => c.key === chip) || CHIPS[0];
  const query = useCliniciansList(
    { status: activeChip.status, search, offset },
    subTab === 'directory'
  );
  const rows = query.data || [];
  const totalCount = rows[0]?.total_count ?? 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Top Sub-tabs: Directory vs Applications */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md bg-light-surface-container-low p-1 border border-light-outline-variant/40">
          <button
            type="button"
            onClick={() => setSubTab('directory')}
            className={`px-3.5 py-1.5 rounded font-body text-[13px] font-bold transition-colors ${
              subTab === 'directory'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Directory
          </button>
          <button
            type="button"
            onClick={() => setSubTab('applications')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded font-body text-[13px] font-bold transition-colors ${
              subTab === 'applications'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span>Applications</span>
            {pendingAppsCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full font-mono text-[11px] tabular-nums ${
                  subTab === 'applications'
                    ? 'bg-light-on-primary/20 text-light-on-primary'
                    : 'bg-light-secondary-container text-light-on-secondary-container'
                }`}
              >
                {pendingAppsCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowInviteModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-[13px] font-bold hover:bg-light-primary-container transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">person_add</span>
          <span>Add clinician</span>
        </button>
      </div>

      {subTab === 'applications' ? (
        <ApplicationsView onNotify={onNotify} />
      ) : (
        <>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {CHIPS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setChip(c.key)}
                className={`px-3.5 py-1.5 rounded-full font-body text-[13px] font-bold transition-colors ${chip === c.key
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant/50 text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* Grid */}
      {query.isLoading ? (
        <TableSkeleton rows={5} />
      ) : query.isError ? (
        <ErrorState message={getFriendlyError(query.error)} onRetry={query.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="psychology"
          title="No clinicians found"
          description="Try clearing the search or switching status filters."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {rows.map((t) => {
              const statusMeta = getStatusMeta(CLINICIAN_STATUS, t.verification_status);
              const focusList = Array.isArray(t.focus_areas) ? t.focus_areas : [];
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelected(t)}
                  className="text-left bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 p-5 shadow-[0_2px_12px_rgba(25,28,28,0.04)] hover:border-light-primary/50 transition-all flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar portraitPath={t.portrait_path} name={t.display_name} size="lg" />
                      <div className="min-w-0">
                        <h3 className="font-headline text-[18px] text-light-on-surface truncate">
                          {t.display_name}
                        </h3>
                        <p className="font-body text-[12px] text-light-on-surface-variant truncate">
                          {t.title || t.credentials_label || 'Clinician'}
                        </p>
                      </div>
                    </div>
                    <StatusBadge meta={statusMeta} className="shrink-0" />
                  </div>

                  {focusList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {focusList.slice(0, 3).map((area) => (
                        <span
                          key={area}
                          className="px-2 py-0.5 rounded bg-light-surface-container-low font-body text-[11px] text-light-on-surface-variant"
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-light-outline-variant/30 font-body text-[12px]">
                    <div>
                      <span className="text-[11px] text-light-outline block">Fee</span>
                      <span className="font-mono font-bold text-light-on-surface">{formatINR(t.fee_paise)}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-light-outline block">Rating</span>
                      <span className="font-mono font-bold text-light-on-surface">
                        {t.rating_avg ? `${Number(t.rating_avg).toFixed(1)} (${t.review_count || 0})` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-light-outline block">Open / Util</span>
                      <span className="font-mono font-bold text-light-on-surface">
                        {t.open_slots_count ?? 0} · {t.utilization_pct ?? 0}%
                      </span>
                    </div>
                  </div>

                  <div className="font-mono text-[11px] text-light-outline truncate">
                    UPI: {t.upi_id || 'Not added yet'}
                  </div>
                </button>
              );
            })}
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
        </>
      )}

      {selected && (
        <ClinicianDetailDrawer
          clinician={selected}
          minFeeRupees={minFeeRupees}
          onClose={() => setSelected(null)}
          onNotify={onNotify}
        />
      )}

      {showInviteModal && (
        <InviteClinicianModal
          minFeeRupees={minFeeRupees}
          onClose={() => setShowInviteModal(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function ClinicianDetailDrawer({ clinician, minFeeRupees = 200, onClose, onNotify }) {
  const [feeRupees, setFeeRupees] = useState(String(paiseToRupeesNumber(clinician.fee_paise)));
  const [licenseNumber, setLicenseNumber] = useState(clinician.license_number || '');
  const [confirmPause, setConfirmPause] = useState(false);
  const [slotStartLocal, setSlotStartLocal] = useState('');
  const [slotTab, setSlotTab] = useState('upcoming');
  const [mountNow] = useState(() => Date.now());

  const slotsQuery = useClinicianSlots(clinician.id, true);
  const updateTherapist = useUpdateTherapist();
  const setStatus = useSetTherapistStatus();
  const addSlot = useAddSlot();
  const removeSlot = useRemoveSlot();

  const isPaused = clinician.verification_status === 'suspended';

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    if (!Number.isFinite(Number(feeRupees)) || Number(feeRupees) < minFeeRupees) {
      onNotify?.(`Minimum session fee is ₹${minFeeRupees}.`, 'error');
      return;
    }
    try {
      await updateTherapist.mutateAsync({
        therapistId: clinician.id,
        feePaise: rupeesToPaise(feeRupees),
        licenseNumber: licenseNumber.trim() || null,
      });
      onNotify?.('Clinician details updated');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleToggleStatus = async () => {
    const nextStatus = isPaused ? 'verified' : 'suspended';
    try {
      const upcoming = await setStatus.mutateAsync({
        therapistId: clinician.id,
        status: nextStatus,
      });
      if (nextStatus === 'suspended' && Number(upcoming) > 0) {
        onNotify?.(
          `Listing paused. ${upcoming} upcoming sessions still exist — reschedule or cancel them in Sessions.`,
          'warning'
        );
      } else {
        onNotify?.(nextStatus === 'verified' ? 'Clinician verified & published' : 'Listing paused');
      }
      setConfirmPause(false);
      onClose();
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleAddSlot = async (e) => {
    e.preventDefault();
    const startsIso = istInputToIso(slotStartLocal);
    if (!startsIso) {
      onNotify?.('Pick a valid date and time in IST.', 'error');
      return;
    }
    const endsIso = new Date(new Date(startsIso).getTime() + 60 * 60 * 1000).toISOString();
    try {
      await addSlot.mutateAsync({
        therapistId: clinician.id,
        startsAt: startsIso,
        endsAt: endsIso,
      });
      setSlotStartLocal('');
      onNotify?.('Slot added (60 min)');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  const handleRemoveSlot = async (slotId) => {
    try {
      await removeSlot.mutateAsync(slotId);
      onNotify?.('Slot removed');
    } catch (err) {
      onNotify?.(getFriendlyError(err), 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-light-on-surface/40">
      <div className="w-full max-w-full sm:max-w-[582px] bg-light-surface-container-lowest h-full overflow-y-auto shadow-2xl p-4 sm:p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3 border-b border-light-outline-variant/30 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar portraitPath={clinician.portrait_path} name={clinician.display_name} size="lg" />
            <div className="min-w-0">
              <h2 className="font-headline text-[20px] text-light-on-surface truncate">
                {clinician.display_name}
              </h2>
              <p className="font-body text-[12px] text-light-on-surface-variant truncate">
                {clinician.title || clinician.credentials_label}
              </p>
            </div>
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

        {/* Slots Management */}
        <div className="flex flex-col gap-3">
          <h3 className="font-headline text-[17px] text-light-on-surface">Slots</h3>

          <form onSubmit={handleAddSlot} className="flex gap-2">
            <input
              type="datetime-local"
              required
              value={slotStartLocal}
              onChange={(e) => setSlotStartLocal(e.target.value)}
              className="flex-1 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[12px]"
              aria-label="New slot start time in IST"
            />
            <button
              type="submit"
              disabled={addSlot.isPending || !slotStartLocal}
              className="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold disabled:opacity-50 shrink-0"
            >
              {addSlot.isPending ? 'Adding…' : '+ 60m Slot'}
            </button>
          </form>

          {slotsQuery.isLoading ? (
            <p className="font-body text-[12px] text-light-outline">Loading slots…</p>
          ) : (() => {
            const allSlots = slotsQuery.data || [];
            const upcomingSlots = allSlots.filter(
              (s) => new Date(s.starts_at).getTime() >= mountNow
            );
            const pastSlots = allSlots
              .filter((s) => new Date(s.starts_at).getTime() < mountNow)
              .sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime());

            return (
              <div className="flex flex-col gap-3">
                {/* Slot Category Pills */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSlotTab('upcoming')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-body text-[12px] font-bold transition-colors ${
                      slotTab === 'upcoming'
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                    }`}
                  >
                    <span>Upcoming</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] tabular-nums ${
                        slotTab === 'upcoming'
                          ? 'bg-light-on-primary/20 text-light-on-primary'
                          : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      {upcomingSlots.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlotTab('past')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-body text-[12px] font-bold transition-colors ${
                      slotTab === 'past'
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                    }`}
                  >
                    <span>Past</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] tabular-nums ${
                        slotTab === 'past'
                          ? 'bg-light-on-primary/20 text-light-on-primary'
                          : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      {pastSlots.length}
                    </span>
                  </button>
                </div>

                {slotTab === 'upcoming' ? (
                  upcomingSlots.length === 0 ? (
                    <p className="font-body text-[12px] text-light-outline">No upcoming slots.</p>
                  ) : (
                    <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto">
                      {upcomingSlots.map((slot) => (
                        <div
                          key={slot.id}
                          className="flex items-center justify-between px-3 py-2 rounded-md bg-light-surface-container-low text-[12px]"
                        >
                          <div>
                            <span className="font-body font-bold text-light-on-surface">
                              {formatSlotIST(slot.starts_at)}
                            </span>
                            <span className="ml-2 font-mono text-[11px] text-light-outline">({slot.status})</span>
                          </div>
                          {slot.status === 'open' && (
                            <button
                              type="button"
                              disabled={removeSlot.isPending}
                              onClick={() => handleRemoveSlot(slot.id)}
                              className="text-light-error hover:underline font-bold text-[11px] disabled:opacity-50"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )
                ) : pastSlots.length === 0 ? (
                  <p className="font-body text-[12px] text-light-outline">No past slots.</p>
                ) : (
                  <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto">
                    {pastSlots.map((slot) => (
                      <div
                        key={slot.id}
                        className="flex items-center justify-between px-3 py-2 rounded-md bg-light-surface-container-low/60 text-[12px]"
                      >
                        <span className="font-body text-light-on-surface-variant">
                          {formatSlotIST(slot.starts_at)}
                        </span>
                        <span className="font-mono text-[11px] text-light-outline">
                          {slot.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Fee & Licence form */}
        <form onSubmit={handleSaveDetails} className="flex flex-col gap-3 p-4 rounded-md bg-light-surface-container-low">
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-fee" className="font-body text-[12px] font-bold text-light-on-surface">
              Session Fee (₹) — Min ₹{minFeeRupees}
            </label>
            <input
              id="edit-fee"
              type="number"
              min={minFeeRupees}
              step="1"
              value={feeRupees}
              onChange={(e) => setFeeRupees(e.target.value)}
              className="w-full px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-license" className="font-body text-[12px] font-bold text-light-on-surface">
              Licence Number
            </label>
            <input
              id="edit-license"
              type="text"
              value={licenseNumber}
              onChange={(e) => setLicenseNumber(e.target.value)}
              placeholder="e.g. RCI-A12345"
              className="w-full px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[13px]"
            />
          </div>
          <button
            type="submit"
            disabled={updateTherapist.isPending}
            className="self-end px-3.5 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-[12px] font-bold disabled:opacity-50"
          >
            {updateTherapist.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </form>

        {/* Listing status */}
        <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant/30">
          {isPaused ? (
            <button
              type="button"
              disabled={setStatus.isPending}
              onClick={handleToggleStatus}
              className="w-full py-2 px-4 rounded-md bg-success text-white font-body text-[13px] font-bold disabled:opacity-50"
            >
              {setStatus.isPending ? 'Updating…' : 'Verify & Publish'}
            </button>
          ) : confirmPause ? (
            <div className="p-3 rounded-md bg-light-error-container/30 border border-light-error/30 flex flex-col gap-2">
              <p className="font-body text-[12px] text-light-on-surface">
                Pause this clinician&apos;s listing? New users won&apos;t be able to book them.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmPause(false)}
                  className="px-3 py-1 rounded-md border border-light-outline-variant text-[12px] font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={setStatus.isPending}
                  onClick={handleToggleStatus}
                  className="px-3 py-1 rounded-md bg-light-error text-light-on-error text-[12px] font-bold disabled:opacity-50"
                >
                  {setStatus.isPending ? 'Pausing…' : 'Confirm Pause'}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmPause(true)}
              className="w-full py-2 px-4 rounded-md bg-light-secondary-container text-light-on-secondary-container font-body text-[13px] font-bold"
            >
              Pause Listing
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function InviteClinicianModal({ minFeeRupees = 200, onClose, onNotify }) {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [credentialsLabel, setCredentialsLabel] = useState('');
  const [title, setTitle] = useState('');
  const [feeRupees, setFeeRupees] = useState('1500');
  const [specialty, setSpecialty] = useState('');
  const [yearsExperience, setYearsExperience] = useState('');
  const [formError, setFormError] = useState('');

  const invite = useInviteClinician();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!Number.isFinite(Number(feeRupees)) || Number(feeRupees) < minFeeRupees) {
      setFormError(`Minimum session fee is ₹${minFeeRupees}.`);
      return;
    }
    try {
      await invite.mutateAsync({
        email: email.trim(),
        full_name: fullName.trim(),
        license_number: licenseNumber.trim(),
        fee_paise: rupeesToPaise(feeRupees),
        credentials_label: credentialsLabel.trim() || undefined,
        title: title.trim() || undefined,
        specialty: specialty.trim() || undefined,
        years_experience: yearsExperience ? Number(yearsExperience) : undefined,
      });
      onNotify?.('Clinician invited and published');
      onClose();
    } catch (err) {
      setFormError(getFriendlyError(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
      <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-[22px] text-light-on-surface">Add Clinician</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-md flex items-center justify-center text-light-outline hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <p className="font-body text-[13px] text-light-on-surface-variant bg-light-surface-container-low p-3 rounded-md">
          They will receive an e-mail invitation to set their password. Their listing goes live immediately.
        </p>

        {formError && (
          <div className="px-3 py-2 rounded-md bg-light-error-container text-light-on-error-container font-body text-[13px]">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2 flex flex-col gap-1">
            <label className="font-body text-[12px] font-bold">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Dr. Ananya Rao"
              className="px-3 py-2 rounded-md border border-light-outline-variant font-body text-[13px]"
            />
          </div>
          <div className="sm:col-span-2 flex flex-col gap-1">
            <label className="font-body text-[12px] font-bold">Email *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ananya@example.com"
              className="px-3 py-2 rounded-md border border-light-outline-variant font-body text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-body text-[12px] font-bold">Licence Number *</label>
            <input
              type="text"
              required
              value={licenseNumber}
              onChange={(e) => setLicenseNumber(e.target.value)}
              placeholder="RCI-A12345"
              className="px-3 py-2 rounded-md border border-light-outline-variant font-mono text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-body text-[12px] font-bold">Session Fee (₹) *</label>
            <input
              type="number"
              required
              min={minFeeRupees}
              value={feeRupees}
              onChange={(e) => setFeeRupees(e.target.value)}
              className="px-3 py-2 rounded-md border border-light-outline-variant font-mono text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-body text-[12px] font-bold">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Clinical Psychologist"
              className="px-3 py-2 rounded-md border border-light-outline-variant font-body text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-body text-[12px] font-bold">Credentials</label>
            <input
              type="text"
              value={credentialsLabel}
              onChange={(e) => setCredentialsLabel(e.target.value)}
              placeholder="M.Phil Clinical Psychology"
              className="px-3 py-2 rounded-md border border-light-outline-variant font-body text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-body text-[12px] font-bold">Primary Specialty</label>
            <input
              type="text"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="Anxiety & Stress"
              className="px-3 py-2 rounded-md border border-light-outline-variant font-body text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-body text-[12px] font-bold">Years Experience</label>
            <input
              type="number"
              min="0"
              value={yearsExperience}
              onChange={(e) => setYearsExperience(e.target.value)}
              placeholder="6"
              className="px-3 py-2 rounded-md border border-light-outline-variant font-mono text-[13px]"
            />
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md border border-light-outline-variant font-body text-[13px] font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={invite.isPending}
              className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-[13px] font-bold disabled:opacity-50"
            >
              {invite.isPending ? 'Sending invite…' : 'Invite & Publish'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
