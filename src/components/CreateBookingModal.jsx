import { useState } from 'react';
import {
  useCliniciansList,
  useClinicianSlots,
  useClientsList,
  useCreateBooking,
} from '../hooks/useAdminQueries';
import { useDebounce } from '../hooks/useDebounce';
import { getFriendlyError } from '../lib/errors';
import { formatINR, formatSlotIST } from '../lib/format';
import { FORMAT_LABELS } from '../lib/labels';

export default function CreateBookingModal({ open, onClose, onSuccess }) {
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState(null);

  const [clinicianSearch, setClinicianSearch] = useState('');
  const [selectedClinician, setSelectedClinician] = useState(null);

  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [format, setFormat] = useState('video');
  const [markPaid, setMarkPaid] = useState(true);
  const [paymentReference, setPaymentReference] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [formError, setFormError] = useState('');

  const debouncedClientSearch = useDebounce(clientSearch, 300);
  const debouncedClinicianSearch = useDebounce(clinicianSearch, 300);

  const clientsQuery = useClientsList({ search: debouncedClientSearch, limit: 10 }, open);
  const cliniciansQuery = useCliniciansList(
    { status: 'verified', search: debouncedClinicianSearch, limit: 10 },
    open
  );
  const slotsQuery = useClinicianSlots(selectedClinician?.id, false);
  const createBooking = useCreateBooking();

  if (!open) return null;

  const openSlots = (slotsQuery.data || []).filter((s) => s.status === 'open');
  const allowedFormats =
    selectedClinician?.formats && selectedClinician.formats.length > 0
      ? selectedClinician.formats
      : ['video', 'audio'];

  const handleSelectClinician = (clinician) => {
    setSelectedClinician(clinician);
    setSelectedSlotId('');
    const nextFormats = clinician.formats?.length ? clinician.formats : ['video', 'audio'];
    if (!nextFormats.includes(format)) {
      setFormat(nextFormats[0]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!selectedClient) {
      setFormError('Select a client.');
      return;
    }
    if (!selectedClinician) {
      setFormError('Select a verified clinician.');
      return;
    }
    if (!selectedSlotId) {
      setFormError('Select an open time slot.');
      return;
    }
    if (markPaid && !paymentReference.trim()) {
      setFormError('Enter the payment reference (UTR) or turn off "Payment received".');
      return;
    }

    try {
      await createBooking.mutateAsync({
        clientId: selectedClient.id,
        slotId: selectedSlotId,
        format,
        markPaid,
        paymentReference: markPaid ? paymentReference.trim() : null,
        adminNote: adminNote.trim() || null,
      });
      onSuccess?.('Booking created');
      onClose();
    } catch (err) {
      setFormError(getFriendlyError(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45">
      <div className="bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/50 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-headline text-[22px] text-light-on-surface">Create New Booking</h2>
            <p className="font-body text-[12px] text-light-on-surface-variant">
              Book an open slot for an existing client.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-md flex items-center justify-center text-light-outline hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {formError && (
          <div className="px-3 py-2 rounded-md bg-light-error-container text-light-on-error-container font-body text-[13px]">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* 1. Client picker */}
          <div className="flex flex-col gap-1.5">
            <label className="font-body text-[13px] font-bold text-light-on-surface">1. Client</label>
            {selectedClient ? (
              <div className="flex items-center justify-between px-3 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant/40">
                <div className="min-w-0">
                  <p className="font-body text-[13px] font-bold text-light-on-surface truncate">
                    {selectedClient.full_name}
                  </p>
                  <p className="font-mono text-[11px] text-light-outline truncate">{selectedClient.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedClient(null)}
                  className="text-[12px] font-bold text-light-primary hover:underline shrink-0 ml-2"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <input
                  type="search"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Search client by name or email..."
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px]"
                />
                <div className="max-h-32 overflow-y-auto border border-light-outline-variant/40 rounded-md divide-y divide-light-outline-variant/25">
                  {clientsQuery.isLoading ? (
                    <p className="p-2.5 font-body text-[12px] text-light-outline">Searching clients…</p>
                  ) : (clientsQuery.data || []).length === 0 ? (
                    <p className="p-2.5 font-body text-[12px] text-light-outline">No matching clients.</p>
                  ) : (
                    (clientsQuery.data || []).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedClient(c)}
                        className="w-full text-left px-3 py-2 hover:bg-light-surface-container-low flex items-center justify-between"
                      >
                        <span className="font-body text-[13px] font-medium text-light-on-surface truncate">
                          {c.full_name}
                        </span>
                        <span className="font-mono text-[11px] text-light-outline truncate ml-2">{c.email}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 2. Clinician picker */}
          <div className="flex flex-col gap-1.5">
            <label className="font-body text-[13px] font-bold text-light-on-surface">
              2. Verified Clinician
            </label>
            {selectedClinician ? (
              <div className="flex items-center justify-between px-3 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant/40">
                <div className="min-w-0">
                  <p className="font-body text-[13px] font-bold text-light-on-surface truncate">
                    {selectedClinician.display_name}
                  </p>
                  <p className="font-mono text-[11px] text-light-outline">
                    {formatINR(selectedClinician.fee_paise)} · {selectedClinician.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClinician(null);
                    setSelectedSlotId('');
                  }}
                  className="text-[12px] font-bold text-light-primary hover:underline shrink-0 ml-2"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <input
                  type="search"
                  value={clinicianSearch}
                  onChange={(e) => setClinicianSearch(e.target.value)}
                  placeholder="Search verified clinician..."
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px]"
                />
                <div className="max-h-32 overflow-y-auto border border-light-outline-variant/40 rounded-md divide-y divide-light-outline-variant/25">
                  {cliniciansQuery.isLoading ? (
                    <p className="p-2.5 font-body text-[12px] text-light-outline">Loading clinicians…</p>
                  ) : (cliniciansQuery.data || []).length === 0 ? (
                    <p className="p-2.5 font-body text-[12px] text-light-outline">No verified clinicians found.</p>
                  ) : (
                    (cliniciansQuery.data || []).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectClinician(t)}
                        className="w-full text-left px-3 py-2 hover:bg-light-surface-container-low flex items-center justify-between"
                      >
                        <span className="font-body text-[13px] font-medium text-light-on-surface truncate">
                          {t.display_name}
                        </span>
                        <span className="font-mono text-[11px] text-light-primary shrink-0 ml-2">
                          {formatINR(t.fee_paise)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 3. Open slot */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="booking-slot" className="font-body text-[13px] font-bold text-light-on-surface">
              3. Open Slot (IST)
            </label>
            <select
              id="booking-slot"
              disabled={!selectedClinician || slotsQuery.isLoading}
              value={selectedSlotId}
              onChange={(e) => setSelectedSlotId(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px] disabled:opacity-50"
            >
              <option value="">
                {!selectedClinician
                  ? 'Select a clinician first'
                  : slotsQuery.isLoading
                    ? 'Loading open slots...'
                    : openSlots.length === 0
                      ? 'No open slots available'
                      : 'Select an open slot'}
              </option>
              {openSlots.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {formatSlotIST(slot.starts_at)}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Format */}
          <div className="flex flex-col gap-1.5">
            <span className="font-body text-[13px] font-bold text-light-on-surface">4. Format</span>
            <div className="flex gap-2">
              {allowedFormats.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  className={`px-4 py-1.5 rounded-full font-body text-[13px] font-bold border transition-colors ${
                    format === fmt
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  {FORMAT_LABELS[fmt] || fmt}
                </button>
              ))}
            </div>
          </div>

          {/* 5. Payment received */}
          <div className="p-3.5 rounded-md bg-light-surface-container-low flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-body text-[13px] font-bold text-light-on-surface">Payment received</p>
                <p className="font-body text-[11px] text-light-on-surface-variant">
                  {markPaid
                    ? 'Confirmed immediately with payment reference.'
                    : 'Off creates an unpaid 10-minute hold.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMarkPaid((prev) => !prev)}
                aria-pressed={markPaid}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                  markPaid ? 'bg-light-primary' : 'bg-light-outline-variant'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    markPaid ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {markPaid && (
              <div className="flex flex-col gap-1">
                <label htmlFor="payment-ref" className="font-body text-[12px] font-bold text-light-on-surface">
                  Payment reference (UTR) *
                </label>
                <input
                  id="payment-ref"
                  type="text"
                  required
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g. UTR4120987654"
                  className="w-full px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[13px]"
                />
              </div>
            )}
          </div>

          {/* 6. Internal admin note */}
          <div className="flex flex-col gap-1">
            <label htmlFor="booking-admin-note" className="font-body text-[13px] font-bold text-light-on-surface">
              Internal admin note (not clinical)
            </label>
            <textarea
              id="booking-admin-note"
              rows={2}
              maxLength={300}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Optional scheduling/operations note (max 300 chars)..."
              className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md border border-light-outline-variant font-body text-[13px] font-bold text-light-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createBooking.isPending}
              className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-[13px] font-bold hover:bg-light-primary-container disabled:opacity-60"
            >
              {createBooking.isPending ? 'Creating…' : 'Create Booking'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
