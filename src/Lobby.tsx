import { useEffect, useState, type FormEvent } from 'react';
import { supabase, SYSTEMS, type Campaign } from './supabase';
import { Logo, Emblem } from './Brand';
import { SettingsDialog } from './SettingsDialog';

export function Lobby({ name, userId, onOpen, onProfile }: { name: string; userId: string; onOpen: (c: Campaign) => void; onProfile: () => void }) {
  const [list, setList] = useState<Campaign[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState('');
  const edited = list.find(c => c.id === editing);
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
  async function destroy(c: Campaign) {
    const typed = prompt(`Excluir "${c.name}" apaga fichas, chat, mapas e cenas de todos, sem volta.\n\nPara confirmar, digite o nome da sala:`);
    if (typed === null) return;
    if (typed.trim() !== c.name.trim()) return setError('O nome não confere. Nada foi apagado.');
    // Os arquivos saem antes: depois de excluir a sala, ninguém teria permissão para apagá-los.
    const images = await supabase.from('images').select('path').eq('campaign_id', c.id);
    if (images.error) return setError(images.error.message);
    if (images.data.length) {
      const removed = await supabase.storage.from('galeria').remove(images.data.map(i => i.path));
      if (removed.error) return setError(removed.error.message);
    }
    const { error } = await supabase.from('campaigns').delete().eq('id', c.id).select('id').single();
    setError(error?.message ?? '');
    load();
  }
  return (
    <main>
      <header className="top"><Logo /><span className="actions"><button onClick={onProfile}>Meu perfil</button><button onClick={() => supabase.auth.signOut()}>Sair</button></span></header>
      <p className="slogan">Olá, {name}. Qual é a aventura de hoje?</p>
      {error && <p role="alert">{error}</p>}
      <h2>Suas campanhas</h2>
      {!list.length && <p>Nenhuma campanha ainda. Crie a primeira ou entre com um convite.</p>}
      <div className="campaigns">
        {list.map(c => <article key={c.id} data-system={c.system}>
          <button className="card" onClick={() => onOpen(c)}>
            <Emblem system={c.system} /><span><b>{c.name}</b>{SYSTEMS[c.system]}</span>
          </button>
          {c.owner_id === userId && <div className="actions">
            <button onClick={() => setEditing(c.id)}>⚙ Configurar</button>
            <button className="delete" onClick={() => destroy(c)}>Excluir sala</button>
          </div>}
        </article>)}
      </div>
      {edited && <SettingsDialog key={edited.id} campaign={edited} onChange={load} onClose={() => setEditing('')} />}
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
