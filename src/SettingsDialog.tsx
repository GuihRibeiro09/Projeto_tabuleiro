import { useEffect, useRef, useState } from 'react';
import { supabase, type Campaign, type Member } from './supabase';
import { Settings } from './Settings';

type Props = { campaign: Campaign; onChange: () => void; onClose: () => void };

/** Configurações abertas pela tela inicial, sem entrar na sala. */
export function SettingsDialog({ campaign, onChange, onClose }: Props) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);

  async function load() {
    const { data, error } = await supabase.from('members').select('*').eq('campaign_id', campaign.id).order('name');
    if (error) setError(error.message); else setMembers(data);
  }
  useEffect(() => {
    dialog.current?.showModal();
    // Mesmo canal da sala: quem estiver lá dentro é avisado das mudanças.
    channel.current = supabase.channel(`config-${campaign.id}`).subscribe();
    load();
    return () => { supabase.removeChannel(channel.current!); };
  }, [campaign.id]);
  function changed() {
    channel.current?.send({ type: 'broadcast', event: 'mudou', payload: {} });
    load(); onChange();
  }

  return (
    <dialog ref={dialog} className="panel settings" onClose={onClose} aria-label={`Configurar ${campaign.name}`}>
      <header className="top"><b>⚙ {campaign.name}</b><button onClick={onClose} aria-label="Fechar">✕</button></header>
      {error && <p role="alert">{error}</p>}
      {members ? <Settings campaign={campaign} members={members} onChange={changed} /> : !error && <p>Carregando…</p>}
    </dialog>
  );
}
