import { useEffect, useState, type FormEvent } from 'react';
import { supabase, SYSTEMS, type Campaign } from './supabase';
import { Sheets } from './Sheets';
import { FIELDS, roll, describe, type Roll } from './roll';

type Message = { id: number; author: string; body: string | null; roll: Roll | null };

export function Room({ campaign, name, onBack }: { campaign: Campaign; name: string; onBack: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'mesa' | 'fichas'>('mesa');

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
    <main>
      <header><button onClick={onBack}>Voltar</button><h1>{campaign.name}</h1></header>
      <p>{SYSTEMS[campaign.system]}. Convite: <code>{campaign.invite_code}</code></p>
      <nav className="tabs">
        <button aria-pressed={tab === 'mesa'} onClick={() => setTab('mesa')}>Mesa</button>
        <button aria-pressed={tab === 'fichas'} onClick={() => setTab('fichas')}>Fichas</button>
      </nav>
      <div hidden={tab !== 'fichas'}><Sheets campaign={campaign} /></div>
      <div hidden={tab !== 'mesa'}>
      <ul>{messages.map(m => <li key={m.id}><b>{m.author}:</b> {m.roll ? describe(m.roll) : m.body}</li>)}</ul>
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
