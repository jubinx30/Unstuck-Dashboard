import { supabase } from '../lib/supabase';

export async function listCallLogs({
  therapistId = null,
  clientId = null,
  bookingId = null,
  limit = 25,
} = {}) {
  let query = supabase
    .from('call_logs')
    .select(
      'id, booking_id, client_id, therapist_id, format, started_at, ended_at, duration_seconds, status, client:profiles!call_logs_client_id_fkey(full_name, email), therapist:therapists!call_logs_therapist_id_fkey(display_name)'
    )
    .order('started_at', { ascending: false })
    .limit(limit);

  if (therapistId) {
    query = query.eq('therapist_id', therapistId);
  }
  if (clientId) {
    query = query.eq('client_id', clientId);
  }
  if (bookingId) {
    query = query.eq('booking_id', bookingId);
  }

  const { data, error } = await query;

  // Fallback without FK joins in case PostgREST relationship names differ
  if (error) {
    let fallbackQuery = supabase
      .from('call_logs')
      .select('id, booking_id, client_id, therapist_id, format, started_at, ended_at, duration_seconds, status')
      .order('started_at', { ascending: false })
      .limit(limit);

    if (therapistId) fallbackQuery = fallbackQuery.eq('therapist_id', therapistId);
    if (clientId) fallbackQuery = fallbackQuery.eq('client_id', clientId);
    if (bookingId) fallbackQuery = fallbackQuery.eq('booking_id', bookingId);

    const fallback = await fallbackQuery;
    if (fallback.error) throw fallback.error;
    return fallback.data || [];
  }

  return data || [];
}
