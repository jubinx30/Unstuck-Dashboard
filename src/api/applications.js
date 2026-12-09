import { callRpc } from './rpc';

export function listApplications({ status = 'pending', limit = 25, offset = 0 } = {}) {
  return callRpc('admin_list_applications', {
    p_status: status || null,
    p_limit: limit,
    p_offset: offset,
  });
}
