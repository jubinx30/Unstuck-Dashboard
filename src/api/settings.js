import { supabase } from '../lib/supabase';
import { callRpc } from './rpc';

export async function getPlatformSettings() {
  const { data, error } = await supabase
    .from('platform_settings')
    .select('commission_bps, crisis_banner_enabled, require_license_number, min_fee_paise')
    .single();
  if (error) throw error;
  return data;
}

export function updateSettings({
  commissionBps,
  crisisBannerEnabled,
  requireLicenseNumber,
}) {
  return callRpc('admin_update_settings', {
    p_commission_bps: commissionBps,
    p_crisis_banner_enabled: crisisBannerEnabled,
    p_require_license_number: requireLicenseNumber,
  });
}

export function setMinFee({ minFeePaise }) {
  return callRpc('admin_set_min_fee', { p_min_fee_paise: minFeePaise });
}
