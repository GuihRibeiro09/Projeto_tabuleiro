import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase, SYSTEMS, type Campaign } from './supabase';
import { Sheets } from './Sheets';
import { Gallery } from './Gallery';
import { GmTable } from './GmTable';
import { PlayerScene } from './PlayerScene';
import { FIELDS, roll, describe, type Roll } from './roll';

type Message = { id: number; author: string; body: string | null; roll: Roll | null };

export function Room({ campaign, name, onBack }: { campaign: Campaign; name: string; onBack: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'mesa' | 'cena' | 'fichas' | 'galeria'>('mesa');
  const [narrating, setNarrating] = useState(false);
  const [floating, setFloating] = useState(false);
  const [pos, setPos] = useState(() => ({ x: Math.max(16, window.innerWidth - 436), y: 16 }));
  const [gm, setGm] = useState(false);
  const chat = useRef<HTMLUListElement>(null);

  useEffect(() => { chat.current?.scrollTo({ top: chat.current.scrollHeight }); }, [messages, tab, floating]);
  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      const me = await supabase.from('members').select('role')
        .eq('campaign_id', campaign.id).eq('user_id', data.user?.id).maybeSingle();
      setGm(me.data?.role === 'gm');
    });
  }, [campaign.id]);

  function drag(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest('button')) return;
    const dx = e.clientX - pos.x, dy = e.clientY - pos.y;
    const move = (m: PointerEvent) => setPos({
      x: Math.min(Math.max(0, m.clientX - dx), window.innerWidth - 120),
      y: Math.min(Math.max(0, m.clientY - dy), window.innerHeight - 60) });
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }

  useEffect(() => {
    document.documentElement.dataset.system = campaign.system;
    return () => { delete document.documentElement.dataset.system; };
  }, [campaign.system]);

  useEffect(() => {
    const merge = (incoming: Message[]) => setMessages(old =>
      [...new Map([...old, ...incoming].map(m => [m.id, m])).values()].sort((a, b) => a.id - b.id));
    const load = async () => {
      const { data, error } = await supabase.from('messages').select('*')
        .eq('campaign_id', campaign.id).order('id', { ascending: false }).limit(100);
      if (error) setError(error.message); else merge(data);
    };
    const channel = supabase.channel(`sala-${campaign.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `campaign_id=eq.${campaign.id}` },
        p => merge([p.new as Message]))
      .subscribe(status => { if (status === 'SUBSCRIBED') load(); });
    load();
    return () => { supabase.removeChannel(channel); };
  }, [campaign.id]);

  async function send(content: { body?: string; roll?: Roll }) {
    const { error } = await supabase.from('messages').insert({ campaign_id: campaign.id, author: name, ...content });
    setError(error?.message ?? '');
    return !error;
  }
  async function say(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, body = String(new FormData(form).get('body')).trim();
    if (body && await send({ body })) form.reset();
  }
  function throwDice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const values = Object.fromEntries(FIELDS[campaign.system].map(f => [f.key, Number(d.get(f.key))]));
    send({ roll: roll(campaign.system, values,
      { advantage: d.has('advantage'), disadvantage: d.has('disadvantage'), specialty: d.has('specialty') }) });
  }
  const check = (key: string, label: string) => <label key={key}><input type="checkbox" name={key} /> {label}</label>;

  return (
    <main className={floating ? 'with-window' : ''}>
      <header><button onClick={onBack}>Voltar</button><h1>{campaign.name}</h1></header>
      <p>{SYSTEMS[campaign.system]}. Convite: <code>{campaign.invite_code}</code></p>
      <nav className="tabs">
        {(['mesa', 'cena', 'fichas', 'galeria'] as const).filter(t => !(floating && t === 'fichas')).map(t =>
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{{ mesa: 'Mesa', cena: 'Cena', fichas: 'Fichas', galeria: 'Galeria' }[t]}</button>)}
        {gm && <button onClick={() => { setFloating(false); setTab('mesa'); setNarrating(true); }}>Mesa do Narrador</button>}
        <button onClick={() => { setFloating(!floating); setTab('mesa'); }}>{floating ? 'Fechar janela' : 'Ficha em janela'}</button>
      </nav>
      <div className={floating ? 'window' : ''} hidden={!floating && tab !== 'fichas'}
        style={{ '--x': `${pos.x}px`, '--y': `${pos.y}px` } as React.CSSProperties}>
        {floating && <div className="bar" onPointerDown={drag}><b>Ficha</b><button onClick={() => setFloating(false)}>Fechar</button></div>}
        <div className="body"><Sheets campaign={campaign} onRoll={r => send({ roll: r })} /></div>
      </div>
      {gm && narrating && <GmTable campaign={campaign} send={send} onClose={() => setNarrating(false)} />}
      <div hidden={tab !== 'cena'}>{!narrating && <PlayerScene campaign={campaign} active={tab === 'cena'} />}</div>
      <div hidden={tab !== 'galeria'}><Gallery campaign={campaign} gm={gm} active={tab === 'galeria'} /></div>
      <div hidden={tab !== 'mesa'}>
      <ul ref={chat}>{messages.map(m => <li key={m.id}><b>{m.author}:</b> {m.roll ? describe(m.roll) : m.body}</li>)}</ul>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={say} className="row"><input name="body" placeholder="Mensagem" autoComplete="off" /><button>Enviar</button></form>
      <form onSubmit={throwDice} className="row">
        {FIELDS[campaign.system].map(f => <label key={f.key}>{f.label}
          <input type="number" name={f.key} defaultValue={f.value} min={f.min} max={f.max} required /></label>)}
        {campaign.system === 'dnd2024' && [check('advantage', 'Vantagem'), check('disadvantage', 'Desvantagem')]}
        {campaign.system === 'm20' && check('specialty', 'Especialidade')}
        <button>Rolar</button>
      </form>
      </div>
    </main>
  );
}
