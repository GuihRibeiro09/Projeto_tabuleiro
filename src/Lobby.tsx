import { useEffect, useState, type FormEvent } from 'react';
import { supabase, SYSTEMS, type Campaign } from './supabase';

export function Lobby({ name, onOpen }: { name: string; onOpen: (c: Campaign) => void }) {
  const [list, setList] = useState<Campaign[]>([]);
  const [error, setError] = useState('');
  async function load() {
    const { data, error } = await supabase.from('campaigns').select('*').order('name');
    if (error) setError(error.message); else setList(data);
  }
  useEffect(() => { load(); }, []);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    const { error } = await supabase.from('campaigns').insert({ name: f.get('name'), system: f.get('system') });
    setError(error?.message ?? '');
    if (!error) { form.reset(); load(); }
  }
  async function join(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const code = String(new FormData(form).get('code')).trim();
    const { error } = await supabase.rpc('join_campaign', { code });
    setError(error?.message ?? '');
    if (!error) { form.reset(); load(); }
  }
  return (
    <main>
      <header><h1>Olá, {name}</h1><button onClick={() => supabase.auth.signOut()}>Sair</button></header>
      {error && <p role="alert">{error}</p>}
      <h2>Suas campanhas</h2>
      {list.map(c => <button key={c.id} className="card" data-system={c.system} onClick={() => onOpen(c)}><b>{c.name}</b> {SYSTEMS[c.system]}</button>)}
      <h2>Entrar com convite</h2>
      <form onSubmit={join} className="stack"><input name="code" placeholder="Código do convite" required /><button>Entrar</button></form>
      <h2>Nova campanha</h2>
      <form onSubmit={create} className="stack">
        <input name="name" placeholder="Nome" required />
        <select name="system">{Object.entries(SYSTEMS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button>Criar</button>
      </form>
    </main>
  );
}
