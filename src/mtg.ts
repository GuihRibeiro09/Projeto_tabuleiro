import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import type { Deck } from './Decks';
import { findToken } from './scryfall';

export type Zone = 'library' | 'hand' | 'battlefield' | 'graveyard' | 'exile' | 'command';
export const ZONES: Record<Zone, string> = { battlefield: 'Campo', hand: 'Mão', command: 'Zona de comando', graveyard: 'Cemitério', exile: 'Exílio', library: 'Grimório' };
export type Card = { id: string; campaign_id: string; owner_id: string; zone: Zone; pos: number; name: string; image: string; back: string | null; tokens: string[];
  x: number; y: number; tapped: boolean; flipped: boolean; counters: number; casts: number; commander: boolean; token: boolean };
export type Player = { user_id: string; life: number; poison: number; damage: Record<string, number>; hand_count: number; library_count: number };

export function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function useMtg(campaignId: string, userId: string, log: (text: string) => void) {
  const [cards, setCards] = useState<Card[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [game, setGame] = useState<{ turn: number; turn_user: string | null }>({ turn: 1, turn_user: null });
  const [error, setError] = useState('');
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const latest = useRef(0);

  async function load() {
    const ticket = ++latest.current;
    const [c, p, g] = await Promise.all([
      supabase.from('mtg_cards').select('*').eq('campaign_id', campaignId).order('pos'),
      supabase.from('mtg_players').select('*').eq('campaign_id', campaignId),
      supabase.from('mtg_games').select('*').eq('campaign_id', campaignId).maybeSingle(),
    ]);
    const failed = c.error ?? p.error ?? g.error;
    if (failed) return setError(failed.message);
    if (ticket !== latest.current) return;
    setCards(c.data!); setPlayers(p.data!); if (g.data) setGame(g.data);
  }
  useEffect(() => {
    channel.current = supabase.channel(`mtg-${campaignId}`)
      .on('broadcast', { event: 'mudou' }, () => load())
      .subscribe(status => { if (status === 'SUBSCRIBED') load(); });
    load();
    return () => { supabase.removeChannel(channel.current!); };
  }, [campaignId]);

  async function commit(...writes: (() => PromiseLike<{ error: { message: string } | null }>)[]) {
    let message = '';
    for (const write of writes) { const { error } = await write(); if (error) { message = error.message; break; } }
    setError(message);
    if (!message) channel.current?.send({ type: 'broadcast', event: 'mudou', payload: {} });
    await load();
    return !message;
  }

  const mine = cards.filter(c => c.owner_id === userId);
  const inZone = (z: Zone) => mine.filter(c => c.zone === z);
  const table = () => supabase.from('mtg_cards');
  const update = (id: string, patch: Partial<Card>) => commit(() => table().update(patch).eq('id', id));
  const save = (rows: Card[]) => () => table().upsert(rows);

  async function move(card: Card, zone: Zone, where: 'top' | 'bottom' = 'top') {
    if (card.token && zone !== 'battlefield') return commit(() => table().delete().eq('id', card.id));
    const positions = inZone(zone).map(c => c.pos);
    const patch: Partial<Card> = { zone, tapped: false, flipped: false, counters: 0,
      pos: where === 'top' ? Math.min(0, ...positions) - 1 : Math.max(0, ...positions) + 1 };
    if (zone === 'battlefield') {
      const n = inZone('battlefield').length;
      Object.assign(patch, { x: 2 + (n % 8) * 12, y: 4 + (Math.floor(n / 8) % 3) * 32 });
      if (card.commander && card.zone === 'command') patch.casts = card.casts + 1;
    }
    const secret = (z: Zone) => z === 'hand' || z === 'library';
    log(secret(card.zone) && secret(zone) ? `moveu uma carta: ${ZONES[card.zone]} → ${ZONES[zone]}.`
      : `${card.name}: ${ZONES[card.zone]} → ${ZONES[zone]}.`);
    return update(card.id, patch);
  }
  function draw(n = 1) {
    const top = inZone('library').slice(0, n);
    if (!top.length) return log('tentou comprar com o grimório vazio.');
    const start = Math.max(0, ...inZone('hand').map(c => c.pos));
    log(`comprou ${top.length} carta(s).`);
    return commit(save(top.map((c, i) => ({ ...c, zone: 'hand', pos: start + i + 1 }))));
  }
  function shuffle() {
    log('embaralhou o grimório.');
    return commit(save(shuffled(inZone('library')).map((c, i) => ({ ...c, pos: i }))));
  }
  function mulligan() {
    const deck = shuffled([...inZone('library'), ...inZone('hand')]);
    log('fez mulligan e comprou 7.');
    return commit(save(deck.map((c, i) => ({ ...c, zone: i < 7 ? 'hand' : 'library', pos: i }))));
  }
  const untapAll = () => commit(() => table().update({ tapped: false }).eq('campaign_id', campaignId).eq('owner_id', userId));

  async function start(deck: Deck) {
    if (mine.length && !confirm('Começar uma partida nova? Suas cartas atuais saem da mesa.')) return;
    const copies = deck.cards.flatMap(c => Array.from({ length: c.qty }, () => c));
    const base = (c: (typeof copies)[number], zone: Zone, pos: number) => ({ campaign_id: campaignId, owner_id: userId, zone, pos,
      name: c.name, image: c.image, back: c.back, tokens: c.tokens, commander: !!c.commander });
    const rows = [
      ...copies.filter(c => c.commander).map((c, i) => base(c, 'command', i)),
      ...shuffled(copies.filter(c => !c.commander)).map((c, i) => base(c, i < 7 ? 'hand' : 'library', i)),
    ];
    if (await commit(
      () => supabase.from('mtg_players').upsert({ campaign_id: campaignId, user_id: userId, life: 40, poison: 0, damage: {} }),
      () => table().delete().eq('campaign_id', campaignId).eq('owner_id', userId),
      () => table().insert(rows),
    )) log(`começou com o baralho "${deck.name}".`);
  }
  async function createToken(query: { id: string } | { name: string }) {
    try {
      const t = await findToken(query);
      if (!t) return setError('Ficha não encontrada. Tente o nome em inglês.');
      log(`criou uma ficha: ${t.name}.`);
      await commit(() => table().insert({ campaign_id: campaignId, owner_id: userId, zone: 'battlefield', name: t.name,
        image: t.image, back: t.back, token: true, x: 40, y: 40 }));
    } catch (err) { setError((err as Error).message); }
  }
  const setPlayer = (patch: Partial<Player>) =>
    commit(() => supabase.from('mtg_players').update(patch).eq('campaign_id', campaignId).eq('user_id', userId));
  const setTurn = (next: { turn: number; turn_user: string | null }) =>
    commit(() => supabase.from('mtg_games').upsert({ campaign_id: campaignId, ...next }));

  return { cards, players, game, error, mine, inZone, move, update, draw, shuffle, mulligan, untapAll, start, createToken, setPlayer, setTurn };
}
