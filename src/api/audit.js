import { callRpc } from './rpc';

export function listAuditLog({ category = null, limit = 50, before = null } = {}) {
  return callRpc('admin_list_audit_log', {
    p_category: category || null,
    p_limit: limit,
    p_before: before || null,
  });
}
