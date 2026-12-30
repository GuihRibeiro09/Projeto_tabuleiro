/** Cartas vêm do Scryfall (https://scryfall.com/docs/api). */
export type DeckCard = { name: string; image: string; back: string | null; type: string; tokens: string[]; qty: number };
type Entry = { qty: number; name: string; set?: string; number?: string };

/** Aceita linhas como "1 Sol Ring", "1x Sol Ring" ou "1 Sol Ring (C21) 263". */
export function parseList(text: string): Entry[] {
  const out: Entry[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/\s+\*[^*]+\*\s*$/, '');
    if (!line || /^(\/\/|#)/.test(line) || /^(commander|deck|sideboard|maybeboard|companion)s?:?$/i.test(line)) {
      if (/^(sideboard|maybeboard)/i.test(line)) break;
      continue;
    }
    const m = line.match(/^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+(\S+))?)?$/)!;
    out.push({ qty: Math.min(99, Number(m[1] ?? 1)), name: m[2], set: m[3]?.toLowerCase(), number: m[4] });
  }
  return out;
}

const front = (name: string) => name.split('/')[0].trim().toLowerCase();
let last = 0;
async function api(path: string, body?: unknown) {
  // O Scryfall pede no máximo 2 buscas de cartas por segundo.
  await new Promise(r => setTimeout(r, Math.max(0, last + 550 - Date.now())));
  last = Date.now();
  const res = await fetch(`https://api.scryfall.com${path}`, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) }
    : { headers: { Accept: 'application/json' } });
  if (res.status === 404) return { data: [] };
  if (!res.ok) throw new Error(res.status === 429 ? 'O Scryfall pediu uma pausa. Tente de novo em um minuto.' : `Scryfall respondeu ${res.status}.`);
  return res.json();
}

function toCard(c: any, qty = 1): DeckCard {
  const faces = c.card_faces ?? [];
  return {
    name: c.name, qty, type: c.type_line ?? '',
    image: c.image_uris?.normal ?? faces[0]?.image_uris?.normal ?? '',
    back: c.image_uris ? null : faces[1]?.image_uris?.normal ?? null,
    tokens: (c.all_parts ?? []).filter((p: any) => p.component === 'token').map((p: any) => p.id),
  };
}

export async function importList(text: string) {
  const entries = parseList(text), cards: DeckCard[] = [], missing: string[] = [];
  for (let i = 0; i < entries.length; i += 75) {
    const batch = entries.slice(i, i + 75);
    const identifiers = batch.map(e => e.set && e.number ? { set: e.set, collector_number: e.number }
      : e.set ? { name: front(e.name), set: e.set } : { name: front(e.name) });
    const found: any[] = (await api('/cards/collection', { identifiers })).data;
    for (const e of batch) {
      const c = found.find(c => e.set && e.number ? c.set === e.set && c.collector_number === e.number
        : front(c.name) === front(e.name) && (!e.set || c.set === e.set));
      if (c) cards.push(toCard(c, e.qty)); else missing.push(e.name);
    }
  }
  return { cards, missing };
}

/** Procura uma ficha (token) pelo id ligado à carta ou pelo nome em inglês. */
export async function findToken(query: { id: string } | { name: string }): Promise<DeckCard | null> {
  const data = 'id' in query
    ? (await api('/cards/collection', { identifiers: [{ id: query.id }] })).data
    : (await api(`/cards/search?q=${encodeURIComponent(`t:token include:extras ${query.name.replace(/[^\p{L}\p{N} ',-]/gu, '')}`)}`)).data;
  return data[0] ? toCard(data[0]) : null;
}
