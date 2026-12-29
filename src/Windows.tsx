import { useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';

export type Mode = 'dock' | 'win' | 'max';
export type Panel = { mode: Mode; open: boolean; min: boolean; x: number; y: number; z: number };

export function useWindows() {
  const [panels, setPanels] = useState<Record<string, Panel>>({});
  const top = (p: Record<string, Panel>) => Math.max(0, ...Object.values(p).map(w => w.z)) + 1;
  /** Só um painel fica sobreposto por vez; janelas convivem. */
  const patch = (id: string, change: Partial<Panel>) => setPanels(all => {
    const n = Object.keys(all).length;
    const old = all[id] ?? { mode: 'dock', open: false, min: false, x: 40 + n * 28, y: 90 + n * 28, z: 0 };
    const next = { ...old, ...change };
    const result = { ...all, [id]: next };
    if (next.mode === 'dock' && next.open && !next.min)
      for (const [key, w] of Object.entries(all)) if (key !== id && w.mode === 'dock') result[key] = { ...w, open: false };
    return result;
  });
  const focus = (id: string) => setPanels(all => all[id].z === top(all) - 1 ? all : { ...all, [id]: { ...all[id], z: top(all) } });
  /** Botão da aba: abre, restaura ou fecha. */
  function toggle(id: string) {
    const w = panels[id];
    if (w?.open && !w.min && w.mode === 'dock') return patch(id, { open: false });
    patch(id, { open: true, min: false, z: top(panels) });
  }
  return { panels, patch, focus, toggle };
}

type Props = { id: string; title: string; windows: ReturnType<typeof useWindows>; children: ReactNode };

/** Continua montado quando fechado ou minimizado, para não perder o que foi digitado. */
export function Window({ id, title, windows, children }: Props) {
  const w = windows.panels[id];
  if (!w) return null;
  function drag(e: PointerEvent) {
    if (w.mode !== 'win' || (e.target as HTMLElement).closest('button')) return;
    const dx = e.clientX - w.x, dy = e.clientY - w.y;
    const move = (m: globalThis.PointerEvent) => windows.patch(id, {
      x: Math.min(Math.max(0, m.clientX - dx), innerWidth - 120), y: Math.min(Math.max(0, m.clientY - dy), innerHeight - 60) });
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  const button = (label: string, icon: string, action: () => void) =>
    <button type="button" aria-label={`${label} ${title}`} title={label} onClick={action}>{icon}</button>;
  return (
    <section className={`win win-${w.mode}`} hidden={!w.open || w.min} aria-label={title}
      style={{ '--x': `${w.x}px`, '--y': `${w.y}px`, zIndex: 10 + w.z } as CSSProperties} onPointerDown={() => windows.focus(id)}>
      <div className="bar" onPointerDown={drag} onDoubleClick={() => windows.patch(id, { mode: w.mode === 'max' ? 'win' : 'max' })}>
        <b>{title}</b>
        <span>
          {w.mode === 'dock' ? button('Abrir em janela', '⧉', () => windows.patch(id, { mode: 'win' }))
            : button('Sobrepor na lateral', '◧', () => windows.patch(id, { mode: 'dock' }))}
          {button('Minimizar', '—', () => windows.patch(id, { min: true }))}
          {w.mode === 'max' ? button('Restaurar', '❐', () => windows.patch(id, { mode: 'win' }))
            : button('Maximizar', '□', () => windows.patch(id, { mode: 'max' }))}
          {button('Fechar', '✕', () => windows.patch(id, { open: false }))}
        </span>
      </div>
      <div className="body">{children}</div>
    </section>
  );
}
