import type { System } from './supabase';

export const Logo = () => (
  <div className="logo">
    <img src="/logo.svg" alt="" width="64" height="64" />
    <h1><span>RGB Comics</span> <small>RPG</small></h1>
  </div>
);

// Emblemas originais, um por sistema.
const PATHS: Record<System, string> = {
  mtg: 'M10 13l18-5 9 31-18 5ZM28 8l10 3-7 27M17 24l8-7 4 14-8 7Z',
  dnd2024: 'M24 4 41 14v20L24 44 7 34V14ZM24 4v10m0 0 11 17H13Zm0 0L7 14m17 0 17 0M13 31 7 34m28-3 6 3M13 31l11 13 11-13',
  v5: 'M24 5C24 5 11 22 11 31a13 13 0 0 0 26 0C37 22 24 5 24 5ZM18 31a6 6 0 0 0 6 7',
  h5: 'M24 10a14 14 0 1 0 0 28 14 14 0 0 0 0-28ZM24 3v13m0 16v13M3 24h13m16 0h13',
  m20: 'M24 3 29 19 45 24 29 29 24 45 19 29 3 24 19 19ZM24 18a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z',
};
export const Emblem = ({ system }: { system: System }) => (
  <svg className="emblem" viewBox="0 0 48 48" aria-hidden="true"><path d={PATHS[system]} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" /></svg>
);
