import { supabase } from '../lib/supabase';
import { callRpc } from './rpc';

export function getFinanceSummary() {
  return callRpc('admin_finance_summary');
}

export function listPayoutOverview({ status = null, search = null, limit = 25, offset = 0 } = {}) {
  return callRpc('admin_payout_overview', {
    p_status: status || null,
    p_search: search?.trim() ? search.trim() : null,
    p_limit: limit,
    p_offset: offset,
  });
}

export function settlePayout({ therapistId, reference }) {
  return callRpc('admin_settle_payout', {
    p_therapist_id: therapistId,
    p_reference: reference.trim(),
  });
}

export function settleAllPayouts({ reference }) {
  return callRpc('admin_settle_all_payouts', {
    p_reference: reference.trim(),
  });
}

export async function runAutoSettlePayouts() {
  const { data, error } = await supabase.functions.invoke('auto-settle-payouts');
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

export function listPayouts({ therapistId = null, limit = 25, offset = 0 } = {}) {
  return callRpc('admin_list_payouts', {
    p_therapist_id: therapistId || null,
    p_limit: limit,
    p_offset: offset,
  });
}

export async function fetchAllPayoutsForCsv(therapistId = null) {
  const all = [];
  const pageSize = 200;
  let offset = 0;
  let totalCount = Infinity;

  while (offset < totalCount) {
    const rows = await listPayouts({ therapistId, limit: pageSize, offset });
    if (!rows || rows.length === 0) break;
    all.push(...rows);
    totalCount = Number(rows[0]?.total_count ?? all.length);
    offset += rows.length;
    if (rows.length < pageSize) break;
  }

  return all;
}
