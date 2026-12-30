import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from './supabase';
import { importList, type DeckCard } from './scryfall';

export type Deck = { id: string; name: string; cards: (DeckCard & { commander?: boolean })[] };

/** Baralhos são do usuário e servem em qualquer mesa. */
export function Decks({ onPlay }: { onPlay?: (d: Deck) => Promise<void> }) {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    const { data, error } = await supabase.from('mtg_decks').select('*').order('name');
    if (error) setStatus(error.message); else setDecks(data);
  }
  useEffect(() => { load(); }, []);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    setBusy(true); setStatus('Buscando cartas no Scryfall…');
    try {
      const { cards, missing } = await importList(String(f.get('list')));
      if (!cards.length) throw new Error('Nenhuma carta encontrada. Use os nomes em inglês, uma carta por linha.');
      const { error } = await supabase.from('mtg_decks').insert({ name: f.get('name'), cards });
      if (error) throw error;
      const total = cards.reduce((s, c) => s + c.qty, 0);
      setStatus(`${total} cartas salvas. Marque o comandante abaixo.${total !== 100 ? ' (Commander usa 100.)' : ''}`
        + (missing.length ? ` Não encontradas: ${missing.join(', ')}.` : ''));
      if (!missing.length) form.reset();
      load();
    } catch (err) { setStatus((err as Error).message); }
    setBusy(false);
  }
  async function commander(deck: Deck, name: string, on: boolean) {
    const cards = deck.cards.map(c => c.name === name ? { ...c, commander: on } : c);
    const { error } = await supabase.from('mtg_decks').update({ cards }).eq('id', deck.id);
    setStatus(error?.message ?? ''); load();
  }
  async function remove(deck: Deck) {
    if (!confirm(`Apagar o baralho "${deck.name}"?`)) return;
    const { error } = await supabase.from('mtg_decks').delete().eq('id', deck.id);
    setStatus(error?.message ?? ''); load();
  }

  return <>
    {status && <p role="status">{status}</p>}
    {decks.map(d => {
      const leaders = d.cards.filter(c => c.commander);
      const candidates = d.cards.filter(c => /Legendary/.test(c.type) && /Creature|Planeswalker|Background|Vehicle|Spacecraft/.test(c.type));
      return <fieldset key={d.id}>
        <legend>{d.name} ({d.cards.reduce((s, c) => s + c.qty, 0)})</legend>
        <span>Comandante: {leaders.map(c => c.name).join(' + ') || 'não marcado'}</span>
        <details><summary>Escolher comandante</summary>
          {candidates.map(c => <label key={c.name} className="check"><input type="checkbox" checked={!!c.commander}
            disabled={!c.commander && leaders.length >= 2} onChange={e => commander(d, c.name, e.target.checked)} /> {c.name}</label>)}
        </details>
        {onPlay && <button disabled={busy} onClick={async () => { setBusy(true); await onPlay(d); setBusy(false); }}>Jogar com este baralho</button>}
        <button onClick={() => remove(d)}>Apagar</button>
      </fieldset>;
    })}
    <form onSubmit={create} className="stack">
      <h2>Importar baralho</h2>
      <input name="name" placeholder="Nome do baralho" required />
      <textarea name="list" rows={8} placeholder={'1 Sol Ring\n1 Command Tower\n…'} required />
      <button disabled={busy}>Importar</button>
    </form>
    <p><small>Cartas e imagens via Scryfall. Magic: The Gathering é da Wizards of the Coast; este site não é oficial.</small></p>
  </>;
}
