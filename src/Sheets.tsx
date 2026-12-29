import { useEffect, useState } from 'react';
import { supabase, type Campaign } from './supabase';
import { SHEETS, DND_SKILLS, type Block } from './sheets';
import { rollDnd, rollVampire, rollHunter, rollMage } from './dice';
import type { Roll } from './roll';

type Value = string | number | boolean;
type Character = { id: string; name: string; sheet: Record<string, Value> };

export function Sheets({ campaign, onRoll, canEdit }: { campaign: Campaign; onRoll: (r: Roll) => void; canEdit: boolean }) {
  const [picked, setPicked] = useState<{ key: string; label: string }[]>([]);
  const [difficulty, setDifficulty] = useState(campaign.system === 'm20' ? 6 : 2);
  const [mode, setMode] = useState('normal');
  const [magic, setMagic] = useState(3);
  const [specialty, setSpecialty] = useState(false);
  const [list, setList] = useState<Character[]>([]);
  const [current, setCurrent] = useState<Character | null>(null);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    supabase.from('characters').select('id,name,sheet').eq('campaign_id', campaign.id).order('name')
      .then(({ data, error }) => error ? setStatus(error.message) : setList(data));
  }, [campaign.id]);

  const leave = () => !dirty || confirm('Descartar as alterações não salvas?');
  function open(c: Character | null) { if (leave()) { setCurrent(c); setPicked([]); setDirty(false); setStatus(''); } }

  async function create() {
    if (!leave()) return;
    const { data, error } = await supabase.from('characters')
      .insert({ campaign_id: campaign.id, name: 'Novo personagem' }).select('id,name,sheet').single();
    if (error) return setStatus(error.message);
    setList(l => [...l, data]); setCurrent(data); setPicked([]); setDirty(false); setStatus('');
  }
  async function save() {
    if (!current) return;
    setStatus('Salvando…');
    const { error } = await supabase.from('characters')
      .update({ name: current.name, sheet: current.sheet }).eq('id', current.id).select('id').single();
    if (error) return setStatus(error.message);
    setList(l => l.map(c => c.id === current.id ? current : c)); setDirty(false); setStatus('Ficha salva.');
  }
  const edit = (next: Character) => { setCurrent(next); setDirty(true); setStatus(''); };
  const set = (key: string, v: Value) => current && edit({ ...current, sheet: { ...current.sheet, [key]: v } });

  const num = (key: string) => Number(current?.sheet[key] ?? 0) || 0;
  const named = (label: string) => `${current!.name} · ${label}`;

  function d20(label: string, ability: string, proficient: boolean) {
    const score = num(`Valores de atributo.${ability}`) || 10;
    const modifier = Math.floor((score - 10) / 2) + (proficient ? num('Combate.Bônus de Proficiência') : 0);
    onRoll({ ...rollDnd({ modifier, advantage: mode === 'advantage', disadvantage: mode === 'disadvantage' }),
      label: named(`${label} (${modifier >= 0 ? '+' : ''}${modifier})`) });
  }
  const toggle = (key: string, label: string) => setPicked(p => p.some(t => t.key === key)
    ? p.filter(t => t.key !== key) : [...p, { key, label }].slice(-2));
  const size = picked.reduce((sum, t) => sum + num(t.key), 0);

  function rollPool() {
    const pool = Math.max(1, size), label = named(picked.map(t => t.label).join(' + '));
    const r = campaign.system === 'v5' ? rollVampire({ pool, hunger: num('Sangue.Fome'), difficulty })
      : campaign.system === 'h5' ? rollHunter({ pool, desperation: num('Caçada.Desespero'), difficulty })
      : rollMage({ pool, difficulty, specialty });
    onRoll({ ...r, label });
  }
  function rollMagic(sphere: string) {
    const level = num(`Esferas.${sphere}`), arete = num('Poder.Arete');
    if (!level || !arete) return setStatus('Marque Arete e a Esfera antes de rolar.');
    onRoll({ ...rollMage({ pool: arete, difficulty: Math.min(10, level + magic), specialty }), label: named(`Magia de ${sphere}`) });
  }
  const die = (label: string, action: () => void) =>
    <button type="button" className="die" aria-label={`Rolar ${label}`} onClick={action}>🎲</button>;

  function field(block: Block, label: string) {
    const key = `${block.title}.${label}`, v = current!.sheet[key];
    switch (block.kind) {
      case 'dots': return (
        <div key={key} className="trait" role="group" aria-label={label}>
          {block.title === 'Esferas' ? <span>{label} {die(label, () => rollMagic(label))}</span>
            : ['Sangue', 'Caçada'].includes(block.title) ? <span>{label}</span>
            : <button type="button" className="pick" aria-pressed={picked.some(t => t.key === key)} onClick={() => toggle(key, label)}>{label}</button>}
          <span className="pips">{Array.from({ length: block.max }, (_, i) => i + 1).map(n =>
            <button key={n} type="button" aria-label={`${label} ${n}`} aria-pressed={Number(v ?? 0) >= n}
              onClick={() => set(key, v === n ? n - 1 : n)} />)}</span>
        </div>);
      case 'check': {
        const save = block.title === 'Salvaguardas', ability = save ? label : DND_SKILLS[label];
        return (
          <div key={key} className="trait">
            <label className="check"><input type="checkbox" checked={!!v} onChange={e => set(key, e.target.checked)} /> {label}</label>
            {die(label, () => d20(save ? `Salvaguarda de ${label}` : label, ability, !!v))}
          </div>);
      }
      case 'area': return (
        <label key={key}>{label}<textarea rows={4} value={String(v ?? '')} onChange={e => set(key, e.target.value)} /></label>);
      default: return (
        <div key={key} className="trait">
          <label>{label}<input type={block.kind} value={String(v ?? '')} onChange={e => set(key, e.target.value)} /></label>
          {block.title === 'Valores de atributo' && die(label, () => d20(label, label, false))}
        </div>);
    }
  }

  return (
    <section>
      <div className="row">
        {list.map(c => <button key={c.id} aria-pressed={current?.id === c.id} onClick={() => open(c)}>{c.name}</button>)}
        {canEdit && <button onClick={create}>+ Nova ficha</button>}
      </div>
      {!canEdit && <p>O dono da sala desativou a edição de fichas para você.</p>}
      {current && <>
        <label>Nome<input value={current.name} onChange={e => edit({ ...current, name: e.target.value })} /></label>
        {SHEETS[campaign.system].map(b => (
          <fieldset key={b.title} className={b.kind}><legend>{b.title}</legend>{b.fields.map(f => field(b, f))}</fieldset>
        ))}
        <div className="save">
          <div className="row">
            {campaign.system === 'dnd2024'
              ? <select aria-label="Tipo de rolagem" value={mode} onChange={e => setMode(e.target.value)}>
                  <option value="normal">Rolagem normal</option><option value="advantage">Vantagem</option><option value="disadvantage">Desvantagem</option>
                </select>
              : <>
                  <label>Dificuldade<input type="number" min={campaign.system === 'm20' ? 2 : 1} max={campaign.system === 'm20' ? 10 : 30}
                    value={difficulty} onChange={e => setDifficulty(Number(e.target.value))} /></label>
                  {campaign.system === 'm20' && <>
                    <label className="check"><input type="checkbox" checked={specialty} onChange={e => setSpecialty(e.target.checked)} /> Especialidade</label>
                    <select aria-label="Tipo de magia" value={magic} onChange={e => setMagic(Number(e.target.value))}>
                      <option value={3}>Magia coincidente</option><option value={4}>Vulgar sem testemunhas</option><option value={5}>Vulgar com testemunhas</option>
                    </select></>}
                  <button type="button" disabled={!picked.length} onClick={rollPool}>
                    {picked.length ? `Rolar ${picked.map(t => t.label).join(' + ')} (${Math.max(1, size)})` : 'Toque em até 2 características'}
                  </button>
                </>}
          </div>
          <button onClick={save} disabled={!canEdit || !dirty || !current.name.trim()}>Salvar ficha</button>
        </div>
      </>}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
