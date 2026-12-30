import { createClient } from '@supabase/supabase-js';
export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

export type System = 'dnd2024' | 'v5' | 'h5' | 'm20' | 'mtg';
export const SYSTEMS: Record<System, string> = {
  dnd2024: 'D&D (2024)', v5: 'Vampiro: A Máscara', h5: 'Caçador: A Revanche', m20: 'Mago: A Ascensão', mtg: 'Magic: Commander',
};
export type Campaign = { id: string; name: string; system: System; invite_code: string; owner_id: string };
export type Member = { user_id: string; name: string; role: 'gm' | 'player'; can_chat: boolean; can_sheets: boolean; can_move: boolean };
export type Profile = { id: string; name: string; bio: string; avatar_path: string | null };
export const avatarUrl = (path?: string | null) => path ? supabase.storage.from('avatares').getPublicUrl(path).data.publicUrl : '';
