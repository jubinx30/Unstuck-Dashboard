import { supabase } from '../lib/supabase';
import { callRpc } from './rpc';

export function listClinicians({ status = null, search = null, limit = 25, offset = 0 } = {}) {
  return callRpc('admin_list_clinicians', {
    p_status: status || null,
    p_search: search?.trim() ? search.trim() : null,
    p_limit: limit,
    p_offset: offset,
  });
}

export function setTherapistStatus({ therapistId, status, note = null }) {
  return callRpc('admin_set_therapist_status', {
    p_therapist_id: therapistId,
    p_status: status,
    p_note: note?.trim() ? note.trim() : null,
  });
}

export function updateTherapist({
  therapistId,
  feePaise,
  licenseNumber,
  credentialsLabel,
  title,
}) {
  return callRpc('admin_update_therapist', {
    p_therapist_id: therapistId,
    p_fee_paise: feePaise,
    p_license_number: licenseNumber,
    p_credentials_label: credentialsLabel,
    p_title: title,
  });
}

export function listSlots({ therapistId, includePast = false, limit = 200 }) {
  return callRpc('admin_list_slots', {
    p_therapist_id: therapistId,
    p_include_past: includePast,
    p_limit: limit,
  });
}

export function addSlot({ therapistId, startsAt, endsAt }) {
  return callRpc('admin_add_slot', {
    p_therapist_id: therapistId,
    p_starts_at: startsAt,
    p_ends_at: endsAt,
  });
}

export function removeSlot(slotId) {
  return callRpc('admin_remove_slot', { p_slot_id: slotId });
}

export async function updateClinicianUpi({ therapistId, upiId }) {
  const { error } = await supabase
    .from('therapists')
    .update({ upi_id: upiId.trim() })
    .eq('id', therapistId);
  if (error) throw error;
  return { ok: true };
}

export async function inviteClinician(payload) {
  const { data, error } = await supabase.functions.invoke('invite-clinician', {
    body: payload,
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}
