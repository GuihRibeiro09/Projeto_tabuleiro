import { useEffect, useState } from 'react';
import { supabase, type Campaign } from './supabase';
import { SHEETS, type Block } from './sheets';

type Value = string | number | boolean;
type Character = { id: string; name: string; sheet: Record<string, Value> };

export function Sheets({ campaign }: { campaign: Campaign }) {
  const [list, setList] = useState<Character[]>([]);
  const [current, setCurrent] = useState<Character | null>(null);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    supabase.from('characters').select('id,name,sheet').eq('campaign_id', campaign.id).order('name')
      .then(({ data, error }) => error ? setStatus(error.message) : setList(data));
  }, [campaign.id]);

  const leave = () => !dirty || confirm('Descartar as alterações não salvas?');
  function open(c: Character | null) { if (leave()) { setCurrent(c); setDirty(false); setStatus(''); } }

  async function create() {
    if (!leave()) return;
    const { data, error } = await supabase.from('characters')
      .insert({ campaign_id: campaign.id, name: 'Novo personagem' }).select('id,name,sheet').single();
    if (error) return setStatus(error.message);
    setList(l => [...l, data]); setCurrent(data); setDirty(false); setStatus('');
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

  function field(block: Block, label: string) {
    const key = `${block.title}.${label}`, v = current!.sheet[key];
    switch (block.kind) {
      case 'dots': return (
        <div key={key} className="trait" role="group" aria-label={label}>
          <span>{label}</span>
          <span className="pips">{Array.from({ length: block.max }, (_, i) => i + 1).map(n =>
            <button key={n} type="button" aria-label={`${label} ${n}`} aria-pressed={Number(v ?? 0) >= n}
              onClick={() => set(key, v === n ? n - 1 : n)} />)}</span>
        </div>);
      case 'check': return (
        <label key={key} className="check"><input type="checkbox" checked={!!v} onChange={e => set(key, e.target.checked)} /> {label}</label>);
      case 'area': return (
        <label key={key}>{label}<textarea rows={4} value={String(v ?? '')} onChange={e => set(key, e.target.value)} /></label>);
      default: return (
        <label key={key}>{label}<input type={block.kind} value={String(v ?? '')} onChange={e => set(key, e.target.value)} /></label>);
    }
  }

  return (
    <section>
      <div className="row">
        {list.map(c => <button key={c.id} aria-pressed={current?.id === c.id} onClick={() => open(c)}>{c.name}</button>)}
        <button onClick={create}>+ Nova ficha</button>
      </div>
      {current && <>
        <label>Nome<input value={current.name} onChange={e => edit({ ...current, name: e.target.value })} /></label>
        {SHEETS[campaign.system].map(b => (
          <fieldset key={b.title} className={b.kind}><legend>{b.title}</legend>{b.fields.map(f => field(b, f))}</fieldset>
        ))}
        <div className="save"><button onClick={save} disabled={!dirty || !current.name.trim()}>Salvar ficha</button></div>
      </>}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
