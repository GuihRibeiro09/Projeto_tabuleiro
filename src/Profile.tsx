import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { supabase, SYSTEMS, avatarUrl, type Campaign, type Profile as Data } from './supabase';
import { Logo, Emblem } from './Brand';
import { Decks } from './Decks';

/** Recorta no centro e reduz a foto antes de enviar. */
async function square(file: File): Promise<Blob> {
  const img = await createImageBitmap(file), side = Math.min(img.width, img.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
  return new Promise((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error('Não foi possível ler a imagem.')), 'image/jpeg', .85));
}

export function Profile({ userId, email, fallback, onBack }: { userId: string; email: string; fallback: string; onBack: () => void }) {
  const [profile, setProfile] = useState<Data | null>(null);
  const [tables, setTables] = useState<Campaign[]>([]);
  const [status, setStatus] = useState('');

  async function load() {
    const [p, c] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('campaigns').select('*').order('name'),
    ]);
    if (p.error || c.error) return setStatus((p.error ?? c.error)!.message);
    setProfile(p.data ?? { id: userId, name: fallback, bio: '', avatar_path: null });
    setTables(c.data);
  }
  useEffect(() => { load(); }, [userId]);

  async function store(next: Data, done: string) {
    const { error } = await supabase.from('profiles').upsert(next);
    if (error) { setStatus(error.message); return false; }
    await supabase.auth.updateUser({ data: { name: next.name } });
    setProfile(next); setStatus(done);
    return true;
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    store({ ...profile!, name: String(f.get('name')).trim(), bio: String(f.get('bio')) }, 'Perfil salvo.');
  }
  async function photo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const sent = await supabase.storage.from('avatares').upload(path, await square(file), { contentType: 'image/jpeg' });
      if (sent.error) throw sent.error;
      const old = profile!.avatar_path;
      if (await store({ ...profile!, avatar_path: path }, 'Foto atualizada.') && old) await supabase.storage.from('avatares').remove([old]);
    } catch (err) { setStatus((err as Error).message); }
  }
  async function password(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { error } = await supabase.auth.updateUser({ password: String(new FormData(form).get('password')) });
    setStatus(error?.message ?? 'Senha alterada.');
    if (!error) form.reset();
  }
  async function leave(c: Campaign) {
    if (!confirm(`Sair de "${c.name}"? Para voltar, você vai precisar do convite.`)) return;
    const { data, error } = await supabase.from('members').delete().eq('campaign_id', c.id).eq('user_id', userId).select('user_id');
    setStatus(error?.message ?? (data?.length ? `Você saiu de ${c.name}.` : 'Não foi possível sair desta mesa.'));
    load();
  }

  const url = avatarUrl(profile?.avatar_path);
  return (
    <main>
      <header className="top"><Logo /><button onClick={onBack}>Voltar</button></header>
      <h2>Meu perfil</h2>
      {status && <p role="status">{status}</p>}
      {profile && <>
        <div className="photo">
          {url ? <img className="avatar big" src={url} alt="Sua foto de perfil" /> : <span className="avatar big">{profile.name[0]}</span>}
          <label>Trocar foto<input type="file" accept="image/*" onChange={photo} /></label>
        </div>
        <form onSubmit={save} className="stack">
          <label>Nome<input name="name" defaultValue={profile.name} required maxLength={40} /></label>
          <label>Sobre você<textarea name="bio" rows={3} maxLength={500} defaultValue={profile.bio} /></label>
          <label>E-mail<input value={email} readOnly /></label>
          <button>Salvar perfil</button>
        </form>
        <h2>Senha</h2>
        <form onSubmit={password} className="stack">
          <input name="password" type="password" minLength={6} placeholder="Nova senha" autoComplete="new-password" required />
          <button>Alterar senha</button>
        </form>
      </>}
      <h2>Minhas mesas</h2>
      {!tables.length && <p>Você não está em nenhuma mesa.</p>}
      {tables.map(c => <div key={c.id} className="mytable" data-system={c.system}>
        <Emblem system={c.system} /><span><b>{c.name}</b>{SYSTEMS[c.system]}</span>
        {c.owner_id === userId ? <small>Você criou</small> : <button onClick={() => leave(c)}>Sair da mesa</button>}
      </div>)}
      <h2>Baralhos de Magic</h2>
      <Decks />
    </main>
  );
}
