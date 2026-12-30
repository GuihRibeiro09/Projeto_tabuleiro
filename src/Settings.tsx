import { useState, type FormEvent } from 'react';
import { supabase, SYSTEMS, type Campaign, type Member, type System } from './supabase';

type Props = { campaign: Campaign; members: Member[]; onChange: () => void };
const PERMISSIONS = { can_chat: 'Falar e rolar no chat', can_sheets: 'Criar e editar as próprias fichas', can_move: 'Mover os próprios tokens' } as const;

export function Settings({ campaign, members, onChange }: Props) {
  const [status, setStatus] = useState('');

  async function run(write: PromiseLike<{ error: { message: string } | null }>, done = 'Salvo.') {
    const { error } = await write;
    setStatus(error?.message ?? done);
    if (!error) onChange();
  }
  const room = (patch: Partial<Campaign>, done?: string) =>
    run(supabase.from('campaigns').update(patch).eq('id', campaign.id).select('id').single(), done);
  const member = (id: string, patch: Partial<Member>) =>
    run(supabase.from('members').update(patch).eq('campaign_id', campaign.id).eq('user_id', id).select('user_id').single());

  function rename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name')).trim();
    if (name) room({ name }, 'Nome alterado.');
  }
  function changeSystem(system: System) {
    if (confirm(`Mudar para ${SYSTEMS[system]}? As fichas e cartas continuam salvas, mas só os campos que existem no novo sistema aparecem.`))
      room({ system }, 'Sistema alterado.');
  }
  function remove(m: Member) {
    if (confirm(`Remover ${m.name}? Quem tiver o código atual consegue entrar de novo; gere um novo convite se quiser impedir.`))
      run(supabase.from('members').delete().eq('campaign_id', campaign.id).eq('user_id', m.user_id).select('user_id').single(), `${m.name} saiu da sala.`);
  }
  const players = members.filter(m => m.user_id !== campaign.owner_id);

  return <>
    {status && <p role="status">{status}</p>}
    <form onSubmit={rename} className="stack">
      <label>Nome da sala<input key={campaign.name} name="name" defaultValue={campaign.name} required maxLength={80} /></label>
      <button>Renomear</button>
    </form>
    <label>Sistema<select value={campaign.system} onChange={e => changeSystem(e.target.value as System)}>
      {Object.entries(SYSTEMS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <p>Convite: <code>{campaign.invite_code}</code></p>
    <button onClick={() => confirm('O código atual deixa de funcionar. Gerar outro?') && room({ invite_code: crypto.randomUUID() }, 'Novo convite gerado.')}>
      Gerar novo convite</button>

    <h2>Jogadores</h2>
    {!players.length && <p>Ninguém entrou ainda. Envie o código do convite.</p>}
    {players.map(m => <fieldset key={m.user_id}>
      <legend>{m.name}</legend>
      <label>Papel<select value={m.role} onChange={e => member(m.user_id, { role: e.target.value as Member['role'] })}>
        <option value="player">Jogador</option><option value="gm">Co-narrador (acesso total às ferramentas)</option></select></label>
      {(Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]).map(key => <label key={key} className="check">
        <input type="checkbox" checked={m.role === 'gm' || m[key]} disabled={m.role === 'gm'}
          onChange={e => member(m.user_id, { [key]: e.target.checked })} /> {PERMISSIONS[key]}</label>)}
      <button onClick={() => remove(m)}>Remover da sala</button>
    </fieldset>)}
  </>;
}
