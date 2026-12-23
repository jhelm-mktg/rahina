import { describe, expect, it } from 'vitest';
import { ITEM, ROSTER } from '../src/sim/data';
import { cloneWorld, createWorld, hashWorld, step } from '../src/sim/engine';
import { A, B, J, L, R, WORLD_W, WORLD_Z, type ItemKind, type MatchConfig, type SimEvent, type World } from '../src/sim/types';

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

  it.each(ROSTER.map((r, i) => [r.name, i]))('%s gets one fast leap per jump, and running stays the quickest way across', (_n, kind) => {
    const f0 = (jumping: boolean) => {
      const w = facing(kind as number, 0, 700);
      const f = w.fighters[0];
      f.x = 100;
      w.fighters[1].z = 0;
      f.z = 140;
      const order: string[] = [];
      let top = 0;
      for (let i = 0; i < 200; i++) {
        const ev: SimEvent[] = [];
        // Jumping: hammer Jump the whole way. Otherwise: double tap and run.
        step(w, [R * (jumping || i !== 1 ? 1 : 0) | (jumping && i % 5 === 0 ? J : 0), 0], ev);
        for (const e of ev) if (e.k === 'jump' || e.k === 'leap') order.push(e.k);
        top = Math.max(top, Math.abs(f.vx));
      }
      return { order, top, x: f.x };
    };
    const hop = f0(true), run = f0(false);
    expect(hop.order.slice(0, 4)).toEqual(['jump', 'leap', 'jump', 'leap']);
    expect(hop.top).toBeGreaterThan(ROSTER[kind as number].run);
    expect(run.x).toBeGreaterThan(hop.x);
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

  /** Player 1 attacks once; player 2 presses Block so many frames before it lands. */
  function blockAt(p1: number, p2: number, early: number, p2more: (f: number) => number = () => 0) {
    const probe = facing(p1, p2);
    let lands = -1;
    for (let i = 0; i < 40 && lands < 0; i++) {
      const ev: SimEvent[] = [];
      step(probe, [i === 0 ? A : 0, 0], ev);
      if (ev.some((e) => e.k === 'hit')) lands = i;
    }
    const w = facing(p1, p2);
    const wait = 30;
    const ev = play(w, wait + lands + 1, (i) => (i === wait ? A : 0), (i) => (i >= wait + lands - early ? B : p2more(i)));
    return { w, ev };
  }

  it.each(ROSTER.map((r, i) => [r.name, i]))('%s can parry a punch and land a full counter', (_n, kind) => {
    const { w, ev } = blockAt(0, kind as number, 5);
    const [att, def] = w.fighters;
    expect(ev.some((e) => e.k === 'parry')).toBe(true);
    expect(def.hp).toBe(ROSTER[kind as number].hp);
    const counter = play(w, 90, () => 0, (i) => (i % 6 === 1 ? A : i > 1 ? L : 0));
    expect(counter.filter((e) => e.k === 'hit').length).toBeGreaterThanOrEqual(2);
    expect(att.hp).toBeLessThan(ROSTER[0].hp - 8);
  });

  it('gives a parry only to a fresh, well-timed press', () => {
    expect(blockAt(0, 1, 9).ev.some((e) => e.k === 'parry')).toBe(true);
    expect(blockAt(0, 1, 14).ev.some((e) => e.k === 'parry')).toBe(false);
    // Tapping Block over and over is not good timing.
    let lucky = 0;
    for (let beat = 5; beat < 12; beat++) lucky += +blockAt(0, 1, 0, (i) => (i % beat < 3 ? B : 0)).ev.some((e) => e.k === 'parry');
    expect(lucky).toBe(0);
  });

  it('sends a parried shot back at the shooter', () => {
    const w = facing(2, 1, 300);
    let done = false;
    for (let t = 15; t < 70 && !done; t++) {
      const v = cloneWorld(w);
      const ev = play(v, 160, (i) => (i < 4 ? B | R : i === 4 ? B | R | A : 0), (i) => (i >= t && i < t + 20 ? B : 0));
      if (!ev.some((e) => e.k === 'parry')) continue;
      done = true;
      expect(v.fighters[1].hp).toBe(ROSTER[1].hp);
      expect(v.fighters[0].hp).toBeLessThan(ROSTER[2].hp);
    }
    expect(done).toBe(true);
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

describe('things on the ground', () => {
  const put = (w: World, k: ItemKind, x: number) =>
    void w.items.push({ id: w.nid++, k, x, y: 0, z: 70, vx: 0, vy: 0, vz: 0, st: 'ground', holder: -1, team: -1, hp: ITEM[k].hp, mask: 0, t: 0 });

  it('drops every kind sooner or later', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const w = createWorld(cfg({ seed: seed * 101, players: [], bots: 4, mode: 'versus' }));
      for (let i = 0; i < 60 * 60; i++) { step(w, [], []); for (const it of w.items) seen.add(it.k); }
    }
    expect([...seen].sort()).toEqual(Object.keys(ITEM).sort());
  });

  it('food heals, fills energy or adds power', () => {
    const eat = (k: ItemKind) => {
      const w = facing(0, 1, 500);
      w.fighters[0].hp = 40; w.fighters[0].mp = 0;
      put(w, k, 710);
      play(w, 5, (i) => (i === 1 ? A : 0));
      expect(w.items.length).toBe(0);
      return w.fighters[0];
    };
    expect(eat('sausage').hp).toBe(70);
    expect(eat('coffee').mp).toBeGreaterThanOrEqual(500);
    expect(eat('salmiakki').pow).toBeGreaterThan(400);
  });

  it('salmiakki makes hits hurt more', () => {
    const w = facing(0, 1), strong = facing(0, 1);
    strong.fighters[0].pow = 300;
    for (const v of [w, strong]) play(v, 20, (i) => (i === 0 ? A : 0));
    expect(strong.fighters[1].hp).toBeLessThan(w.fighters[1].hp);
  });

  it('a gas bottle explodes when thrown and hurts everyone near, the thrower too', () => {
    const w = facing(0, 1, 200);
    put(w, 'gas', 710);
    const ev = play(w, 90, (i) => (i === 1 || i === 30 ? A : 0));
    expect(ev.some((e) => e.k === 'spawn_blast')).toBe(true);
    expect(w.fighters[1].hp).toBeLessThan(ROSTER[1].hp - 10);
    expect(w.fighters[0].hp).toBe(ROSTER[0].hp);
    const own = facing(0, 1, 600);
    put(own, 'gas', 755);
    own.items[0].hp = 1;
    play(own, 60, (i) => (i % 25 === 1 ? A : 0));
    expect(own.fighters[0].hp).toBeLessThan(ROSTER[0].hp);
  });

  it('a shovel swings, leaves the rest of the controls free, can be thrown and wears out', () => {
    const w = facing(3, 1, 500);
    put(w, 'shovel', 710);
    play(w, 25, (i) => (i === 1 ? A : 0));
    const f = w.fighters[0];
    expect(f.held).not.toBe(0);
    play(w, 3, (i) => (i === 0 ? J : 0));
    expect(f.st).toBe('jump');
    play(w, 70, () => 0);
    w.fighters[1].x = f.x + 80;
    const swing = play(w, 20, (i) => (i === 0 ? A : 0));
    expect(swing.some((e) => e.k === 'heavy')).toBe(true);
    w.items[0].hp = 1;
    play(w, 130, () => 0);
    w.fighters[1].x = f.x + 80; w.fighters[1].inv = 0;
    play(w, 30, (i) => (i === 0 ? A : 0));
    expect(w.items.length).toBe(0);
    expect(f.held).toBe(0);

    const t = facing(3, 1, 260);
    put(t, 'shovel', 710);
    play(t, 25, (i) => (i === 1 ? A : 0));
    const ev = play(t, 70, (i) => (i === 0 ? J : i === 6 ? A : 0));
    expect(ev.some((e) => e.k === 'throw')).toBe(true);
    expect(t.fighters[1].hp).toBeLessThan(ROSTER[1].hp);
  });
});
