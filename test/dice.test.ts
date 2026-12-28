import { describe, it, expect } from 'vitest';
import { rollDnd, rollVampire, rollHunter, rollMage, type Rng } from '../src/dice';

const seq = (sides: number, ...v: number[]): Rng => { let i = 0; return () => (v[i++] - 0.5) / sides; };

describe('dados', () => {
  it('D&D: vantagem usa o maior e se anula com desvantagem', () => {
    expect(rollDnd({ advantage: true, modifier: 3 }, seq(20, 4, 15)).total).toBe(18);
    expect(rollDnd({ advantage: true, disadvantage: true }, seq(20, 4)).mode).toBe('normal');
  });
  it('V5: par de 10 vale 4 e Fome gera crítico confuso', () => {
    const r = rollVampire({ pool: 3, hunger: 1 }, seq(10, 10, 2, 10));
    expect([r.successes, r.messyCritical]).toEqual([4, true]);
  });
  it('V5: falha bestial', () => {
    expect(rollVampire({ pool: 2, hunger: 1, difficulty: 2 }, seq(10, 7, 1)).bestialFailure).toBe(true);
  });
  it('H5: 1 no Desespero', () => {
    expect(rollHunter({ pool: 1, desperation: 1 }, seq(10, 8, 1)).mustChoose).toBe(true);
    expect(rollHunter({ pool: 1, desperation: 1 }, seq(10, 3, 1)).despair).toBe(true);
  });
  it('M20: 1 cancela sucesso, sem virar falha crítica', () => {
    const r = rollMage({ pool: 2 }, seq(10, 8, 1));
    expect([r.successes, r.botch]).toEqual([0, false]);
    expect(rollMage({ pool: 2 }, seq(10, 3, 1)).botch).toBe(true);
  });
});
