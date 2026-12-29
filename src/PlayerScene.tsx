import { useState } from 'react';
import type { Campaign } from './supabase';
import { useTable } from './table';
import { Board, type Tool } from './Board';

export function PlayerScene({ campaign, active }: { campaign: Campaign; active: boolean }) {
  const { scenes, tokens, images, error } = useTable(campaign.id, active);
  const [tool, setTool] = useState<Tool>('mover');
  const [zoom, setZoom] = useState(100);
  const scene = scenes.find(s => s.active);
  return (
    <section>
      {error && <p role="alert">{error}</p>}
      {!scene ? <p>O narrador ainda não mostrou nenhuma cena.</p> : <>
        <div className="row">
          <b>{scene.name}</b>
          <button aria-pressed={tool === 'medir'} onClick={() => setTool(tool === 'medir' ? 'mover' : 'medir')}>Régua</button>
          <label className="check">Zoom <input type="range" min={100} max={300} value={zoom} onChange={e => setZoom(Number(e.target.value))} /></label>
        </div>
        <Board scene={scene} tokens={tokens.filter(t => t.scene_id === scene.id)} images={images}
          gm={false} tool={tool} zoom={zoom} metric={campaign.system === 'dnd2024'} />
      </>}
    </section>
  );
}
