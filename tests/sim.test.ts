import { describe, expect, it } from 'vitest';
import { ROSTER } from '../src/sim/data';
import { cloneWorld, createWorld, hashWorld, step } from '../src/sim/engine';
import { A, B, J, R, WORLD_W, WORLD_Z, type MatchConfig, type SimEvent, type World } from '../src/sim/types';

const cfg = (o: Partial<MatchConfig> = {}): MatchConfig => ({ mode: 'versus', players: [0, 1], bots: 0, level: 1, seed: 7, ...o });

function noise(seed: number) {
  let s = seed;
  let held = 0;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    if (s % 7 === 0) held = (s >> 8) & 0x7f;
    return held;
  };
}

/** Runs past the countdown, then puts player 2 right in front of player 1. */
function facing(p1: number, p2: number, gap = 45): World {
  const w = createWorld(cfg({ players: [p1, p2] }));
  while (w.phase !== 'fight') step(w, [0, 0], []);
  w.items = [];
  const [a, b] = w.fighters;
  a.x = 700; b.x = 700 + gap; a.z = b.z = 70; a.face = 1; b.face = -1;
  a.mp = b.mp = 1000;
  return w;
}

function play(w: World, frames: number, p1: (f: number) => number, p2: (f: number) => number = () => 0) {
  const ev: SimEvent[] = [];
  for (let i = 0; i < frames; i++) step(w, [p1(i), p2(i)], ev);
  return ev;
}

describe('simulation', () => {
  it('gives identical results for identical inputs', () => {
    const run = () => {
      const w = createWorld(cfg({ bots: 4 }));
      const a = noise(1), b = noise(2);
      for (let i = 0; i < 6000; i++) step(w, [a(), b()], []);
      return hashWorld(w);
    };
    expect(run()).toBe(run());
  });

  it('continues identically from a cloned state', () => {
    const w = createWorld(cfg({ bots: 3 }));
    const a = noise(5), b = noise(6);
    for (let i = 0; i < 900; i++) step(w, [a(), b()], []);
    const copy = cloneWorld(w);
    const before = hashWorld(copy);
    for (let i = 0; i < 300; i++) step(w, [i & 0x7f, 0], []);
    expect(hashWorld(copy)).toBe(before);
    for (let i = 0; i < 300; i++) step(copy, [i & 0x7f, 0], []);
    expect(hashWorld(copy)).toBe(hashWorld(w));
  });

  it('keeps everything finite and inside the arena over long random fights', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = createWorld(cfg({ players: [seed % 4, (seed + 1) % 4], bots: 5, seed, level: 2, mode: seed % 2 ? 'coop' : 'versus' }));
      const a = noise(seed), b = noise(seed + 50);
      for (let i = 0; i < 5000; i++) {
        step(w, [a(), b()], []);
        for (const f of w.fighters) {
          expect(Number.isFinite(f.x + f.y + f.z + f.vx + f.vy + f.vz + f.hp)).toBe(true);
          expect(f.x >= 0 && f.x <= WORLD_W && f.z >= 0 && f.z <= WORLD_Z && f.y >= 0).toBe(true);
          expect(f.hp).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('finishes rounds between bots', () => {
    for (const mode of ['versus', 'coop'] as const) {
      const w = createWorld(cfg({ mode, players: [2], bots: 3, level: 2 }));
      const ev: SimEvent[] = [];
      for (let i = 0; i < 60 * 120; i++) step(w, [0], ev);
      expect(ev.filter((e) => e.k === 'ko').length).toBeGreaterThan(0);
    }
  });
});

describe('combat', () => {
  it.each(ROSTER.map((r, i) => [r.name, i]))('%s lands a full attack chain that ends in a knockdown', (_n, kind) => {
    const w = facing(kind as number, (kind as number) + 1 & 3);
    const ev = play(w, 110, (i) => (i % 6 === 0 ? A : 0));
    expect(ev.filter((e) => e.k === 'hit').length).toBeGreaterThanOrEqual(2);
    expect(ev.some((e) => e.k === 'heavy')).toBe(true);
  });

  it.each(ROSTER.map((r, i) => [r.name, i]))('%s can hit with both specials', (_n, kind) => {
    const k = kind as number;
    const gap = [[190, 60], [220, 72], [260, 40], [90, 40]][k];
    for (const special of [1, 2]) {
      const w = facing(k, 0, gap[special - 1]);
      const hp = w.fighters[1].hp;
      const press = special === 1 ? B | R : B;
      const ev = play(w, 150, (i) => (i < 6 ? press : i === 6 ? press | (special === 1 ? A : J) : 0));
      expect(ev.some((e) => e.k === 's' + special)).toBe(true);
      expect(w.fighters[1].hp).toBeLessThan(hp);
    }
  });

  it('accepts specials as tapped sequences too', () => {
    const w = facing(2, 0, 300);
    const taps: Record<number, number> = { 0: B, 1: B, 5: R, 6: R, 10: A };
    const ev = play(w, 30, (i) => taps[i] ?? 0);
    expect(ev.some((e) => e.k === 's1')).toBe(true);
  });

  it('turns a second jump on landing into a fast leap that can be chained', () => {
    const run = (second: boolean) => {
      const w = facing(3, 0, 700);
      const f = w.fighters[0];
      f.x = 200;
      let leaps = 0, top = 0, prevJump = false;
      for (let i = 0; i < 130; i++) {
        // Press again shortly before touching down, like a person would.
        const again: boolean = second && !prevJump && f.y > 0 && f.y < 22 && f.vy < 0;
        const ev: SimEvent[] = [];
        step(w, [R | (i === 0 || again ? J : 0), 0], ev);
        prevJump = i === 0 || again;
        leaps += ev.filter((e) => e.k === 'leap').length;
        top = Math.max(top, Math.abs(f.vx));
      }
      return { leaps, top, x: f.x };
    };
    const single = run(false), chained = run(true);
    expect(single.leaps).toBe(0);
    expect(chained.leaps).toBeGreaterThanOrEqual(2);
    expect(chained.top).toBeGreaterThan(ROSTER[3].run);
    expect(chained.x).toBeGreaterThan(single.x + 200);
  });

  it.each(ROSTER.map((r, i) => [r.name, i]))('%s knocks an enemy down by attacking out of a leap', (_n, kind) => {
    const w = facing(kind as number, 0, 330);
    const f = w.fighters[0];
    const ev: SimEvent[] = [];
    let prev = 0;
    for (let i = 0; i < 160; i++) {
      const near = w.fighters[1].x - f.x < 130;
      let press = 0;
      if (i === 0 || (f.st === 'land' && !(prev & J))) press = J;
      else if (f.st === 'leap' && near && !(prev & A)) press = A;
      step(w, [(f.st === 'idle' && i > 4 ? 0 : R) | press, 0], ev);
      prev = press;
    }
    expect(ev.some((e) => e.k === 'leap')).toBe(true);
    expect(w.fighters[1].hp).toBeLessThan(ROSTER[0].hp);
    expect(ev.some((e) => e.k === 'heavy')).toBe(true);
  });

  it('lets a blocking fighter take no damage from the front', () => {
    const w = facing(0, 1);
    const hp = w.fighters[1].hp;
    const ev = play(w, 40, (i) => (i === 10 ? A : 0), () => B);
    expect(ev.some((e) => e.k === 'block')).toBe(true);
    expect(w.fighters[1].hp).toBe(hp);
  });

  it('lets a shot be kicked back at the shooter', () => {
    const w = facing(2, 2, 300);
    const hp = w.fighters[0].hp;
    let ev: SimEvent[] = [];
    // The defender swings on every possible timing until one connects.
    for (let t = 10; t < 60 && !ev.some((e) => e.k === 'return'); t++) {
      const v = cloneWorld(w);
      ev = play(v, 160, (i) => (i < 4 ? B | R : i === 4 ? B | R | A : 0), (i) => (i === t ? A : 0));
      if (ev.some((e) => e.k === 'return')) expect(v.fighters[0].hp).toBeLessThan(hp);
    }
    expect(ev.some((e) => e.k === 'return')).toBe(true);
  });

  it('never hurts teammates in co-op', () => {
    const w = createWorld(cfg({ mode: 'coop', bots: 1 }));
    while (w.phase !== 'fight') step(w, [0, 0], []);
    const [a, b, bot] = w.fighters;
    a.x = 300; b.x = 340; a.z = b.z = 70; a.face = 1; bot.x = 1400;
    const hp = b.hp;
    play(w, 30, (i) => (i % 6 === 0 ? A : 0));
    expect(b.hp).toBe(hp);
  });
});
