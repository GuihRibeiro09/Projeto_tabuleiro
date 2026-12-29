import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase, type Campaign } from './supabase';
import { useTable, type Scene, type Token } from './table';
import { Board, type Tool } from './Board';
import { Gallery } from './Gallery';
import { Sheets } from './Sheets';
import { FIELDS, roll, describe, type Roll } from './roll';

type Panel = 'cenas' | 'tokens' | 'turnos' | 'dados' | 'fichas' | 'notas' | 'imagens';
type Initiative = { list: { name: string; value: number }[]; turn: number };
type Send = (content: { body?: string; roll?: Roll }) => void;

const PANELS: Record<Panel, string> = { cenas: 'Cenas', tokens: 'Tokens', turnos: 'Iniciativa', dados: 'Dados secretos', fichas: 'Fichas', notas: 'Notas', imagens: 'Imagens' };
const TOOLS: Record<Tool, string> = { mover: 'Mover', revelar: 'Revelar névoa', esconder: 'Cobrir', medir: 'Régua' };

export function GmTable({ campaign, send, onClose }: { campaign: Campaign; send: Send; onClose: () => void }) {
  const { scenes, tokens, images, error, commit } = useTable(campaign.id, true);
  const [panel, setPanel] = useState<Panel>('cenas');
  const [tool, setTool] = useState<Tool>('mover');
  const [zoom, setZoom] = useState(100);
  const [sceneId, setSceneId] = useState('');
  const [selected, setSelected] = useState('');
  const scene = scenes.find(s => s.id === sceneId) ?? scenes.find(s => s.active) ?? scenes[0];
  const here = tokens.filter(t => t.scene_id === scene?.id);
  const token = here.find(t => t.id === selected);

  const patchScene = (patch: Partial<Scene>) => commit(supabase.from('scenes').update(patch).eq('id', scene.id));
  const patchToken = (id: string, patch: Partial<Token>) => commit(supabase.from('tokens').update(patch).eq('id', id));

  async function addScene(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, id = crypto.randomUUID();
    if (await commit(supabase.from('scenes').insert({ id, campaign_id: campaign.id, name: new FormData(form).get('name') }))) {
      form.reset(); setSceneId(id);
    }
  }
  async function show() {
    if (await commit(supabase.from('scenes').update({ active: false }).eq('campaign_id', campaign.id).eq('active', true)))
      await patchScene({ active: true });
  }
  async function addToken(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    if (await commit(supabase.from('tokens').insert({
      campaign_id: campaign.id, scene_id: scene.id, label: f.get('label'), color: f.get('color'),
      image_id: f.get('image') || null, hidden: f.has('hidden'),
    }))) form.reset();
  }

  return (
    <div className="vtt">
      <header className="vtt-top">
        <button onClick={onClose}>Sair</button>
        <b>Mesa do Narrador</b>
        {scene && <>
          {(Object.keys(TOOLS) as Tool[]).map(t => <button key={t} aria-pressed={tool === t}
            disabled={!scene.fog && (t === 'revelar' || t === 'esconder')} onClick={() => setTool(t)}>{TOOLS[t]}</button>)}
          <label className="check">Zoom <input type="range" min={50} max={300} value={zoom} onChange={e => setZoom(Number(e.target.value))} /></label>
        </>}
      </header>
      <div className="vtt-map">
        {scene ? <Board scene={scene} tokens={here} images={images} gm tool={tool} zoom={zoom} metric={campaign.system === 'dnd2024'}
          selected={selected} onSelect={id => { setSelected(id); setPanel('tokens'); }}
          onMove={(id, x, y) => patchToken(id, { x, y })} onFog={revealed => patchScene({ revealed })} />
          : <p>Crie a primeira cena na aba Cenas. O mapa vem da aba Imagens.</p>}
      </div>
      <aside className="vtt-side">
        <nav className="tabs">{(Object.keys(PANELS) as Panel[]).map(p =>
          <button key={p} aria-pressed={panel === p} onClick={() => setPanel(p)}>{PANELS[p]}</button>)}</nav>
        {error && <p role="alert">{error}</p>}

        <div hidden={panel !== 'cenas'}>
          {scenes.map(s => <button key={s.id} className="card" aria-pressed={s.id === scene?.id} onClick={() => setSceneId(s.id)}>
            {s.name}{s.active && ' (em exibição)'}</button>)}
          {scene && <fieldset><legend>{scene.name}</legend>
            <button onClick={show} disabled={scene.active}>Mostrar aos jogadores</button>
            {scene.active && <button onClick={() => patchScene({ active: false })}>Tirar de exibição</button>}
            <label>Mapa<select value={scene.image_id ?? ''} onChange={e => patchScene({ image_id: e.target.value || null, revealed: [] })}>
              <option value="">Sem imagem</option>
              {images.filter(i => i.kind === 'mapa').map(i => <option key={i.id} value={i.id}>{i.title}</option>)}
            </select></label>
            <label>Casas na largura<input key={scene.id} type="number" min={5} max={80} defaultValue={scene.cols}
              onBlur={e => { const cols = Math.min(80, Math.max(5, Math.round(Number(e.target.value)) || 20)); if (cols !== scene.cols) patchScene({ cols, revealed: [] }); }} /></label>
            <label className="check"><input type="checkbox" checked={scene.fog} onChange={e => { patchScene({ fog: e.target.checked }); setTool('mover'); }} /> Névoa de guerra</label>
            <button onClick={() => confirm(`Apagar a cena "${scene.name}"?`) && commit(supabase.from('scenes').delete().eq('id', scene.id))}>Apagar cena</button>
          </fieldset>}
          <form onSubmit={addScene} className="stack"><input name="name" placeholder="Nome da nova cena" required /><button>Criar cena</button></form>
        </div>

        <div hidden={panel !== 'tokens'}>
          {token && <fieldset><legend>{token.label}</legend>
            <button onClick={() => patchToken(token.id, { hidden: !token.hidden })}>{token.hidden ? 'Mostrar aos jogadores' : 'Esconder dos jogadores'}</button>
            <label>Tamanho em casas<select value={token.size} onChange={e => patchToken(token.id, { size: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6].map(n => <option key={n}>{n}</option>)}</select></label>
            <button onClick={() => commit(supabase.from('tokens').delete().eq('id', token.id))}>Remover token</button>
          </fieldset>}
          {scene ? <form onSubmit={addToken} className="stack">
            <input name="label" placeholder="Nome do token" required />
            <select name="image" aria-label="Retrato"><option value="">Sem retrato</option>
              {images.filter(i => i.kind === 'personagem').map(i => <option key={i.id} value={i.id}>{i.title}</option>)}</select>
            <label>Cor<input name="color" type="color" defaultValue="#b3121f" /></label>
            <label className="check"><input name="hidden" type="checkbox" /> Começar escondido</label>
            <button>Adicionar token</button>
          </form> : <p>Crie uma cena primeiro.</p>}
        </div>

        <div hidden={panel !== 'turnos'}><Turns campaign={campaign} send={send} /></div>
        <div hidden={panel !== 'dados'}><SecretDice campaign={campaign} send={send} /></div>
        <div hidden={panel !== 'fichas'}>{panel === 'fichas' && <Sheets campaign={campaign} onRoll={r => send({ roll: r })} />}</div>
        <div hidden={panel !== 'notas'}><Notes campaign={campaign} /></div>
        <div hidden={panel !== 'imagens'}><Gallery campaign={campaign} gm active={panel === 'imagens'} /></div>
      </aside>
    </div>
  );
}

function Turns({ campaign, send }: { campaign: Campaign; send: Send }) {
  const [state, setState] = useState<Initiative>({ list: [], turn: 0 });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    supabase.from('gm_state').select('initiative').eq('campaign_id', campaign.id).maybeSingle().then(({ data, error }) => {
      if (error) return setError(error.message);
      if (data) setState(data.initiative);
      setReady(true);
    });
  }, [campaign.id]);
  async function save(next: Initiative) {
    setState(next);
    const { error } = await supabase.from('gm_state').upsert({ campaign_id: campaign.id, initiative: next });
    setError(error?.message ?? '');
  }
  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    const list = [...state.list, { name: String(f.get('name')), value: Number(f.get('value')) }].sort((a, b) => b.value - a.value);
    const current = state.list[state.turn];
    save({ list, turn: state.turn && current ? list.indexOf(current) : 0 });
    form.reset();
  }
  function remove(i: number) {
    const list = state.list.filter((_, n) => n !== i);
    save({ list, turn: Math.max(0, Math.min(i < state.turn ? state.turn - 1 : state.turn, list.length - 1)) });
  }
  function next() {
    const turn = (state.turn + 1) % state.list.length;
    save({ ...state, turn });
  }
  return <>
    <ol>{state.list.map((c, i) => <li key={i} aria-current={i === state.turn}>
      {c.value} · {c.name} <button onClick={() => remove(i)} aria-label={`Remover ${c.name}`}>×</button></li>)}</ol>
    {state.list.length > 0 && <div className="row">
      <button onClick={next}>Próximo turno</button>
      <button onClick={() => send({ body: `É a vez de ${state.list[state.turn].name}.` })}>Anunciar no chat</button>
      <button onClick={() => save({ list: [], turn: 0 })}>Encerrar</button>
    </div>}
    <form onSubmit={add} className="stack">
      <input name="name" placeholder="Nome" required />
      <input name="value" type="number" placeholder="Iniciativa" required />
      <button disabled={!ready}>Adicionar</button>
    </form>
    {error && <p role="alert">{error}</p>}
  </>;
}

function SecretDice({ campaign, send }: { campaign: Campaign; send: Send }) {
  const [log, setLog] = useState<{ id: string; roll: Roll; shown: boolean }[]>([]);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const values = Object.fromEntries(FIELDS[campaign.system].map(f => [f.key, Number(d.get(f.key))]));
    const result = roll(campaign.system, values, { advantage: d.has('advantage'), disadvantage: d.has('disadvantage'), specialty: d.has('specialty') });
    setLog(l => [{ id: crypto.randomUUID(), roll: result, shown: false }, ...l]);
  }
  const check = (key: string, label: string) => <label key={key} className="check"><input type="checkbox" name={key} /> {label}</label>;
  return <>
    <p>Só você vê estas rolagens. Elas somem ao sair da Mesa do Narrador.</p>
    <form onSubmit={submit} className="stack">
      {FIELDS[campaign.system].map(f => <label key={f.key}>{f.label}<input type="number" name={f.key} defaultValue={f.value} min={f.min} max={f.max} required /></label>)}
      {campaign.system === 'dnd2024' && [check('advantage', 'Vantagem'), check('disadvantage', 'Desvantagem')]}
      {campaign.system === 'm20' && check('specialty', 'Especialidade')}
      <button>Rolar em segredo</button>
    </form>
    {log.map(entry => <p key={entry.id}>{describe(entry.roll)}{' '}
      <button disabled={entry.shown} onClick={() => { send({ roll: entry.roll }); setLog(l => l.map(x => x.id === entry.id ? { ...x, shown: true } : x)); }}>
        {entry.shown ? 'Revelada' : 'Revelar no chat'}</button></p>)}
  </>;
}

function Notes({ campaign }: { campaign: Campaign }) {
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState('');
  const loaded = useRef(false);
  useEffect(() => {
    supabase.from('gm_state').select('notes').eq('campaign_id', campaign.id).maybeSingle().then(({ data, error }) => {
      if (error) return setStatus(error.message);
      setNotes(data?.notes ?? ''); loaded.current = true;
    });
  }, [campaign.id]);
  async function save() {
    if (!loaded.current) return;
    const { error } = await supabase.from('gm_state').upsert({ campaign_id: campaign.id, notes });
    setStatus(error?.message ?? 'Notas salvas.');
  }
  return <>
    <label>Anotações secretas<textarea rows={14} value={notes} onChange={e => { setNotes(e.target.value); setStatus(''); }} onBlur={save} /></label>
    <button onClick={save}>Salvar notas</button>
    <p role="status">{status}</p>
  </>;
}
