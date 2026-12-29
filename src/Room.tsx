import { useEffect, useState } from 'react';
import { supabase, SYSTEMS, type Campaign } from './supabase';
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

export function Room({ campaign, name, onBack }: { campaign: Campaign; name: string; onBack: () => void }) {
  const [gm, setGm] = useState(false);
  const [tool, setTool] = useState<Tool>('mover');
  const [zoom, setZoom] = useState(100);
  const [sceneId, setSceneId] = useState('');
  const [selected, setSelected] = useState('');
  const [chatOpen, setChatOpen] = useState(true);
  const table = useTable(campaign.id, true);
  const chat = useChat(campaign, name);
  const windows = useWindows();
  const active = table.scenes.find(s => s.active);
  const scene = gm ? table.scenes.find(s => s.id === sceneId) ?? active ?? table.scenes[0] : active;
  const titles: Record<string, string> = gm ? { ...PLAYER_PANELS, ...GM_PANELS } : PLAYER_PANELS;
  const visible = (id: string) => !!windows.panels[id]?.open && !windows.panels[id].min;

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      const me = await supabase.from('members').select('role')
        .eq('campaign_id', campaign.id).eq('user_id', data.user?.id).maybeSingle();
      setGm(me.data?.role === 'gm');
    });
  }, [campaign.id]);
  useEffect(() => {
    document.documentElement.dataset.system = campaign.system;
    return () => { delete document.documentElement.dataset.system; };
  }, [campaign.system]);

  const content: Record<string, () => React.ReactNode> = {
    fichas: () => <Sheets campaign={campaign} onRoll={r => chat.send({ roll: r })} />,
    imagens: () => <Gallery campaign={campaign} gm={gm} active={visible('imagens')} onChange={table.reload} />,
    cenas: () => <ScenesPanel campaign={campaign} table={table} scene={scene} onPick={setSceneId} onMode={() => setTool('mover')} />,
    tokens: () => <TokensPanel campaign={campaign} table={table} scene={scene} selected={selected} />,
    turnos: () => <Turns campaign={campaign} send={chat.send} />,
    dados: () => <SecretDice campaign={campaign} send={chat.send} />,
    notas: () => <Notes campaign={campaign} />,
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
          onMove={(id, x, y) => table.commit(supabase.from('tokens').update({ x, y }).eq('id', id))}
          onFog={revealed => table.commit(supabase.from('scenes').update({ revealed }).eq('id', scene.id))} />
          : <p className="empty">{gm ? 'Envie um mapa em Imagens e crie a primeira cena em Cenas.' : 'O narrador ainda não mostrou nenhuma cena.'}</p>}
        {minimized.length > 0 && <div className="taskbar">
          {minimized.map(id => <span key={id}>
            <button onClick={() => windows.toggle(id)}>❐ {titles[id]}</button>
            <button aria-label={`Fechar ${titles[id]}`} onClick={() => windows.patch(id, { open: false })}>✕</button>
          </span>)}
        </div>}
      </div>
      <aside className="chat" hidden={!chatOpen}><Chat campaign={campaign} chat={chat} /></aside>
      {Object.entries(titles).map(([id, title]) =>
        <Window key={id} id={id} title={title} windows={windows}>{content[id]()}</Window>)}
    </div>
  );
}
