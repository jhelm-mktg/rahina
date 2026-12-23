// Shared types for the fight simulation.
// Everything in World is plain data so it can be cloned, hashed and re-simulated.

export const L = 1, R = 2, U = 4, D = 8, A = 16, J = 32, B = 64;

export const WORLD_W = 1500;
export const WORLD_Z = 150;
export const GRAVITY = 0.42;
export const MP_MAX = 1000;
export const GUARD_MAX = 40;
export const WINS_NEEDED = 3;

export type FState =
  | 'idle' | 'walk' | 'run' | 'jump' | 'leap' | 'land' | 'attack' | 'block' | 'roll'
  | 'hurt' | 'fall' | 'down' | 'getup' | 'frozen' | 'lift' | 'throw' | 'dead';

export type HitKind = 'stagger' | 'launch';
export type HitFx = 'none' | 'burn' | 'freeze';
export type ProjKind = 'stone' | 'steam' | 'crack' | 'hole' | 'ball' | 'shock' | 'blast';
export type ItemKind = 'crate' | 'gas' | 'shovel' | 'sausage' | 'coffee' | 'salmiakki';

export interface HitInfo {
  dmg: number;
  kind: HitKind;
  /** knockback along x and up */
  kx: number;
  ky: number;
  fx?: HitFx;
  stun?: number;
  unblockable?: boolean;
}

export interface HitDef extends HitInfo {
  /** first and last active frame */
  from: number;
  to: number;
  /** box relative to the fighter's feet, x pointing forward */
  x: number;
  w: number;
  y: number;
  h: number;
  /** depth tolerance */
  z: number;
}

export interface MoveDef {
  dur: number;
  hits?: HitDef[];
  cost?: number;
  /** follow-up when attack is pressed again, from this frame on */
  next?: string;
  nextFrom?: number;
  spawn?: { t: number; p: ProjKind };
  push?: { t: number; vx?: number; vy?: number }[];
  /** keep moving forward at this speed, steerable in depth */
  glide?: number;
  /** may be used while airborne */
  air?: boolean;
  /** move to switch to on touching the ground */
  land?: string;
  inv?: number;
  /** where the body can be hit during this move, if not upright: back, front, bottom, top */
  body?: [number, number, number, number];
}

export interface FighterDef {
  id: string;
  name: string;
  title: string;
  blurb: string;
  s1: string;
  s2: string;
  hp: number;
  walk: number;
  run: number;
  jump: number;
  /** half the width of the body, for getting hit */
  girth: number;
  /** distance band in which bots like to use special 1 and special 2 */
  ai: { s1: [number, number]; s2: [number, number] };
  moves: Record<string, MoveDef>;
}

export interface Fighter {
  slot: number;
  kind: number;
  team: number;
  bot: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  face: number;
  st: FState;
  t: number;
  move: string;
  hitIdx: number;
  hitMask: number;
  hp: number;
  mp: number;
  guard: number;
  stun: number;
  hits: number;
  hitsT: number;
  bounced: number;
  inv: number;
  stop: number;
  burn: number;
  held: number;
  /** frames left in which a block counts as a parry, and until a fresh block may parry again */
  parry: number;
  parryCd: number;
  /** 1 from a fast leap until standing again, so leaps cannot be chained */
  leapt: number;
  /** frames of extra hitting power left */
  pow: number;
  // input memory
  inp: number;
  prev: number;
  buf: number;
  jbuf: number;
  bbuf: number;
  seq: number;
  seqDir: number;
  seqT: number;
  cmd: number;
  cmdDir: number;
  cmdT: number;
  tapDir: number;
  tapT: number;
  runDir: number;
  // bot memory
  aiT: number;
  aiIn: number;
}

export interface Proj {
  id: number;
  k: ProjKind;
  owner: number;
  team: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  face: number;
  t: number;
  life: number;
  mask: number;
  n: number;
}

export interface Item {
  id: number;
  k: ItemKind;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  st: 'ground' | 'held' | 'thrown';
  /** who carries it, or who threw it */
  holder: number;
  team: number;
  hp: number;
  mask: number;
  t: number;
}

export interface MatchConfig {
  mode: 'versus' | 'coop';
  /** roster index per human player */
  players: number[];
  bots: number;
  level: number;
  seed: number;
}

export interface World {
  frame: number;
  rng: number;
  cfg: MatchConfig;
  phase: 'ready' | 'fight' | 'ko' | 'match';
  phaseT: number;
  round: number;
  wins: number[];
  winner: number;
  fighters: Fighter[];
  projs: Proj[];
  items: Item[];
  nid: number;
  dropT: number;
}

/** One-shot things for the renderer and audio. Never fed back into the simulation. */
export interface SimEvent {
  k: string;
  x: number;
  y: number;
  z: number;
  a: number;
  b: number;
}
