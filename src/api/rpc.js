import { supabase } from '../lib/supabase';

export async function callRpc(name, params = {}) {
  const cleanParams = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) cleanParams[k] = v;
  }
  const { data, error } = await supabase.rpc(name, cleanParams);
  if (error) throw error;
  return data;
}
