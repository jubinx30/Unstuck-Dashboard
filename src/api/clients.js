import { callRpc } from './rpc';

export function listClients({ search = null, status = null, limit = 25, offset = 0 } = {}) {
  return callRpc('admin_list_clients', {
    p_search: search?.trim() ? search.trim() : null,
    p_status: status || null,
    p_limit: limit,
    p_offset: offset,
  });
}

export function setClientStatus({ clientId, status, reason = null }) {
  return callRpc('admin_set_client_status', {
    p_client_id: clientId,
    p_status: status,
    p_reason: reason?.trim() ? reason.trim() : null,
  });
}
