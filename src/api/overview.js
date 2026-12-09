import { callRpc } from './rpc';

export function getCounts() {
  return callRpc('admin_counts');
}

export function getOverview() {
  return callRpc('admin_overview', { p_tz: 'Asia/Kolkata' });
}
