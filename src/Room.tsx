import { useEffect, useRef, useState } from 'react';
import { supabase, SYSTEMS, type Campaign, type Member, type Profile } from './supabase';
import { useMtg } from './mtg';
import { MtgTable } from './MtgTable';
import { Decks } from './Decks';
import { Settings } from './Settings';
import { useTable } from './table';
import { Board, type Tool } from './Board';
import { Window, useWindows } from './Windows';
import { Chat, useChat } from './Chat';
import { Sheets } from './Sheets';
import { Gallery } from './Gallery';
import { ScenesPanel, TokensPanel, Turns, SecretDice, Notes } from './GmPanels';

const TOOLS: Record<Tool, string> = { mover: 'Mover', revelar: 'Revelar névoa', esconder: 'Cobrir', medir: 'Régua' };
const PLAYER_PANELS = { fichas: 'Fichas', imagens: 'Imagens' };
const GM_PANELS = { cenas: 'Cenas', tokens: 'Tokens', turnos: 'Iniciativa', dados: 'Dados secretos', notas: 'Notas' };

export function Room({ campaign: initial, name, onBack }: { campaign: Campaign; name: string; onBack: () => void }) {
  const [campaign, setCampaign] = useState(initial);
  const [members, setMembers] = useState<Member[]>([]);
  const [userId, setUserId] = useState('');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [tool, setTool] = useState<Tool>('mover');
  const [zoom, setZoom] = useState(100);
  const [sceneId, setSceneId] = useState('');
  const [selected, setSelected] = useState('');
  // No celular, o Commander começa com o chat fechado para sobrar espaço para as cartas.
  const [chatOpen, setChatOpen] = useState(() => initial.system !== 'mtg' || window.innerWidth >= 800);
  const table = useTable(campaign.id, true);
  const chat = useChat(campaign, name);
  const windows = useWindows();
  // Registro das jogadas no chat; se o chat estiver bloqueado, a jogada acontece sem registro.
  const log = (text: string) => { supabase.from('messages').insert({ campaign_id: campaign.id, author: name, body: text }).then(() => {}); };
  const mtg = useMtg(campaign.id, userId, log);
  const isMtg = campaign.system === 'mtg';
  const me = members.find(m => m.user_id === userId);
  const gm = me?.role === 'gm';
  const owner = campaign.owner_id === userId;
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const active = table.scenes.find(s => s.active);
  const scene = gm ? table.scenes.find(s => s.id === sceneId) ?? active ?? table.scenes[0] : active;
  const titles: Record<string, string> = {
    ...(isMtg ? { baralhos: 'Baralhos' } : { ...PLAYER_PANELS, ...(gm ? GM_PANELS : {}) }), ...(owner ? { config: '⚙ Sala' } : {}),
  };
  const visible = (id: string) => !!windows.panels[id]?.open && !windows.panels[id].min;

  async function loadRoom() {
    const { data: auth } = await supabase.auth.getUser();
    const [room, list] = await Promise.all([
      supabase.from('campaigns').select('*').eq('id', campaign.id).maybeSingle(),
      supabase.from('members').select('*').eq('campaign_id', campaign.id).order('name'),
    ]);
    if (!auth.user || room.error || list.error) return;
    if (!room.data) { alert('Você não tem mais acesso a esta sala.'); return onBack(); }
    setUserId(auth.user.id); setCampaign(room.data); setMembers(list.data);
    table.refresh();
    const people = await supabase.from('profiles').select('*').in('id', list.data.map((m: Member) => m.user_id));
    if (people.data) setProfiles(people.data);
  }
  // O aviso não leva dados; cada um relê o que o banco permite.
  useEffect(() => {
    channel.current = supabase.channel(`config-${campaign.id}`)
      .on('broadcast', { event: 'mudou' }, () => loadRoom())
      .subscribe(status => { if (status === 'SUBSCRIBED') loadRoom(); });
    loadRoom();
    return () => { supabase.removeChannel(channel.current!); };
  }, [campaign.id]);
  const changed = () => { channel.current?.send({ type: 'broadcast', event: 'mudou', payload: {} }); loadRoom(); };

  useEffect(() => {
    document.documentElement.dataset.system = campaign.system;
    return () => { delete document.documentElement.dataset.system; };
  }, [campaign.system]);

  const content: Record<string, () => React.ReactNode> = {
    baralhos: () => <Decks onPlay={mtg.start} />,
    fichas: () => <Sheets key={campaign.system} campaign={campaign} canEdit={gm || !!me?.can_sheets} onRoll={r => chat.send({ roll: r })} />,
    imagens: () => <Gallery campaign={campaign} gm={gm} active={visible('imagens')} onChange={table.reload} />,
    cenas: () => <ScenesPanel campaign={campaign} table={table} scene={scene} onPick={setSceneId} onMode={() => setTool('mover')} />,
    tokens: () => <TokensPanel campaign={campaign} table={table} scene={scene} selected={selected} members={members} />,
    turnos: () => <Turns campaign={campaign} send={chat.send} />,
    dados: () => <SecretDice key={campaign.system} campaign={campaign} send={chat.send} />,
    notas: () => <Notes campaign={campaign} />,
    config: () => <Settings campaign={campaign} members={members} onChange={changed} />,
  };
  const tools = (Object.keys(TOOLS) as Tool[]).filter(t => gm || t === 'mover' || t === 'medir');
  const minimized = Object.keys(titles).filter(id => windows.panels[id]?.open && windows.panels[id].min);

  return (
    <div className={chatOpen ? 'room' : 'room no-chat'}>
      <header>
        <button onClick={onBack}>Voltar</button>
        <b className="title">{campaign.name}</b>
        <small>{SYSTEMS[campaign.system]} · Convite: <code>{campaign.invite_code}</code></small>
        <nav>
          {Object.entries(titles).map(([id, title]) =>
            <button key={id} aria-pressed={visible(id)} onClick={() => windows.toggle(id)}>{title}</button>)}
          <button aria-pressed={chatOpen} onClick={() => setChatOpen(!chatOpen)}>Chat</button>
        </nav>
      </header>
      {isMtg && userId ? <div className="stage"><MtgTable mtg={mtg} userId={userId} members={members} profiles={profiles} log={log} /></div> :
      <div className="stage">
        <div className="tools">
          {tools.map(t => <button key={t} aria-pressed={tool === t}
            disabled={(t === 'revelar' || t === 'esconder') && !scene?.fog} onClick={() => setTool(t)}>{TOOLS[t]}</button>)}
          <label>Zoom <input type="range" min={50} max={300} value={zoom} onChange={e => setZoom(Number(e.target.value))} /></label>
          {gm && scene && <b>{scene.name}{scene.active ? ' (em exibição)' : ' (oculta)'}</b>}
        </div>
        {table.error && <p role="alert">{table.error}</p>}
        {scene ? <Board scene={scene} tokens={table.tokens.filter(t => t.scene_id === scene.id)} images={table.images}
          gm={gm} tool={tool} zoom={zoom} metric={campaign.system === 'dnd2024'} selected={selected}
          onSelect={id => { setSelected(id); if (visible('tokens')) windows.focus('tokens'); }}
          canDrag={t => gm || (!!me?.can_move && t.owner_id === userId && !t.hidden)}
          onMove={(id, x, y) => table.commit(gm ? supabase.from('tokens').update({ x, y }).eq('id', id)
            : supabase.rpc('move_token', { token: id, new_x: x, new_y: y }))}
          onFog={revealed => table.commit(supabase.from('scenes').update({ revealed }).eq('id', scene.id))} />
          : <p className="empty">{gm ? 'Envie um mapa em Imagens e crie a primeira cena em Cenas.' : 'O narrador ainda não mostrou nenhuma cena.'}</p>}
        {minimized.length > 0 && <div className="taskbar">
          {minimized.map(id => <span key={id}>
            <button onClick={() => windows.toggle(id)}>❐ {titles[id]}</button>
            <button aria-label={`Fechar ${titles[id]}`} onClick={() => windows.patch(id, { open: false })}>✕</button>
          </span>)}
        </div>}
      </div>}
      {isMtg && minimized.length > 0 && <div className="taskbar floating">
        {minimized.map(id => <button key={id} onClick={() => windows.toggle(id)}>❐ {titles[id]}</button>)}
      </div>}
      <aside className="chat" hidden={!chatOpen}><Chat campaign={campaign} chat={chat} allowed={gm || !!me?.can_chat} profiles={profiles} /></aside>
      {Object.entries(titles).map(([id, title]) =>
        <Window key={id} id={id} title={title} windows={windows}>{content[id]()}</Window>)}
    </div>
  );
}
