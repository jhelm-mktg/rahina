import { expect, it } from 'vitest';
import { ROSTER } from '../src/sim/data';
import { createWorld, step } from '../src/sim/engine';

// Bot duels are only a rough stand-in for people, but they catch a fighter that is clearly too strong or weak.
it.each([1, 2])('no fighter dominates bot duels at skill %i', (level) => {
  const won = ROSTER.map(() => 0), played = ROSTER.map(() => 0);
  for (let seed = 1; seed <= 700; seed++) {
    const w = createWorld({ mode: 'versus', players: [], bots: 2, level, seed: seed * 7919 });
    const [a, b] = w.fighters.map((f) => f.kind);
    if (a === b) continue;
    for (let i = 0; w.phase !== 'ko' && i < 60 * 180; i++) step(w, [], []);
    played[a]++; played[b]++;
    if (w.phase === 'ko' && w.winner >= 0) won[w.fighters[w.winner].kind]++;
  }
  const rate = ROSTER.map((r, i) => [r.name, Math.round((100 * won[i]) / played[i])] as const);
  console.log(`skill ${level}: ` + rate.map(([n, p]) => `${n} ${p}%`).join('  '));
  for (const [name, p] of rate) expect(p, name).toBeGreaterThanOrEqual(35);
  for (const [name, p] of rate) expect(p, name).toBeLessThanOrEqual(65);
}, 60000);
