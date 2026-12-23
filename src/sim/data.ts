import type { Fighter, FighterDef, HitInfo, ItemKind, MoveDef, ProjKind } from './types';

// Fighters and moves are data. Tuning the feel of the game mostly means editing this file.
// Times are in frames at 60 per second, distances in world units (a fighter is about 95 tall).

export const ROSTER: FighterDef[] = [
  {
    id: 'loyly',
    name: 'Löyly',
    title: 'Sauna stoker',
    blurb: 'Slow and sturdy. Burns people from a distance and owns the space around him.',
    s1: 'Hot stones',
    s2: 'Steam burst',
    hp: 104, walk: 2.1, run: 4.5, jump: 8.4, girth: 17,
    ai: { s1: [130, 330], s2: [0, 90] },
    moves: {
      a1: { dur: 23, next: 'a2', nextFrom: 12, hits: [{ from: 7, to: 10, x: 8, w: 69, y: 40, h: 44, z: 15, dmg: 4, kind: 'stagger', kx: 2.2, ky: 0 }] },
      a2: { dur: 25, next: 'a3', nextFrom: 13, hits: [{ from: 8, to: 11, x: 8, w: 72, y: 30, h: 46, z: 15, dmg: 5, kind: 'stagger', kx: 2.4, ky: 0 }] },
      a3: { dur: 38, push: [{ t: 8, vx: 4 }], hits: [{ from: 13, to: 17, x: 6, w: 78, y: 10, h: 86, z: 18, dmg: 10, kind: 'launch', kx: 5, ky: 6 }] },
      runatk: { dur: 38, push: [{ t: 1, vx: 7 }, { t: 9, vx: 6 }], hits: [{ from: 5, to: 18, x: -6, w: 42, y: 10, h: 68, z: 16, dmg: 10, kind: 'launch', kx: 6.4, ky: 4.6 }] },
      leapatk: { body: [-38, 40, 18, 62], dur: 44, air: true, hits: [{ from: 4, to: 28, x: -6, w: 88, y: 6, h: 48, z: 16, dmg: 9, kind: 'launch', kx: 6.6, ky: 4.4 }] },
      airatk: { body: [-38, 40, 18, 62], dur: 40, air: true, hits: [{ from: 6, to: 24, x: -8, w: 90, y: 2, h: 48, z: 16, dmg: 8, kind: 'launch', kx: 4, ky: 3.6 }] },
      s1: { dur: 36, cost: 260, spawn: { t: 14, p: 'stone' } },
      s2: { dur: 48, cost: 400, inv: 14, spawn: { t: 14, p: 'steam' } },
    },
  },
  {
    id: 'railo',
    name: 'Railo',
    title: 'Ice fisher',
    blurb: 'Long reach and dirty tricks. Freezes you solid, then takes a run-up.',
    s1: 'Ice crack',
    s2: 'Fishing hole',
    hp: 104, walk: 2.4, run: 5.0, jump: 8.7, girth: 16,
    ai: { s1: [110, 380], s2: [70, 260] },
    moves: {
      a1: { dur: 23, next: 'a2', nextFrom: 12, hits: [{ from: 7, to: 10, x: 14, w: 79, y: 40, h: 26, z: 15, dmg: 5, kind: 'stagger', kx: 2.6, ky: 0 }] },
      a2: { dur: 24, next: 'a3', nextFrom: 13, hits: [{ from: 8, to: 11, x: 14, w: 78, y: 18, h: 42, z: 15, dmg: 5, kind: 'stagger', kx: 2.6, ky: 0 }] },
      a3: { dur: 40, push: [{ t: 9, vx: 3 }], hits: [{ from: 14, to: 18, x: 0, w: 93, y: 14, h: 76, z: 20, dmg: 10, kind: 'launch', kx: 5.6, ky: 5.2 }] },
      runatk: { body: [-46, 14, 0, 62], dur: 42, push: [{ t: 1, vx: 8 }, { t: 8, vx: 7.4 }, { t: 15, vx: 6 }], hits: [{ from: 4, to: 24, x: -4, w: 57, y: 0, h: 34, z: 16, dmg: 8, kind: 'launch', kx: 3, ky: 5.4 }] },
      leapatk: { dur: 44, air: true, hits: [{ from: 5, to: 24, x: 6, w: 78, y: 4, h: 46, z: 16, dmg: 8, kind: 'launch', kx: 6, ky: 4 }] },
      airatk: { dur: 40, air: true, hits: [{ from: 7, to: 22, x: 4, w: 80, y: -4, h: 50, z: 16, dmg: 7, kind: 'stagger', kx: 3, ky: 0, stun: 26 }] },
      s1: { dur: 40, cost: 330, spawn: { t: 16, p: 'crack' } },
      s2: { dur: 34, cost: 280, spawn: { t: 14, p: 'hole' } },
    },
  },
  {
    id: 'kaarre',
    name: 'Kaarre',
    title: 'Backyard striker',
    blurb: 'Quick and fragile. Bends shots around corners, and any shot can be kicked back.',
    s1: 'Curving shot',
    s2: 'Bicycle kick',
    hp: 94, walk: 2.8, run: 5.9, jump: 9.3, girth: 13,
    ai: { s1: [140, 520], s2: [20, 80] },
    moves: {
      a1: { dur: 19, next: 'a2', nextFrom: 10, hits: [{ from: 5, to: 8, x: 8, w: 58, y: 26, h: 34, z: 15, dmg: 5, kind: 'stagger', kx: 2.2, ky: 0 }] },
      a2: { dur: 20, next: 'a3', nextFrom: 11, hits: [{ from: 6, to: 9, x: 8, w: 56, y: 36, h: 36, z: 15, dmg: 5, kind: 'stagger', kx: 2.2, ky: 0 }] },
      a3: { dur: 34, push: [{ t: 5, vx: 4 }], hits: [{ from: 10, to: 14, x: 4, w: 61, y: 36, h: 54, z: 18, dmg: 9, kind: 'launch', kx: 6.4, ky: 5 }] },
      runatk: { body: [-46, 12, 0, 56], dur: 36, push: [{ t: 1, vx: 8.6 }, { t: 9, vx: 7 }], hits: [{ from: 4, to: 20, x: 0, w: 56, y: 0, h: 30, z: 16, dmg: 8, kind: 'launch', kx: 3.4, ky: 5.8 }] },
      leapatk: { dur: 44, air: true, hits: [{ from: 4, to: 24, x: 0, w: 61, y: 8, h: 42, z: 16, dmg: 9, kind: 'launch', kx: 6.6, ky: 4 }] },
      airatk: { dur: 40, air: true, hits: [{ from: 5, to: 22, x: 0, w: 61, y: 4, h: 40, z: 16, dmg: 7, kind: 'launch', kx: 5, ky: 3 }] },
      s1: { dur: 30, cost: 220, spawn: { t: 11, p: 'ball' } },
      s2: { dur: 60, cost: 260, air: true, inv: 8, push: [{ t: 3, vx: 2.6, vy: 8.2 }], hits: [{ from: 6, to: 22, x: -22, w: 70, y: 20, h: 76, z: 18, dmg: 14, kind: 'launch', kx: 3.6, ky: 9 }] },
    },
  },
  {
    id: 'tanhu',
    name: 'Tanhu',
    title: 'Folk dancer',
    blurb: 'Lives in your face. Long combos, a travelling spin and a stomp that clears the floor.',
    s1: 'Whirl',
    s2: 'Floor stomp',
    hp: 100, walk: 2.6, run: 5.5, jump: 9.1, girth: 14,
    ai: { s1: [50, 200], s2: [0, 130] },
    moves: {
      a1: { dur: 17, next: 'a2', nextFrom: 9, hits: [{ from: 4, to: 7, x: 6, w: 56, y: 46, h: 30, z: 15, dmg: 3, kind: 'stagger', kx: 2, ky: 0 }] },
      a2: { dur: 17, next: 'a3', nextFrom: 9, hits: [{ from: 4, to: 7, x: 6, w: 56, y: 40, h: 30, z: 15, dmg: 3, kind: 'stagger', kx: 2, ky: 0 }] },
      a3: { dur: 20, next: 'a4', nextFrom: 11, push: [{ t: 2, vx: 3.4 }], hits: [{ from: 6, to: 9, x: 6, w: 54, y: 24, h: 40, z: 15, dmg: 4, kind: 'stagger', kx: 2.4, ky: 0 }] },
      a4: { dur: 34, push: [{ t: 4, vx: 3.6 }], hits: [{ from: 9, to: 13, x: 0, w: 60, y: 20, h: 76, z: 18, dmg: 8, kind: 'launch', kx: 4, ky: 7.4 }] },
      runatk: { dur: 50, air: true, push: [{ t: 2, vx: 7.4, vy: 5 }], hits: [{ from: 5, to: 26, x: 0, w: 58, y: 10, h: 44, z: 16, dmg: 9, kind: 'launch', kx: 6, ky: 4.4 }] },
      leapatk: { dur: 44, air: true, hits: [{ from: 4, to: 24, x: 0, w: 60, y: 6, h: 46, z: 16, dmg: 9, kind: 'launch', kx: 5.6, ky: 4.8 }] },
      airatk: { dur: 40, air: true, hits: [{ from: 5, to: 20, x: -4, w: 61, y: -6, h: 50, z: 16, dmg: 7, kind: 'stagger', kx: 3, ky: 0, stun: 28 }] },
      s1: {
        dur: 60, cost: 280, glide: 4.4,
        hits: [
          { from: 6, to: 14, x: -46, w: 92, y: 16, h: 66, z: 20, dmg: 4, kind: 'stagger', kx: 4.6, ky: 0, stun: 20 },
          { from: 16, to: 24, x: -46, w: 92, y: 16, h: 66, z: 20, dmg: 4, kind: 'stagger', kx: 4.6, ky: 0, stun: 20 },
          { from: 26, to: 34, x: -46, w: 92, y: 16, h: 66, z: 20, dmg: 4, kind: 'stagger', kx: 4.6, ky: 0, stun: 20 },
          { from: 38, to: 46, x: -46, w: 92, y: 16, h: 72, z: 20, dmg: 7, kind: 'launch', kx: 6, ky: 6.4 },
        ],
      },
      s2: { dur: 70, cost: 360, air: true, land: 'stomp', inv: 10, push: [{ t: 2, vx: 2, vy: 7.4 }, { t: 18, vx: 1, vy: -13 }], hits: [{ from: 18, to: 60, x: -22, w: 44, y: -10, h: 40, z: 16, dmg: 6, kind: 'stagger', kx: 1, ky: 0, stun: 20 }] },
      stomp: { dur: 24, spawn: { t: 1, p: 'shock' } },
    },
  },
];

/** Moves everyone has. */
export const SHARED: Record<string, MoveDef> = {
  swing: { dur: 34, hits: [{ from: 10, to: 14, x: 6, w: 95, y: 8, h: 78, z: 18, dmg: 9, kind: 'launch', kx: 6, ky: 4.8 }] },
};
export const moveOf = (f: Fighter): MoveDef => ROSTER[f.kind].moves[f.move] ?? SHARED[f.move];

export interface ItemDef extends HitInfo {
  /** heavy: carried overhead and thrown. weapon: swung in one hand. food: used on the spot */
  use: 'heavy' | 'weapon' | 'food';
  hp: number;
  /** half width and height, for hitting it and for being hit by it */
  w: number;
  h: number;
  /** throwing speed */
  vx: number;
  vy: number;
  /** how often it drops from the sky, and out of a broken crate */
  drop: number;
  inside: number;
}

const FOOD = { use: 'food', hp: 1, w: 12, h: 18, vx: 0, vy: 0, dmg: 0, kind: 'stagger', kx: 0, ky: 0 } as const;
export const ITEM: Record<ItemKind, ItemDef> = {
  crate: { use: 'heavy', hp: 3, w: 20, h: 38, vx: 9, vy: 2.6, drop: 30, inside: 0, dmg: 12, kind: 'launch', kx: 5, ky: 4.6 },
  gas: { use: 'heavy', hp: 2, w: 14, h: 36, vx: 8.4, vy: 3.2, drop: 20, inside: 0, dmg: 4, kind: 'stagger', kx: 2, ky: 0 },
  shovel: { use: 'weapon', hp: 7, w: 24, h: 14, vx: 11, vy: 1.8, drop: 22, inside: 0, dmg: 10, kind: 'launch', kx: 5, ky: 4.2 },
  sausage: { ...FOOD, drop: 10, inside: 40 },
  coffee: { ...FOOD, drop: 10, inside: 35 },
  salmiakki: { ...FOOD, drop: 8, inside: 25 },
};

export interface ProjDef extends HitInfo {
  /** half width, height and depth tolerance */
  w: number;
  h: number;
  z: number;
  life: number;
  /** frames before it can hit */
  arm: number;
  /** pushes outward from its centre instead of along its travel */
  radial?: boolean;
  /** disappears after the first hit */
  once?: boolean;
  /** only touches fighters standing on the ground */
  low?: boolean;
}

export const PROJ: Record<ProjKind, ProjDef> = {
  stone: { w: 13, h: 24, z: 14, life: 110, arm: 0, once: true, dmg: 5, kind: 'launch', kx: 3.4, ky: 4.4, fx: 'burn' },
  steam: { w: 84, h: 112, z: 38, life: 50, arm: 5, radial: true, dmg: 10, kind: 'launch', kx: 5.6, ky: 5.6, fx: 'burn' },
  crack: { w: 17, h: 26, z: 14, life: 74, arm: 0, low: true, dmg: 8, kind: 'stagger', kx: 0, ky: 0, fx: 'freeze' },
  hole: { w: 30, h: 10, z: 14, life: 660, arm: 32, low: true, once: true, radial: true, unblockable: true, dmg: 11, kind: 'launch', kx: 1.6, ky: 9.4 },
  ball: { w: 15, h: 30, z: 15, life: 170, arm: 0, once: true, dmg: 11, kind: 'launch', kx: 5.4, ky: 3.8 },
  shock: { w: 0, h: 14, z: 0, life: 16, arm: 0, low: true, radial: true, dmg: 11, kind: 'launch', kx: 4.6, ky: 6.4 },
  blast: { w: 74, h: 120, z: 40, life: 16, arm: 1, radial: true, dmg: 16, kind: 'launch', kx: 6.4, ky: 7, fx: 'burn' },
};

/** The stomp's ring grows over time, everything else has a fixed width. */
export const projHalfWidth = (k: ProjKind, t: number): number => (k === 'shock' ? 24 + t * 8.5 : PROJ[k].w);
/** Depth reach. The stomp's ring is a circle seen at an angle, so it reaches less far in depth. */
export const projDepth = (k: ProjKind, t: number): number => (k === 'shock' ? projHalfWidth(k, t) * 0.38 : PROJ[k].z);
