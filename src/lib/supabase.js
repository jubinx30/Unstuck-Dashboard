import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://vnodhigbmlpduspggqcr.supabase.co';
export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_CkWDcWw4EpjWNLk7YZmeNg_igAGgwu4';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export function getAvatarUrl(portraitPath) {
  if (!portraitPath) return null;
  if (/^https?:\/\//i.test(portraitPath)) return portraitPath;
  const { data } = supabase.storage.from('avatars').getPublicUrl(portraitPath);
  return data?.publicUrl || null;
}

export function getInitials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}
