import { rollDnd, rollVampire, rollHunter, rollMage, rollDie } from './dice';
import type { System } from './supabase';

export type Roll = ReturnType<typeof rollDnd | typeof rollVampire | typeof rollHunter | typeof rollMage | typeof rollDie> & { label?: string };
type Field = { key: string; label: string; value: number; min: number; max: number };
const f = (key: string, label: string, value: number, min = 0, max = 30): Field => ({ key, label, value, min, max });

export const FIELDS: Record<System, Field[]> = {
  dnd2024: [f('modifier', 'Modificador', 0, -20), f('dc', 'CD', 10, 1, 40)],
  v5: [f('pool', 'Parada', 5, 1), f('hunger', 'Fome', 1, 0, 5), f('difficulty', 'Dificuldade', 2, 1)],
  h5: [f('pool', 'Parada', 5, 1), f('desperation', 'Desespero', 0, 0, 5), f('difficulty', 'Dificuldade', 2, 1)],
  m20: [f('pool', 'Parada', 5, 1), f('difficulty', 'Dificuldade', 6, 2, 10)],
  mtg: [f('sides', 'Lados (2 = moeda)', 20, 2, 1000)],
};

export function roll(system: System, v: Record<string, number>, flags: Record<string, boolean>): Roll {
  switch (system) {
    case 'dnd2024': return rollDnd({ modifier: v.modifier, dc: v.dc, advantage: flags.advantage, disadvantage: flags.disadvantage });
    case 'v5': return rollVampire({ pool: v.pool, hunger: v.hunger, difficulty: v.difficulty });
    case 'h5': return rollHunter({ pool: v.pool, desperation: v.desperation, difficulty: v.difficulty });
    case 'm20': return rollMage({ pool: v.pool, difficulty: v.difficulty, specialty: flags.specialty });
    case 'mtg': return rollDie(v.sides);
  }
}

export function describe(r: Roll): string {
  return (r.label ? `${r.label}: ` : '') + result(r);
}

function result(r: Roll): string {
  const d = (a: number[]) => `[${a.join(', ')}]`;
  switch (r.system) {
    case 'dnd2024': return `d20 ${d(r.dice)} → total ${r.total}` + (r.success === undefined ? '' : r.success ? ': sucesso' : ': falha')
      + (r.natural === 20 ? ' (20 natural)' : r.natural === 1 ? ' (1 natural)' : '');
    case 'v5': return `${d(r.normal)} Fome ${d(r.hunger)} → ${r.successes} sucesso(s): `
      + (r.messyCritical ? 'crítico confuso' : r.critical ? 'crítico' : r.bestialFailure ? 'falha bestial' : r.success ? 'sucesso' : 'falha');
    case 'h5': return `${d(r.normal)} Desespero ${d(r.desperation)} → ${r.successes} sucesso(s): `
      + (r.critical ? 'crítico' : r.success ? 'sucesso' : 'falha')
      + (r.mustChoose ? ', escolha Excesso ou Desespero' : r.despair ? ', Desespero' : '');
    case 'mtg': return r.sides === 2 ? `moeda → ${r.value === 1 ? 'cara' : 'coroa'}` : `d${r.sides} → ${r.value}`;
    case 'm20': return `${d(r.dice)} dif. ${r.difficulty} → ${r.successes} sucesso(s)`
      + (r.botch ? ': falha crítica' : r.success ? '' : ': falha');
  }
}
