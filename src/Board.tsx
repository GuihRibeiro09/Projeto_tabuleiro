import { useEffect, useState, type PointerEvent } from 'react';
import type { Scene, Token, Picture } from './table';

export type Tool = 'mover' | 'revelar' | 'esconder' | 'medir';
type Point = { x: number; y: number };

type Props = {
  scene: Scene; tokens: Token[]; images: Picture[]; gm: boolean; tool: Tool; zoom: number; metric: boolean;
  selected?: string; onSelect?: (id: string) => void;
  canDrag?: (t: Token) => boolean; onMove?: (id: string, x: number, y: number) => void; onFog?: (revealed: string[]) => void;
};

/** Mapa em unidades de casa da grade: 1 = um quadrado. */
export function Board({ scene, tokens, images, gm, tool, zoom, metric, selected, onSelect, canDrag = () => gm, onMove, onFog }: Props) {
  const map = images.find(i => i.id === scene.image_id)?.url;
  const [ratio, setRatio] = useState(1.5);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [paint, setPaint] = useState<Set<string> | null>(null);
  const [ruler, setRuler] = useState<{ a: Point; b: Point } | null>(null);

  useEffect(() => {
    setRatio(1.5);
    if (!map) return;
    const img = new Image();
    img.onload = () => setRatio(img.naturalWidth / img.naturalHeight || 1.5);
    img.src = map;
  }, [map]);
  useEffect(() => { setRuler(null); setPaint(null); }, [tool, scene.id]);

  const cols = scene.cols, height = cols / ratio, rows = Math.ceil(height);
  const revealed = paint ?? new Set(scene.revealed);

  function cell(e: PointerEvent<SVGSVGElement>): Point {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 1, Math.floor(v)));
    return { x: clamp((e.clientX - r.left) / r.width * cols, cols), y: clamp((e.clientY - r.top) / r.width * cols, rows) };
  }
  function brush(base: Set<string>, p: Point) {
    const next = new Set(base), key = `${p.x},${p.y}`;
    if (tool === 'revelar') next.add(key); else next.delete(key);
    return next;
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    const p = cell(e), id = (e.target as Element).closest('[data-token]')?.getAttribute('data-token');
    if (tool === 'medir') { e.currentTarget.setPointerCapture(e.pointerId); return setRuler({ a: p, b: p }); }
    if (tool === 'mover') {
      const t = tokens.find(t => t.id === id);
      if (!t || !canDrag(t)) return;
      onSelect?.(t.id);
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ id: t.id, x: t.x, y: t.y });
    } else if (gm) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setPaint(brush(new Set(scene.revealed), p));
    }
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const p = cell(e);
    if (ruler && tool === 'medir') setRuler({ a: ruler.a, b: p });
    else if (drag) setDrag({ id: drag.id, ...p });
    else if (paint) setPaint(brush(paint, p));
  }
  function up() {
    if (drag) {
      const t = tokens.find(t => t.id === drag.id);
      if (t && (t.x !== drag.x || t.y !== drag.y)) onMove?.(drag.id, drag.x, drag.y);
      setDrag(null);
    }
    if (paint) { onFog?.([...paint]); setPaint(null); }
  }

  const distance = ruler ? Math.max(Math.abs(ruler.a.x - ruler.b.x), Math.abs(ruler.a.y - ruler.b.y)) : 0;
  const fog: Point[] = [];
  if (scene.fog) for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!revealed.has(`${x},${y}`)) fog.push({ x, y });

  return (
    <div className="board">
      <svg viewBox={`0 0 ${cols} ${height}`} style={{ width: `${zoom}%`, touchAction: tool === 'mover' && !tokens.some(canDrag) ? 'auto' : 'none' }}
        role="img" aria-label={`Cena ${scene.name}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <rect width={cols} height={height} fill="#3a3a40" />
        {map && <image href={map} width={cols} height={height} />}
        <pattern id="grade" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="#fff6" strokeWidth=".03" /></pattern>
        <rect width={cols} height={height} fill="url(#grade)" />
        {fog.map(p => <rect key={`${p.x},${p.y}`} x={p.x} y={p.y} width="1.02" height="1.02" fill="#000" opacity={gm ? .55 : 1} />)}
        {tokens.map(t => {
          const at = drag?.id === t.id ? drag : t, r = t.size / 2, url = images.find(i => i.id === t.image_id)?.url;
          return (
            <g key={t.id} data-token={t.id} transform={`translate(${at.x} ${at.y})`} opacity={t.hidden ? .45 : 1}>
              <circle cx={r} cy={r} r={r * .92} fill={t.color} />
              {url && <image href={url} x={r * .16} y={r * .16} width={t.size - r * .32} height={t.size - r * .32}
                preserveAspectRatio="xMidYMid slice" style={{ clipPath: 'circle(50%)' }} />}
              <circle cx={r} cy={r} r={r * .92} fill="none" stroke={selected === t.id ? '#ffe066' : t.color} strokeWidth=".12" />
              <text x={r} y={t.size + .3} textAnchor="middle" fontSize=".42" fill="#fff" stroke="#000" strokeWidth=".09" paintOrder="stroke">{t.label}</text>
            </g>);
        })}
        {ruler && <g pointerEvents="none">
          <line x1={ruler.a.x + .5} y1={ruler.a.y + .5} x2={ruler.b.x + .5} y2={ruler.b.y + .5} stroke="#ffe066" strokeWidth=".12" />
          <text x={ruler.b.x + .5} y={ruler.b.y - .1} textAnchor="middle" fontSize=".8" fill="#ffe066" stroke="#000" strokeWidth=".14" paintOrder="stroke">
            {distance} {metric ? `casas (${(distance * 1.5).toLocaleString('pt-BR')} m)` : 'casas'}
          </text>
        </g>}
      </svg>
    </div>
  );
}
