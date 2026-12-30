import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase, avatarUrl, type Campaign, type Profile } from './supabase';
import { FIELDS, roll, describe, type Roll } from './roll';

type Message = { id: number; user_id: string; author: string; body: string | null; roll: Roll | null };

export function useChat(campaign: Campaign, name: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState('');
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
  return { messages, error, send };
}

export function DiceFields({ campaign }: { campaign: Campaign }) {
  const check = (key: string, label: string) => <label key={key} className="check"><input type="checkbox" name={key} /> {label}</label>;
  return <>
    {FIELDS[campaign.system].map(f => <label key={f.key}>{f.label}
      <input type="number" name={f.key} defaultValue={f.value} min={f.min} max={f.max} required /></label>)}
    {campaign.system === 'dnd2024' && [check('advantage', 'Vantagem'), check('disadvantage', 'Desvantagem')]}
    {campaign.system === 'm20' && check('specialty', 'Especialidade')}
  </>;
}
export function rollForm(campaign: Campaign, form: HTMLFormElement): Roll {
  const d = new FormData(form);
  const values = Object.fromEntries(FIELDS[campaign.system].map(f => [f.key, Number(d.get(f.key))]));
  return roll(campaign.system, values, { advantage: d.has('advantage'), disadvantage: d.has('disadvantage'), specialty: d.has('specialty') });
}

export function Chat({ campaign, chat, allowed, profiles }: { campaign: Campaign; chat: ReturnType<typeof useChat>; allowed: boolean; profiles: Profile[] }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [chat.messages]);
  const photo = (id: string) => avatarUrl(profiles.find(p => p.id === id)?.avatar_path);
  async function say(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, body = String(new FormData(form).get('body')).trim();
    if (body && await chat.send({ body })) form.reset();
  }
  return <>
    <ul ref={list}>{chat.messages.map(m => <li key={m.id}>{photo(m.user_id) && <img className="avatar" src={photo(m.user_id)} alt="" />}<b>{m.author}:</b> {m.roll ? describe(m.roll) : m.body}</li>)}</ul>
    {chat.error && <p role="alert">{chat.error}</p>}
    {!allowed && <p>O dono da sala desativou o chat e as rolagens para você.</p>}
    <form onSubmit={say} className="say" hidden={!allowed}><input name="body" placeholder="Mensagem" autoComplete="off" /><button>Enviar</button></form>
    <details key={campaign.system} hidden={!allowed}>
      <summary>Rolar dados</summary>
      <form className="row" onSubmit={e => { e.preventDefault(); chat.send({ roll: rollForm(campaign, e.currentTarget) }); }}>
        <DiceFields campaign={campaign} /><button>Rolar</button>
      </form>
    </details>
  </>;
}
