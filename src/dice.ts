export type Rng = () => number; // [0, 1)

const defaultRng: Rng = () => {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return b[0] / 2 ** 32;
};

const die = (sides: number, rng: Rng) => Math.floor(rng() * sides) + 1;
const pool = (n: number, rng: Rng) => Array.from({ length: n }, () => die(10, rng));
const count = (dice: number[], f: (d: number) => boolean) => dice.filter(f).length;

/** D&D 2024: teste de d20. Vantagem e desvantagem juntas se anulam. */
export function rollDnd(
  o: { modifier?: number; advantage?: boolean; disadvantage?: boolean; dc?: number },
  rng = defaultRng,
) {
  const mode = !!o.advantage === !!o.disadvantage ? 'normal' : o.advantage ? 'advantage' : 'disadvantage';
  const dice = mode === 'normal' ? [die(20, rng)] : [die(20, rng), die(20, rng)];
  const natural = mode === 'disadvantage' ? Math.min(...dice) : Math.max(...dice);
  const total = natural + (o.modifier ?? 0);
  // 20 e 1 naturais só decidem o resultado em ataques; a interface trata isso.
  return { system: 'dnd2024' as const, mode, dice, natural, total,
    success: o.dc === undefined ? undefined : total >= o.dc };
}

/** Sucessos no V5 e no H5: 6+ vale 1; cada par de 10 vale 4. */
function fifthSuccesses(dice: number[]) {
  const tens = count(dice, d => d === 10);
  return { successes: count(dice, d => d >= 6) + Math.floor(tens / 2) * 2, tens };
}

/** Vampiro V5: dados de Fome substituem dados da parada. */
export function rollVampire(o: { pool: number; hunger: number; difficulty?: number }, rng = defaultRng) {
  const h = Math.min(o.hunger, o.pool);
  const normal = pool(o.pool - h, rng);
  const hunger = pool(h, rng);
  const { successes, tens } = fifthSuccesses([...normal, ...hunger]);
  const success = successes >= (o.difficulty ?? 1);
  const critical = success && tens >= 2;
  return { system: 'v5' as const, normal, hunger, successes, success, critical,
    messyCritical: critical && hunger.includes(10),
    bestialFailure: !success && hunger.includes(1) };
}

/** Caçador 5ª ed.: dados de Desespero são somados à parada. */
export function rollHunter(o: { pool: number; desperation: number; difficulty?: number }, rng = defaultRng) {
  const normal = pool(o.pool, rng);
  const desperation = pool(o.desperation, rng);
  const { successes, tens } = fifthSuccesses([...normal, ...desperation]);
  const success = successes >= (o.difficulty ?? 1);
  const one = desperation.includes(1);
  return { system: 'h5' as const, normal, desperation, successes, success,
    critical: success && tens >= 2,
    mustChoose: success && one,  // Excesso ou Desespero
    despair: !success && one };
}

/** Mago M20: 1 cancela sucesso; falha crítica só se nenhum dado teve sucesso. */
export function rollMage(o: { pool: number; difficulty?: number; specialty?: boolean }, rng = defaultRng) {
  const difficulty = o.difficulty ?? 6;
  const dice = pool(o.pool, rng);
  const hits = count(dice, d => d >= difficulty);
  const bonus = o.specialty ? count(dice, d => d === 10) : 0;
  const ones = count(dice, d => d === 1);
  const successes = Math.max(0, hits + bonus - ones);
  return { system: 'm20' as const, dice, difficulty, successes,
    success: successes > 0, botch: hits === 0 && ones > 0 };
}

/** Dado simples (moeda = 2 lados), usado no Commander. */
export function rollDie(sides: number, rng = defaultRng) {
  return { system: 'mtg' as const, sides, value: die(sides, rng) };
}
