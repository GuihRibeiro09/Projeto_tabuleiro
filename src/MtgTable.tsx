import { useRef, useState, type PointerEvent } from 'react';
import type { Member, Profile } from './supabase';
import { avatarUrl } from './supabase';
import { ZONES, type Card, type Zone, type useMtg } from './mtg';

type Props = { mtg: ReturnType<typeof useMtg>; userId: string; members: Member[]; profiles: Profile[]; log: (t: string) => void };
const CardFace = ({ c }: { c: Card }) => c.image
  ? <img src={c.flipped && c.back ? c.back : c.image} alt={c.name} draggable={false} loading="lazy" />
  : <span className="noimage">{c.name}</span>;

export function MtgTable({ mtg, userId, members, profiles, log }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [pile, setPile] = useState<{ owner: string; zone: Zone } | null>(null);
  const card = mtg.cards.find(c => c.id === open);
  const me = mtg.players.find(p => p.user_id === userId);
  const name = (id: string) => members.find(m => m.user_id === id)?.name ?? 'Jogador';
  const seats = [...members].filter(m => m.user_id !== userId);

  function nextTurn() {
    const order = members.filter(m => mtg.players.some(p => p.user_id === m.user_id)).map(m => m.user_id);
    if (!order.length) return;
    const i = order.indexOf(mtg.game.turn_user ?? '');
    const turn_user = order[(i + 1) % order.length];
    mtg.setTurn({ turn: i >= 0 && i + 1 >= order.length ? mtg.game.turn + 1 : mtg.game.turn, turn_user });
    log(`passou a vez para ${name(turn_user)}.`);
  }

  function seat(id: string) {
    const p = mtg.players.find(p => p.user_id === id);
    const own = id === userId;
    const cards = mtg.cards.filter(c => c.owner_id === id);
    const count = (z: Zone) => z === 'hand' ? p?.hand_count : z === 'library' ? p?.library_count : cards.filter(c => c.zone === z).length;
    const photo = avatarUrl(profiles.find(x => x.id === id)?.avatar_path);
    return (
      <section key={id} className={own ? 'seat mine' : 'seat'} aria-current={mtg.game.turn_user === id}>
        <div className="seatbar">
          {photo && <img className="avatar" src={photo} alt="" />}<b>{name(id)}</b>
          {!p ? <span>ainda sem baralho</span> : <>
            {(['life', 'poison'] as const).map(k => <span key={k} className="counter">
              {own && <button aria-label={`Diminuir ${k === 'life' ? 'vida' : 'veneno'}`} onClick={() => mtg.setPlayer({ [k]: p[k] - 1 })}>−</button>}
              {k === 'life' ? '❤' : '☠'} {p[k]}
              {own && <button aria-label={`Aumentar ${k === 'life' ? 'vida' : 'veneno'}`} onClick={() => mtg.setPlayer({ [k]: p[k] + 1 })}>+</button>}
            </span>)}
            <span>Mão {p.hand_count}</span>
            {(['library', 'graveyard', 'exile', 'command'] as Zone[]).map(z => <button key={z}
              disabled={z === 'library' && !own} onClick={() => setPile({ owner: id, zone: z })}>{ZONES[z]} {count(z)}</button>)}
          </>}
        </div>
        {p && <Battlefield cards={cards.filter(c => c.zone === 'battlefield')} own={own} onOpen={setOpen}
          onMove={(cid, x, y) => mtg.update(cid, { x, y })} />}
      </section>);
  }

  return (
    <div className="mtg">
      <div className="tools">
        <b>Turno {mtg.game.turn}{mtg.game.turn_user && ` · ${name(mtg.game.turn_user)}`}</b>
        <button onClick={nextTurn}>Passar a vez</button>
        <button onClick={() => mtg.draw()} disabled={!me}>Comprar</button>
        <button onClick={mtg.untapAll} disabled={!me}>Desvirar tudo</button>
        <button onClick={mtg.shuffle} disabled={!me}>Embaralhar</button>
        <button onClick={() => confirm('Devolver a mão ao grimório e comprar 7 novas?') && mtg.mulligan()} disabled={!me}>Mulligan</button>
        <button disabled={!me} onClick={() => { const n = prompt('Nome da ficha em inglês (ex.: Goblin):')?.trim(); if (n) mtg.createToken({ name: n }); }}>Criar ficha</button>
      </div>
      {mtg.error && <p role="alert">{mtg.error}</p>}
      <div className="seats">
        {seats.length > 0 && <div className="opponents">{seats.map(m => seat(m.user_id))}</div>}
        {seat(userId)}
      </div>
      {me && seats.length > 0 && <details className="damage"><summary>Dano de comandante recebido</summary>
        {seats.map(m => { const v = me.damage[m.user_id] ?? 0; const set = (n: number) =>
          mtg.setPlayer({ damage: { ...me.damage, [m.user_id]: Math.max(0, n) }, life: me.life - (Math.max(0, n) - v) });
          return <span key={m.user_id} className="counter">{m.name}: <button onClick={() => set(v - 1)}>−</button> {v}{v >= 21 && ' (letal)'} <button onClick={() => set(v + 1)}>+</button></span>; })}
      </details>}
      <div className="hand" aria-label="Sua mão">
        {mtg.inZone('hand').map(c => <button key={c.id} className="mcard" onClick={() => setOpen(c.id)}><CardFace c={c} /></button>)}
        {!me && <p>Abra <b>Baralhos</b> para importar ou escolher um baralho.</p>}
      </div>

      {pile && <div className="modal" role="dialog" aria-label={ZONES[pile.zone]} onClick={() => setPile(null)}>
        <div onClick={e => e.stopPropagation()}>
          <header><b>{ZONES[pile.zone]} · {name(pile.owner)}</b><button onClick={() => setPile(null)}>Fechar</button></header>
          {pile.zone === 'library' && <p>Você está olhando o seu grimório, do topo para o fundo. Embaralhe depois, se a carta mandar.</p>}
          <div className="grid">{mtg.cards.filter(c => c.owner_id === pile.owner && c.zone === pile.zone).map(c =>
            <button key={c.id} className="mcard" onClick={() => { setOpen(c.id); setPile(null); }}><CardFace c={c} /></button>)}</div>
        </div>
      </div>}

      {card && <div className="modal" role="dialog" aria-label={card.name} onClick={() => setOpen(null)}>
        <div onClick={e => e.stopPropagation()}>
          <header><b>{card.name}</b><button onClick={() => setOpen(null)}>Fechar</button></header>
          <div className="preview"><CardFace c={card} /></div>
          {card.commander && card.casts > 0 && <p>Imposto de comandante: +{card.casts * 2}</p>}
          {card.owner_id === userId && <div className="row">
            {card.zone === 'battlefield' && <>
              <button onClick={() => mtg.update(card.id, { tapped: !card.tapped })}>{card.tapped ? 'Desvirar' : 'Virar'}</button>
              <button onClick={() => mtg.update(card.id, { counters: card.counters + 1 })}>Marcador +1</button>
              <button onClick={() => mtg.update(card.id, { counters: card.counters - 1 })}>Marcador −1</button>
            </>}
            {card.back && <button onClick={() => mtg.update(card.id, { flipped: !card.flipped })}>Transformar</button>}
            {(Object.keys(ZONES) as Zone[]).filter(z => z !== card.zone && (z !== 'command' || card.commander)).map(z =>
              <button key={z} onClick={() => { mtg.move(card, z); setOpen(null); }}>{z === 'library' ? 'Topo do grimório' : `Para ${ZONES[z]}`}</button>)}
            {card.zone !== 'library' && <button onClick={() => { mtg.move(card, 'library', 'bottom'); setOpen(null); }}>Fundo do grimório</button>}
            {card.tokens.map((id, i) => <button key={id} onClick={() => { mtg.createToken({ id }); setOpen(null); }}>Criar ficha da carta{card.tokens.length > 1 ? ` ${i + 1}` : ''}</button>)}
          </div>}
        </div>
      </div>}
    </div>
  );
}

/** Posições em porcentagem, para o campo valer em qualquer tela. */
function Battlefield({ cards, own, onOpen, onMove }: { cards: Card[]; own: boolean; onOpen: (id: string) => void; onMove: (id: string, x: number, y: number) => void }) {
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const start = useRef({ px: 0, py: 0, x: 0, y: 0 });
  const field = useRef<HTMLDivElement>(null);
  function down(e: PointerEvent, c: Card) {
    if (!own) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { px: e.clientX, py: e.clientY, x: c.x, y: c.y };
    setDrag({ id: c.id, x: c.x, y: c.y, moved: false });
  }
  function move(e: PointerEvent) {
    if (!drag || !field.current) return;
    const r = field.current.getBoundingClientRect(), s = start.current, dx = e.clientX - s.px, dy = e.clientY - s.py;
    const clamp = (v: number) => Math.max(0, Math.min(90, v));
    setDrag({ id: drag.id, x: clamp(s.x + dx / r.width * 100), y: clamp(s.y + dy / r.height * 100), moved: drag.moved || Math.hypot(dx, dy) > 6 });
  }
  function up() {
    if (!drag) return;
    if (drag.moved) onMove(drag.id, drag.x, drag.y); else onOpen(drag.id);
    setDrag(null);
  }
  return (
    <div className="field" ref={field}>
      {cards.map(c => {
        const at = drag?.id === c.id ? drag : c;
        return <button key={c.id} className={c.tapped ? 'mcard tapped' : 'mcard'} style={{ left: `${at.x}%`, top: `${at.y}%` }}
          onPointerDown={e => down(e, c)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}
          onClick={e => { if (!own || e.detail === 0) onOpen(c.id); }}>
          <CardFace c={c} />{c.counters !== 0 && <em>{c.counters > 0 ? `+${c.counters}` : c.counters}</em>}
        </button>;
      })}
    </div>
  );
}
