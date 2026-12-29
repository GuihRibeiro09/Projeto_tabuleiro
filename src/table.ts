import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

export type Scene = { id: string; name: string; image_id: string | null; cols: number; active: boolean; fog: boolean; revealed: string[] };
export type Token = { id: string; scene_id: string; image_id: string | null; label: string; color: string; x: number; y: number; size: number; hidden: boolean; owner_id: string | null };
export type Picture = { id: string; title: string; kind: string; path: string; url?: string };

/** Cenas, tokens e imagens que o usuário pode ver; recarrega quando alguém avisa que mudou. */
export function useTable(campaignId: string, active: boolean) {
  const [data, setData] = useState<{ scenes: Scene[]; tokens: Token[]; images: Picture[] }>({ scenes: [], tokens: [], images: [] });
  const [error, setError] = useState('');
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const urls = useRef(new Map<string, { url: string; at: number }>());
  const latest = useRef(0);

  async function load() {
    const ticket = ++latest.current;
    const [s, t, i] = await Promise.all(['scenes', 'tokens', 'images'].map(table =>
      supabase.from(table).select('*').eq('campaign_id', campaignId).order('id')));
    const failed = s.error ?? t.error ?? i.error;
    if (failed) return setError(failed.message);
    const images = i.data as Picture[];
    const stale = images.filter(p => Date.now() - (urls.current.get(p.path)?.at ?? 0) > 3_000_000).map(p => p.path);
    if (stale.length) {
      const { data } = await supabase.storage.from('galeria').createSignedUrls(stale, 3600);
      data?.forEach(d => d.signedUrl && urls.current.set(d.path!, { url: d.signedUrl, at: Date.now() }));
    }
    if (ticket !== latest.current) return; // chegou uma carga mais nova
    setData({ scenes: s.data as Scene[], tokens: t.data as Token[], images: images.map(p => ({ ...p, url: urls.current.get(p.path)?.url })) });
  }
  useEffect(() => {
    channel.current = supabase.channel(`cena-${campaignId}`)
      .on('broadcast', { event: 'mudou' }, () => load())
      .subscribe(status => { if (status === 'SUBSCRIBED') load(); });
    return () => { supabase.removeChannel(channel.current!); };
  }, [campaignId]);
  useEffect(() => { if (active) load(); }, [active, campaignId]);

  /** Executa uma gravação, avisa os outros e recarrega. */
  async function commit(write: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await write;
    setError(error?.message ?? '');
    if (!error) channel.current?.send({ type: 'broadcast', event: 'mudou', payload: {} });
    await load();
    return !error;
  }
  return { ...data, error, commit, refresh: load, reload: () => commit(Promise.resolve({ error: null })) };
}
