import { ITEM, PROJ, ROSTER, moveOf, projDepth, projHalfWidth } from './data';
import {
  A, B, D, GRAVITY, GUARD_MAX, J, L, MP_MAX, R, U, WINS_NEEDED, WORLD_W, WORLD_Z,
  type Fighter, type HitDef, type HitInfo, type Item, type ItemKind, type MatchConfig, type Proj, type ProjKind,
  type SimEvent, type World,
} from './types';

// RULES FOR THIS FILE: it must give bit-identical results on every computer.
// Only + - * / and Math.min/max/abs/floor/imul are allowed. No Math.random, no Date, no Math.sin/pow.

type Out = SimEvent[];

/** A block pressed at most this many frames before the hit is a parry. */
const PARRY = 10;
/** After blocking, wait this long before a new block can parry, so mashing Block does not work. */
const PARRY_WAIT = 30;
const POWER_TIME = 480;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function rand(s: World): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function emit(out: Out, k: string, o: { x: number; y: number; z: number }, a = -1, b = -1) {
  out.push({ k, x: o.x, y: o.y, z: o.z, a, b });
}

// ---------------------------------------------------------------- setup

export function createWorld(cfg: MatchConfig): World {
  const s: World = {
    frame: 0, rng: cfg.seed | 0, cfg, phase: 'ready', phaseT: 0, round: 1,
    wins: [0, 0, 0, 0, 0, 0, 0, 0], winner: -1, fighters: [], projs: [], items: [], nid: 1, dropT: 420,
  };
  startRound(s);
  return s;
}

export function cloneWorld(s: World): World {
  return {
    ...s,
    wins: s.wins.slice(),
    fighters: s.fighters.map((f) => ({ ...f })),
    projs: s.projs.map((p) => ({ ...p })),
    items: s.items.map((i) => ({ ...i })),
  };
}

function makeFighter(slot: number, kind: number, team: number, bot: boolean, x: number, z: number): Fighter {
  return {
    slot, kind, team, bot, x, y: 0, z, vx: 0, vy: 0, vz: 0, face: x < WORLD_W / 2 ? 1 : -1,
    st: 'idle', t: 0, move: '', hitIdx: -1, hitMask: 0,
    hp: ROSTER[kind].hp, mp: 500, guard: GUARD_MAX, stun: 0, hits: 0, hitsT: 0, bounced: 0, inv: 0, stop: 0, burn: 0, held: 0,
    parry: 0, parryCd: 0, leapt: 0, pow: 0,
    inp: 0, prev: 0, buf: 0, jbuf: 0, bbuf: 0, seq: 0, seqDir: 0, seqT: 0, cmd: 0, cmdDir: 0, cmdT: 0,
    tapDir: 0, tapT: 0, runDir: 0, aiT: 0, aiIn: 0,
  };
}

function startRound(s: World) {
  const { cfg } = s;
  const humans = cfg.players.length;
  const coop = cfg.mode === 'coop';
  const bots = Math.min(8 - humans, coop ? Math.max(1, cfg.bots) + s.round - 1 : cfg.bots);
  const total = humans + bots;
  s.phase = 'ready';
  s.phaseT = 0;
  s.winner = -1;
  s.projs = [];
  s.items = [];
  s.dropT = 420;
  s.fighters = [];
  for (let i = 0; i < total; i++) {
    const human = i < humans;
    const kind = human ? cfg.players[i] : Math.floor(rand(s) * ROSTER.length);
    const team = coop ? (human ? 0 : 1) : i;
    let x: number;
    let z: number;
    if (coop) {
      x = human ? WORLD_W / 2 - 200 - i * 70 : WORLD_W / 2 + 190 + (i - humans) * 62;
      z = 40 + ((i * 47) % 80);
    } else if (total <= 2) {
      x = WORLD_W / 2 + (i === 0 ? -170 : 170);
      z = WORLD_Z / 2;
    } else {
      x = WORLD_W / 2 - 360 + (720 * i) / (total - 1);
      z = i % 2 === 0 ? 45 : 105;
    }
    s.fighters.push(makeFighter(i, kind, team, !human, x, z));
  }
  // The same thing on both sides, so nobody starts with an advantage.
  const roll = rand(s);
  const first: ItemKind = roll < 0.5 ? 'crate' : roll < 0.75 ? 'shovel' : 'gas';
  const z = 30 + rand(s) * 90;
  for (const side of [-330, 330]) addItem(s, first, WORLD_W / 2 + side, z, 0);
}

function addItem(s: World, k: ItemKind, x: number, z: number, y: number, vy = 0) {
  s.items.push({ id: s.nid++, k, x, y, z, vx: 0, vy, vz: 0, st: 'ground', holder: -1, team: -1, hp: ITEM[k].hp, mask: 0, t: 0 });
}

const KINDS: ItemKind[] = ['crate', 'gas', 'shovel', 'sausage', 'coffee', 'salmiakki'];

function pickKind(s: World, by: 'drop' | 'inside'): ItemKind {
  let total = 0;
  for (const k of KINDS) total += ITEM[k][by];
  let roll = rand(s) * total;
  for (const k of KINDS) if ((roll -= ITEM[k][by]) < 0) return k;
  return 'crate';
}

// ---------------------------------------------------------------- main step

export function step(s: World, inputs: readonly number[], out: Out): void {
  s.frame++;
  s.phaseT++;

  for (const f of s.fighters) {
    let inp = 0;
    if (f.bot) inp = s.phase === 'fight' ? think(s, f) : 0;
    else if (s.phase === 'fight' || s.phase === 'ko') inp = (inputs[f.slot] ?? 0) & 0x7f;
    readInput(f, inp);
    if (f.stop > 0) {
      f.stop--;
      continue;
    }
    act(s, f, out);
    move(s, f, out);
  }
  separate(s);
  stepProjs(s, out);
  stepItems(s, out);
  resolveAttacks(s, out);
  resolveProjs(s, out);
  resolveThrown(s, out);
  stepPhase(s, inputs, out);
}

function stepPhase(s: World, inputs: readonly number[], out: Out) {
  const centre = { x: WORLD_W / 2, y: 0, z: 0 };
  if (s.phase === 'ready') {
    if (s.phaseT >= 100) {
      s.phase = 'fight';
      s.phaseT = 0;
      emit(out, 'go', centre);
    }
    return;
  }
  if (s.phase === 'fight') {
    if (--s.dropT <= 0) {
      s.dropT = 450;
      const k = pickKind(s, 'drop');
      let gear = 0;
      for (const i of s.items) if (ITEM[i.k].use !== 'food') gear++;
      if (gear < 4 || ITEM[k].use === 'food') addItem(s, k, 150 + rand(s) * (WORLD_W - 300), 15 + rand(s) * (WORLD_Z - 30), 420);
    }
    let first = -1;
    let teamsLeft = 0;
    let teamsTotal = 0;
    let seenAll = 0;
    let seenAlive = 0;
    for (const f of s.fighters) {
      const bit = 1 << f.team;
      if (!(seenAll & bit)) { seenAll |= bit; teamsTotal++; }
      if (f.hp > 0 && !(seenAlive & bit)) { seenAlive |= bit; teamsLeft++; first = f.team; }
    }
    if (teamsTotal > 1 && teamsLeft <= 1) {
      s.phase = 'ko';
      s.phaseT = 0;
      s.winner = teamsLeft === 1 ? first : -1;
      if (s.winner >= 0) s.wins[s.winner]++;
      emit(out, 'ko', centre, s.winner);
    }
    return;
  }
  if (s.phase === 'ko') {
    if (s.phaseT < 210) return;
    const coop = s.cfg.mode === 'coop';
    const finished = coop ? s.winner !== 0 : s.winner >= 0 && s.wins[s.winner] >= WINS_NEEDED;
    if (finished) {
      s.phase = 'match';
      s.phaseT = 0;
      emit(out, 'match', centre, s.winner);
    } else {
      s.round++;
      startRound(s);
    }
    return;
  }
  if (s.phaseT > 80) {
    for (let i = 0; i < s.cfg.players.length; i++) {
      if ((inputs[i] ?? 0) & A) {
        s.round = 1;
        s.wins = [0, 0, 0, 0, 0, 0, 0, 0];
        startRound(s);
        return;
      }
    }
  }
}

// ---------------------------------------------------------------- input

function readInput(f: Fighter, inp: number) {
  const edge = inp & ~f.prev;
  f.prev = inp;
  f.inp = inp;
  if (f.buf > 0) f.buf--;
  if (f.jbuf > 0) f.jbuf--;
  if (f.bbuf > 0) f.bbuf--;
  if (f.cmdT > 0 && --f.cmdT === 0) f.cmd = 0;
  if (f.tapT > 0) f.tapT--;
  if (f.seqT > 0 && --f.seqT === 0) f.seq = 0;
  f.runDir = 0;

  const dir = edge & R ? 1 : edge & L ? -1 : 0;
  if (edge & B) { f.bbuf = 5; f.seq = 1; f.seqT = 26; f.seqDir = 0; }
  if (f.seq > 0) {
    if (dir !== 0) { f.seq = 2; f.seqDir = dir; f.seqT = 22; }
    else if (edge & (U | D)) { f.seq = 2; f.seqDir = 2; f.seqT = 22; }
  }
  if (dir !== 0) {
    if (f.tapDir === dir && f.tapT > 0) { f.runDir = dir; f.tapT = 0; }
    else { f.tapDir = dir; f.tapT = 15; }
  }

  const heldBlock = (inp & B) !== 0;
  if (edge & A) {
    f.buf = 8;
    let d = 0;
    if (f.seq === 2) d = f.seqDir;
    else if (heldBlock) d = inp & R ? 1 : inp & L ? -1 : inp & (U | D) ? 2 : f.face;
    if (d !== 0) command(f, d);
  }
  if (edge & J) {
    // In the air, remember the press a little longer: it becomes a leap on landing.
    f.jbuf = f.st === 'jump' || f.st === 'leap' || (f.st === 'attack' && f.y > 0) ? 12 : 8;
    if (heldBlock) command(f, 2);
  }
}

function command(f: Fighter, d: number) {
  f.cmd = d === 2 ? 2 : 1;
  f.cmdDir = d === 2 ? 0 : d;
  f.cmdT = 9;
  f.seq = 0;
  f.buf = 0;
  f.jbuf = 0;
}

// ---------------------------------------------------------------- fighter states

function set(f: Fighter, st: Fighter['st']) {
  f.st = st;
  f.t = 0;
}

function setMove(f: Fighter, name: string) {
  f.st = 'attack';
  f.move = name;
  f.t = 0;
  f.hitIdx = -1;
  f.hitMask = 0;
  f.buf = 0;
  f.inv = Math.max(f.inv, moveOf(f).inv ?? 0);
}

const heldItem = (s: World, f: Fighter): Item | undefined => (f.held ? s.items.find((i) => i.id === f.held) : undefined);
/** Both hands full: no jumping, blocking, running or specials. A weapon leaves all of those free. */
const loaded = (s: World, f: Fighter): boolean => { const it = heldItem(s, f); return !!it && ITEM[it.k].use === 'heavy'; };

function dropHeld(s: World, f: Fighter, dir: number) {
  const it = heldItem(s, f);
  if (it) { it.st = 'ground'; it.holder = -1; it.y = f.y + 60; it.vy = 1; it.vx = dir; }
  f.held = 0;
}

function tryCommand(s: World, f: Fighter, out: Out): boolean {
  if (f.cmd === 0 || loaded(s, f)) return false;
  const name = f.cmd === 1 ? 's1' : 's2';
  const mv = ROSTER[f.kind].moves[name];
  if (f.y > 0 && !mv.air) return false;
  const dir = f.cmdDir;
  f.cmd = 0;
  if (f.mp < (mv.cost ?? 0)) {
    emit(out, 'nomp', f, f.slot);
    return false;
  }
  f.mp -= mv.cost ?? 0;
  if (dir !== 0) f.face = dir;
  setMove(f, name);
  emit(out, name, f, f.slot, f.kind);
  return true;
}

function jump(f: Fighter, vx: number, vz: number, out: Out) {
  f.jbuf = 0;
  set(f, 'jump');
  f.vx = vx;
  f.vz = vz;
  f.vy = ROSTER[f.kind].jump;
  emit(out, 'jump', f, f.slot);
}

/** The fast second jump: long, low and quick, straight out of a landing. One per jump. */
function leap(f: Fighter, dir: number, dz: number, out: Out) {
  const def = ROSTER[f.kind];
  f.jbuf = 0;
  f.face = dir;
  set(f, 'leap');
  f.leapt = 1;
  f.vx = dir * def.run * 1.5;
  f.vz = dz * def.walk * 0.8;
  f.vy = def.jump * 0.68;
  emit(out, 'leap', f, f.slot);
}

function act(s: World, f: Fighter, out: Out) {
  const def = ROSTER[f.kind];
  const dx = (f.inp & R ? 1 : 0) - (f.inp & L ? 1 : 0);
  const dz = (f.inp & D ? 1 : 0) - (f.inp & U ? 1 : 0);
  f.t++;
  if (f.inv > 0) f.inv--;
  if (f.parry > 0) f.parry--;
  if (f.parryCd > 0) f.parryCd--;
  if (f.pow > 0) f.pow--;
  if (f.hitsT > 0 && --f.hitsT === 0) f.hits = 0;
  if (f.hp > 0) {
    f.mp = Math.min(MP_MAX, f.mp + 2);
    if (f.st !== 'block' && s.frame % 5 === 0) f.guard = Math.min(GUARD_MAX, f.guard + 1);
    if (f.burn > 0 && --f.burn % 12 === 0 && f.hp > 1) f.hp--;
  }

  switch (f.st) {
    case 'idle':
    case 'walk': {
      f.leapt = 0;
      if (tryCommand(s, f, out)) return;
      const heavy = loaded(s, f);
      if (f.buf > 0) {
        f.buf = 0;
        if (heavy) { set(f, 'throw'); return; }
        const it = nearbyItem(s, f);
        if (it) {
          if (ITEM[it.k].use === 'food') {
            if (it.k === 'sausage') f.hp = Math.min(def.hp, f.hp + 30);
            else if (it.k === 'coffee') f.mp = Math.min(MP_MAX, f.mp + 500);
            else f.pow = POWER_TIME;
            it.hp = 0;
            emit(out, it.k, f, f.slot);
          }
          else { it.st = 'held'; it.holder = f.slot; f.held = it.id; emit(out, 'grab', f, f.slot); }
          f.vx = f.vz = 0;
          set(f, 'lift');
          return;
        }
        if (dx !== 0) f.face = dx;
        setMove(f, f.held ? 'swing' : 'a1');
        emit(out, 'swing', f, f.slot);
        return;
      }
      if (f.jbuf > 0 && !heavy) { jump(f, dx * def.walk * 1.15, dz * def.walk * 0.6, out); return; }
      if (f.inp & B && !heavy) {
        f.vx = f.vz = 0;
        set(f, 'block');
        // Only a fresh press can parry. Bots manage it now and then, depending on their skill.
        if (f.bbuf > 0) {
          if (f.parryCd === 0 && (!f.bot || rand(s) < BOT_PARRY[clamp(s.cfg.level, 0, 2)])) f.parry = PARRY;
          f.parryCd = PARRY_WAIT;
        }
        return;
      }
      if (f.runDir !== 0 && !heavy) { f.face = f.runDir; set(f, 'run'); f.vx = f.face * def.run; return; }
      const sp = def.walk * (heavy ? 0.75 : 1);
      f.vx = dx * sp;
      f.vz = dz * sp * 0.72;
      if (dx !== 0) f.face = dx;
      const want = dx !== 0 || dz !== 0 ? 'walk' : 'idle';
      if (f.st !== want) set(f, want);
      return;
    }
    case 'run': {
      if (tryCommand(s, f, out)) return;
      f.vx = f.face * def.run;
      f.vz = dz * def.walk * 0.62;
      if (f.buf > 0 && f.held) { f.buf = 0; set(f, 'throw'); return; }
      if (f.buf > 0) { setMove(f, 'runatk'); emit(out, 'swing', f, f.slot); return; }
      if (f.jbuf > 0) { jump(f, f.face * def.run * 0.95, f.vz, out); return; }
      if (f.bbuf > 0) { f.bbuf = 0; f.seq = 0; set(f, 'roll'); f.inv = 20; emit(out, 'jump', f, f.slot); return; }
      if (dx !== f.face) set(f, 'idle');
      if (f.t % 14 === 1) emit(out, 'step', f, f.slot);
      return;
    }
    case 'roll':
      f.vx = f.face * def.run * 1.05;
      f.vz *= 0.95;
      if (f.t >= 26) set(f, 'idle');
      return;
    case 'jump':
      if (tryCommand(s, f, out)) return;
      f.vx = clamp(f.vx + dx * 0.12, -def.run, def.run);
      if (f.buf > 0) {
        if (dx !== 0) f.face = dx;
        if (f.held) { f.buf = 0; set(f, 'throw'); return; }
        setMove(f, 'airatk');
        emit(out, 'swing', f, f.slot);
      }
      return;
    case 'leap':
      if (tryCommand(s, f, out)) return;
      if (f.buf > 0 && f.held) { f.buf = 0; set(f, 'throw'); return; }
      if (f.buf > 0) { setMove(f, 'leapatk'); emit(out, 'swing', f, f.slot); }
      return;
    case 'land':
      f.vx *= 0.7;
      f.vz *= 0.7;
      if (f.leapt) {
        // A leap ends in a heavier landing, and the next one needs a normal jump first.
        if (f.t >= 11) set(f, 'idle');
        return;
      }
      if (f.jbuf > 0 && f.t >= 3) {
        const dir = dx !== 0 ? dx : f.vx > 0.4 ? 1 : f.vx < -0.4 ? -1 : 0;
        if (dir !== 0) leap(f, dir, dz, out);
        else jump(f, 0, dz * def.walk * 0.6, out);
        return;
      }
      if (f.t >= 7) set(f, 'idle');
      return;
    case 'block':
      f.vx *= 0.8;
      f.vz = 0;
      if (tryCommand(s, f, out)) return;
      if (dx !== 0) f.face = dx;
      if (!(f.inp & B) && f.t > 5) set(f, 'idle');
      return;
    case 'attack':
      attack(s, f, dx, dz, out);
      return;
    case 'hurt':
      f.vx *= 0.86;
      f.vz *= 0.8;
      if (f.t >= f.stun) { set(f, 'idle'); f.hits = 0; }
      return;
    case 'frozen':
      f.vx *= 0.9;
      f.vz = 0;
      if (f.buf === 8 || f.jbuf === 8) f.stun -= 4; // mash to thaw faster
      if (f.t >= f.stun) { set(f, 'idle'); f.inv = 14; f.hits = 0; emit(out, 'thaw', f, f.slot); }
      return;
    case 'down':
      f.vx *= 0.8;
      f.vz = 0;
      if (f.t >= 36) set(f, 'getup');
      return;
    case 'getup':
      f.vx = f.vz = 0;
      if (f.t >= 16) { set(f, 'idle'); f.inv = 45; f.hits = 0; f.burn = 0; }
      return;
    case 'lift':
      f.vx = f.vz = 0;
      if (f.t >= 14) set(f, 'idle');
      return;
    case 'throw': {
      if (f.y === 0) { f.vx *= 0.8; f.vz = 0; }
      if (f.t === 8) {
        const it = heldItem(s, f);
        f.held = 0;
        if (it) {
          it.st = 'thrown';
          it.team = f.team;
          it.mask = 0;
          it.x = f.x + f.face * 26;
          it.y = f.y + 58;
          it.vx = f.face * ITEM[it.k].vx;
          it.vy = ITEM[it.k].vy;
          it.vz = dz * 1.3;
          emit(out, 'throw', f, f.slot);
        }
      }
      if (f.t >= 22) set(f, f.y > 0 ? 'jump' : 'idle');
      return;
    }
    case 'fall':
      f.vx *= 0.995;
      return;
    case 'dead':
      f.vx *= 0.8;
      f.vz = 0;
      return;
  }
}

function attack(s: World, f: Fighter, dx: number, dz: number, out: Out) {
  const mv = moveOf(f);
  if (mv.glide) {
    f.vx = f.t < 48 ? f.face * mv.glide : f.vx * 0.8;
    f.vz = dz * 1.5;
  } else if (f.y === 0) {
    f.vx *= f.move === 'runatk' ? 0.96 : 0.82;
    f.vz *= 0.8;
  }
  if (mv.push) {
    for (const p of mv.push) {
      if (p.t !== f.t) continue;
      if (p.vx !== undefined) f.vx = f.face * p.vx;
      if (p.vy !== undefined) f.vy = p.vy;
    }
  }
  if (mv.spawn && mv.spawn.t === f.t) spawnProj(s, f, mv.spawn.p, out);
  if (mv.next && f.buf > 0 && f.t >= (mv.nextFrom ?? 0)) {
    if (dx !== 0) f.face = dx;
    setMove(f, mv.next);
    emit(out, 'swing', f, f.slot);
    return;
  }
  if (f.t >= mv.dur) set(f, f.y > 0 ? 'jump' : 'idle');
}

function move(s: World, f: Fighter, out: Out) {
  f.x += f.vx;
  f.z = clamp(f.z + f.vz, 0, WORLD_Z);
  if (f.x < 30 || f.x > WORLD_W - 30) {
    f.x = clamp(f.x, 30, WORLD_W - 30);
    if (f.st === 'fall') f.vx *= -0.4;
  }
  if (f.y > 0 || f.vy > 0) {
    f.vy -= GRAVITY;
    f.y += f.vy;
    if (f.y <= 0) {
      const impact = f.vy;
      f.y = 0;
      f.vy = 0;
      land(f, impact, out);
    }
  }
  if (f.held) {
    const it = heldItem(s, f);
    if (!it) f.held = 0;
    else {
      const heavy = ITEM[it.k].use === 'heavy';
      it.x = f.x + f.face * (heavy ? 4 : 22);
      it.y = f.y + (heavy ? 88 : 40);
      it.z = f.z;
    }
  }
}

function land(f: Fighter, impact: number, out: Out) {
  if (f.jbuf > 0) f.jbuf = 8;
  if (f.st === 'jump' || f.st === 'leap') { set(f, 'land'); emit(out, 'land', f, f.slot); return; }
  if (f.st === 'attack') {
    const next = moveOf(f).land;
    if (next) setMove(f, next);
    else { set(f, 'land'); emit(out, 'land', f, f.slot); }
    return;
  }
  if (f.st === 'fall') {
    emit(out, 'thud', f, f.slot);
    if (impact < -5.5 && !f.bounced) {
      f.bounced = 1;
      f.vy = 2.8;
      f.vx *= 0.55;
      f.y = 0.01;
      return;
    }
    set(f, f.hp <= 0 ? 'dead' : 'down');
  }
}

/** Stops grounded fighters from standing exactly inside each other. */
function separate(s: World) {
  const n = s.fighters.length;
  for (let i = 0; i < n; i++) {
    const a = s.fighters[i];
    if (a.y > 0 || (a.st !== 'idle' && a.st !== 'walk')) continue;
    for (let j = i + 1; j < n; j++) {
      const b = s.fighters[j];
      if (b.y > 0 || (b.st !== 'idle' && b.st !== 'walk')) continue;
      const dx = b.x - a.x;
      if (Math.abs(dx) > 26 || Math.abs(b.z - a.z) > 9) continue;
      const push = dx >= 0 ? 0.7 : -0.7;
      a.x = clamp(a.x - push, 30, WORLD_W - 30);
      b.x = clamp(b.x + push, 30, WORLD_W - 30);
    }
  }
}

function nearbyItem(s: World, f: Fighter): Item | undefined {
  // An enemy in punching range matters more than a crate.
  for (const e of s.fighters) {
    if (e.team !== f.team && e.hp > 0 && Math.abs(e.x - f.x) < 62 && Math.abs(e.z - f.z) < 18) return undefined;
  }
  // With a weapon in hand, Attack still picks up food.
  return s.items.find((i) => i.st === 'ground' && i.hp > 0 && i.y < 4 && (!f.held || ITEM[i.k].use === 'food') && Math.abs(i.x - f.x) < 42 && Math.abs(i.z - f.z) < 18);
}

// ---------------------------------------------------------------- projectiles and items

function addProj(s: World, f: Fighter, k: ProjKind, x: number, y: number, vx: number, vy: number, vz: number) {
  s.projs.push({
    id: s.nid++, k, owner: f.slot, team: f.team, x, y, z: clamp(f.z, 0, WORLD_Z), vx, vy, vz,
    face: f.face, t: 0, life: PROJ[k].life, mask: 0, n: 0,
  });
}

function spawnProj(s: World, f: Fighter, k: ProjKind, out: Out) {
  const d = f.face;
  if (k === 'stone') {
    addProj(s, f, k, f.x + d * 30, 58, d * 4.2, 4.6, 0);
    addProj(s, f, k, f.x + d * 30, 62, d * 5.8, 4.9, -0.85);
    addProj(s, f, k, f.x + d * 30, 54, d * 7.2, 4.0, 0.85);
  } else if (k === 'steam') {
    addProj(s, f, k, f.x + d * 18, 0, 0, 0, 0);
  } else if (k === 'crack') {
    addProj(s, f, k, f.x + d * 46, 0, d * 6.6, 0, 0);
  } else if (k === 'hole') {
    s.projs = s.projs.filter((p) => p.k !== 'hole' || p.owner !== f.slot);
    addProj(s, f, k, clamp(f.x + d * 72, 40, WORLD_W - 40), 0, 0, 0, 0);
  } else if (k === 'ball') {
    addProj(s, f, k, f.x + d * 34, 30, d * 8.6, 0, 0);
  } else {
    addProj(s, f, k, f.x, 0, 0, 0, 0);
  }
  emit(out, 'spawn_' + k, f, f.slot);
}

function stepProjs(s: World, out: Out) {
  for (const p of s.projs) {
    p.t++;
    p.life--;
    p.x += p.vx;
    p.z = clamp(p.z + p.vz, 0, WORLD_Z);
    if (p.k === 'stone') {
      p.vy -= GRAVITY * 0.75;
      p.y += p.vy;
      if (p.y <= 0) {
        p.y = 0;
        p.vy *= -0.5;
        p.vx *= 0.7;
        p.n++;
        emit(out, 'sizzle', p, p.id, p.n);
        if (p.n >= 3) p.life = 0;
      }
    } else if (p.k === 'ball') {
      let best: Fighter | undefined;
      let bestD = 1e9;
      for (const f of s.fighters) {
        const ahead = (f.x - p.x) * p.vx;
        const dist = Math.abs(f.x - p.x);
        if (f.team !== p.team && f.hp > 0 && ahead > 0 && dist < bestD) { best = f; bestD = dist; }
      }
      if (best) p.vz = clamp(p.vz + clamp((best.z - p.z) * 0.012, -0.22, 0.22), -2.6, 2.6);
      if (p.x < 20 || p.x > WORLD_W - 20) {
        p.x = clamp(p.x, 20, WORLD_W - 20);
        p.vx *= -1;
        p.n++;
        p.mask = 0;
        emit(out, 'post', p, p.id, p.n);
        if (p.n >= 2) p.life = 0;
      }
    } else if (p.k === 'crack' && (p.x < 20 || p.x > WORLD_W - 20)) p.life = 0;
  }
  s.projs = s.projs.filter((p) => p.life > 0);
}

/** Sends a projectile back the way it came, now belonging to whoever returned it. */
function sendBack(p: Proj, f: Fighter, out: Out) {
  p.team = f.team;
  p.owner = f.slot;
  p.vx = f.face * Math.min(13, Math.abs(p.vx) * 1.15);
  p.vz = 0;
  if (p.k === 'stone') p.vy = 3.4;
  p.life = PROJ[p.k].life;
  p.mask = 0;
  p.n = 0;
  emit(out, 'return', p, f.slot, p.id);
}

function stepItems(s: World, out: Out) {
  for (const it of s.items) {
    it.t++;
    if (it.st === 'held') continue;
    it.x += it.vx;
    it.z = clamp(it.z + it.vz, 0, WORLD_Z);
    if (it.x < 24 || it.x > WORLD_W - 24) { it.x = clamp(it.x, 24, WORLD_W - 24); it.vx *= -0.4; }
    if (it.y > 0 || it.vy > 0) {
      it.vy -= GRAVITY * 0.8;
      it.y += it.vy;
      if (it.y <= 0) {
        it.y = 0;
        it.vy = it.vy < -4 ? it.vy * -0.3 : 0;
        emit(out, 'clunk', it, it.id);
        if (it.st === 'thrown') {
          it.st = 'ground';
          it.team = -1;
          it.hp = it.k === 'gas' ? 0 : it.hp - 1;
        }
      }
    } else {
      it.vx *= 0.85;
      it.vz *= 0.85;
    }
    if (ITEM[it.k].use === 'food' && it.t > 900) it.hp = 0;
  }
  sweepItems(s, out);
}

function sweepItems(s: World, out: Out) {
  if (!s.items.some((i) => i.hp <= 0)) return;
  const broken = s.items.filter((i) => i.hp <= 0);
  s.items = s.items.filter((i) => i.hp > 0);
  for (const c of broken) {
    if (c.k === 'crate') {
      emit(out, 'break', c, c.id);
      if (rand(s) < 0.65) addItem(s, pickKind(s, 'inside'), c.x, c.z, 12, 3);
    } else if (c.k === 'shovel') emit(out, 'break', c, c.id);
    else if (c.k === 'gas') {
      // Belongs to no team: it hurts whoever is close, the thrower included.
      s.projs.push({
        id: s.nid++, k: 'blast', owner: c.holder, team: -1, x: c.x, y: 0, z: c.z, vx: 0, vy: 0, vz: 0,
        face: 1, t: 0, life: PROJ.blast.life, mask: 0, n: 0,
      });
      emit(out, 'spawn_blast', c, c.id);
    }
  }
}

// ---------------------------------------------------------------- hits

/** The part of a fighter that can be hit. The "show hit areas" option draws exactly this. */
export function bodyBox(f: Fighter): { x0: number; x1: number; y0: number; y1: number } {
  // Slides and belly flops: low and long instead of upright.
  const low = f.st === 'attack' ? moveOf(f).body : undefined;
  if (low) {
    const [back, front, y0, y1] = low;
    return { x0: f.x + (f.face > 0 ? back : -front), x1: f.x + (f.face > 0 ? front : -back), y0: f.y + y0, y1: f.y + y1 };
  }
  const lying = f.st === 'fall';
  const hw = lying ? 30 : ROSTER[f.kind].girth;
  return { x0: f.x - hw, x1: f.x + hw, y0: f.y + (lying ? 6 : 0), y1: f.y + (lying ? 54 : f.st === 'land' ? 80 : 94) };
}

/** The area an attack covers right now, or null while it cannot hit. */
export function attackBox(f: Fighter): { x0: number; x1: number; y0: number; y1: number; z: number } | null {
  const h = activeHit(f)?.def;
  if (!h) return null;
  const x0 = f.face > 0 ? f.x + h.x : f.x - h.x - h.w;
  return { x0, x1: x0 + h.w, y0: f.y + h.y, y1: f.y + h.y + h.h, z: h.z };
}

type Result = 'hit' | 'block' | 'parry' | 'none';

function applyHit(s: World, v: Fighter, h: HitInfo, dir: number, by: number, at: { x: number; y: number }, out: Out): Result {
  if (v.hp <= 0 || v.inv > 0 || v.st === 'down' || v.st === 'getup' || v.st === 'dead') return 'none';
  if (v.st === 'fall' && v.hits >= 7) return 'none';

  // Hit events carry the point of contact, so the spark shows where it landed.
  const spot = { x: at.x, y: at.y, z: v.z };
  const dmg = by >= 0 && s.fighters[by].pow > 0 ? Math.floor(h.dmg * 1.5) : h.dmg;

  if (v.st === 'block' && v.face === -dir && !h.unblockable) {
    if (v.parry > 0) {
      v.parry = Math.max(v.parry, 8);
      v.parryCd = 0;
      v.seq = 0; // so that stepping in and attacking is a punch, not the end of a special's key sequence
      v.guard = Math.min(GUARD_MAX, v.guard + 14);
      v.mp = Math.min(MP_MAX, v.mp + 150);
      v.vx = 0;
      v.t = 6;
      v.stop = 6;
      emit(out, 'parry', spot, by, v.slot);
      return 'parry';
    }
    v.guard -= dmg;
    v.mp = Math.min(MP_MAX, v.mp + dmg * 6);
    v.vx = dir * 2.4;
    v.stop = 3;
    if (v.guard <= 0) {
      v.guard = GUARD_MAX;
      set(v, 'hurt');
      v.stun = 52;
      emit(out, 'guardbreak', spot, by, v.slot);
    } else emit(out, 'block', spot, by, v.slot);
    return 'block';
  }

  const wasFrozen = v.st === 'frozen';
  v.hp = Math.max(0, v.hp - dmg - (wasFrozen ? 4 : 0));
  v.hits++;
  v.hitsT = 70;
  v.face = -dir;
  if (v.held) dropHeld(s, v, dir);
  if (by >= 0 && by !== v.slot) s.fighters[by].mp = Math.min(MP_MAX, s.fighters[by].mp + 35);

  const heavy = h.kind === 'launch' || wasFrozen || v.hp <= 0;
  if (h.fx === 'freeze' && v.hp > 0 && !wasFrozen) {
    set(v, 'frozen');
    v.stun = 105;
    v.vx = 0;
    v.stop = 4;
    emit(out, 'freeze', v, by, v.slot);
    return 'hit';
  }
  if (heavy || v.y > 2 || v.hits >= 6) {
    set(v, 'fall');
    v.bounced = 0;
    v.vx = dir * Math.max(h.kx, 2.6);
    v.vz = 0;
    v.vy = Math.max(3.4, h.ky - v.hits * 0.25);
    v.y = Math.max(v.y, 0.01);
    v.stop = 7;
    if (h.fx === 'burn') v.burn = 84;
    emit(out, wasFrozen ? 'shatter' : h.fx === 'burn' ? 'burn' : 'heavy', spot, by, v.slot);
  } else {
    set(v, 'hurt');
    v.stun = h.stun ?? 24;
    v.vx = dir * h.kx;
    v.stop = 5;
    emit(out, 'hit', spot, by, v.slot);
  }
  if (v.hp <= 0) emit(out, 'dead', v, by, v.slot);
  return 'hit';
}

export function activeHit(f: Fighter): { def: HitDef; idx: number } | null {
  if (f.st !== 'attack') return null;
  const hits = moveOf(f).hits;
  if (!hits) return null;
  for (let i = 0; i < hits.length; i++) {
    if (f.t >= hits[i].from && f.t <= hits[i].to) return { def: hits[i], idx: i };
  }
  return null;
}

/** Someone parried this fighter's blow: they stand there open for a counter. */
function staggerBack(s: World, f: Fighter) {
  if (f.held) dropHeld(s, f, -f.face);
  set(f, 'hurt');
  f.hits = 0;
  f.stun = 44;
  f.vx = -f.face * 1.4;
  f.vz = 0;
  f.stop = 6;
}

function resolveAttacks(s: World, out: Out) {
  for (const f of s.fighters) {
    if (f.stop > 0) continue;
    const hit = activeHit(f);
    if (!hit) continue;
    if (hit.idx !== f.hitIdx) { f.hitIdx = hit.idx; f.hitMask = 0; }
    const h = hit.def;
    const { x0, x1, y0, y1 } = attackBox(f)!;

    for (const v of s.fighters) {
      const bit = 1 << v.slot;
      if (v.team === f.team || f.hitMask & bit) continue;
      const body = bodyBox(v);
      if (body.x1 < x0 || body.x0 > x1 || Math.abs(v.z - f.z) > h.z || body.y0 > y1 || body.y1 < y0) continue;
      // Boxes that reach behind the attacker push outward, the rest push forward.
      const dir = h.x < -20 ? (v.x >= f.x ? 1 : -1) : f.face;
      const at = {
        x: dir > 0 ? Math.min(x1, v.x) : Math.max(x0, v.x),
        y: (Math.max(y0, body.y0) + Math.min(y1, body.y1)) / 2,
      };
      const res = applyHit(s, v, h, dir, f.slot, at, out);
      if (res === 'none') continue;
      if (res === 'parry') { staggerBack(s, f); break; }
      f.hitMask |= bit;
      // A blocked finisher leaves the attacker stuck for a moment, long enough to hit back.
      f.stop = Math.max(f.stop, res === 'block' ? (h.kind === 'launch' ? 11 : 6) : h.kind === 'launch' ? 6 : 4);
      if (f.move === 'swing') { const it = heldItem(s, f); if (it) it.hp--; }
    }
    if (f.st !== 'attack') continue;

    for (const p of s.projs) {
      if (p.k !== 'ball' || p.team === f.team) continue;
      if (p.x + 18 < x0 || p.x - 18 > x1 || Math.abs(p.z - f.z) > h.z + 10) continue;
      sendBack(p, f, out);
    }

    for (const it of s.items) {
      const bit = 1 << (8 + (it.id % 20));
      const d = ITEM[it.k];
      if (d.use !== 'heavy' || it.st === 'held' || f.hitMask & bit) continue;
      if (it.x + d.w < x0 || it.x - d.w > x1 || Math.abs(it.z - f.z) > h.z || it.y > y1 || it.y + d.h < y0 - 24) continue; // chest-high punches still reach a crate
      f.hitMask |= bit;
      it.hp--;
      it.holder = f.slot;
      it.vx = f.face * 3.4;
      it.vy = 2;
      emit(out, 'clunk', it, it.id, f.slot);
    }
  }
}

function resolveProjs(s: World, out: Out) {
  for (const p of s.projs) {
    const def = PROJ[p.k];
    if (p.t < def.arm || p.life <= 0) continue;
    const half = projHalfWidth(p.k, p.t), deep = projDepth(p.k, p.t);
    if (def.fx === 'burn') ignite(s, p, half, deep);
    for (const v of s.fighters) {
      const bit = 1 << v.slot;
      if (v.team === p.team || p.mask & bit) continue;
      const body = bodyBox(v);
      if (body.x1 < p.x - half || body.x0 > p.x + half || Math.abs(v.z - p.z) > deep) continue;
      if (def.low ? v.y > 6 : body.y0 > p.y + def.h || body.y1 < p.y) continue;
      const dir = def.radial ? (v.x >= p.x ? 1 : -1) : p.vx >= 0 ? 1 : -1;
      const at = { x: def.radial ? v.x - dir * 12 : clamp(p.x + dir * 6, body.x0, body.x1), y: def.low ? 18 : def.radial ? v.y + 50 : p.y + def.h / 2 };
      const res = applyHit(s, v, def, dir, p.owner, at, out);
      if (res === 'none') continue;
      if (res === 'parry' && !def.radial) { sendBack(p, v, out); break; }
      p.mask |= bit;
      if (def.once || (res === 'block' && !def.radial)) {
        p.life = 0;
        emit(out, 'pop_' + p.k, p, p.id);
        break;
      }
    }
  }
  s.projs = s.projs.filter((p) => p.life > 0);
}

/** Fire sets off gas bottles, and an explosion also smashes crates. */
function ignite(s: World, p: Proj, half: number, deep: number) {
  for (const it of s.items) {
    if (it.hp <= 0 || it.st === 'held' || (it.k !== 'gas' && (it.k !== 'crate' || p.k !== 'blast'))) continue;
    if (Math.abs(it.x - p.x) > half + ITEM[it.k].w || Math.abs(it.z - p.z) > deep + 4 || it.y > p.y + PROJ[p.k].h || it.y + ITEM[it.k].h < p.y) continue;
    it.hp = 0;
    it.holder = p.owner;
  }
}

function resolveThrown(s: World, out: Out) {
  for (const it of s.items) {
    if (it.st !== 'thrown' || it.hp <= 0) continue;
    const d = ITEM[it.k];
    for (const v of s.fighters) {
      const bit = 1 << v.slot;
      if (v.team === it.team || it.mask & bit) continue;
      const body = bodyBox(v);
      if (body.x1 < it.x - d.w || body.x0 > it.x + d.w || Math.abs(v.z - it.z) > 17 || body.y0 > it.y + d.h || body.y1 < it.y) continue;
      const dir = it.vx >= 0 ? 1 : -1;
      const res = applyHit(s, v, d, dir, it.holder, { x: v.x - dir * 14, y: clamp(it.y + d.h / 2, body.y0, body.y1) }, out);
      if (res === 'none') continue;
      if (res === 'parry') {
        // Batted straight back at the thrower.
        it.team = v.team;
        it.holder = v.slot;
        it.vx = v.face * d.vx;
        it.vy = 3;
        it.mask = 0;
        break;
      }
      it.mask |= bit;
      it.hp = it.k === 'gas' ? 0 : it.hp - 2;
      it.vx *= -0.3;
      it.vy = 3;
      if (it.hp <= 0) break;
    }
  }
  sweepItems(s, out);
}

// ---------------------------------------------------------------- bots

const REACT = [24, 13, 7];
const AGGRO = [0.4, 0.68, 0.88];
const GUARD = [0.08, 0.3, 0.55];
/** chance that a bot's block is timed well enough to parry */
const BOT_PARRY = [0, 0.12, 0.28];

function nearestEnemy(s: World, f: Fighter): Fighter | undefined {
  let best: Fighter | undefined;
  let bestD = 1e9;
  for (const e of s.fighters) {
    if (e.team === f.team || e.hp <= 0) continue;
    const d = Math.abs(e.x - f.x) + Math.abs(e.z - f.z) * 2 + (e.st === 'down' ? 160 : 0);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

/** Bots press the same buttons as people do, they just decide every few frames. */
function think(s: World, f: Fighter): number {
  if (f.aiT > 0) {
    f.aiT--;
    return f.aiIn;
  }
  const lvl = clamp(s.cfg.level, 0, 2);
  const def = ROSTER[f.kind];
  f.aiT = REACT[lvl] + Math.floor(rand(s) * 8);
  const e = nearestEnemy(s, f);
  if (!e) { f.aiIn = 0; return 0; }
  const item = heldItem(s, f);

  const dx = e.x - f.x;
  const dz = e.z - f.z;
  const ax = Math.abs(dx);
  const az = Math.abs(dz);
  const toward = dx >= 0 ? R : L;
  const away = dx >= 0 ? L : R;
  const depth = az > 9 ? (dz > 0 ? D : U) : 0;
  const roll = rand(s);
  let hold = 0;
  let press = 0;
  let goal: Item | undefined;

  if (f.st === 'frozen') press = A;
  else if (f.st === 'attack') {
    if (ax < 90 && az < 20 && roll < AGGRO[lvl]) { press = A; f.aiT = 5; }
  } else if (item && ITEM[item.k].use === 'heavy') {
    // Keep some distance before throwing something that explodes.
    const near = item.k === 'gas' ? 130 : 70;
    hold = depth | (dx >= 0 === f.face > 0 ? 0 : toward);
    const cornered = f.x < 70 || f.x > WORLD_W - 70;
    if (ax < near && !cornered) hold = away;
    else if (az < 13 && ax < 330) press = A;
    else if (ax >= 330) hold |= toward;
  } else if (threatened(s, f) && roll < GUARD[lvl]) {
    hold = B | (dx >= 0 === f.face > 0 ? 0 : toward);
    f.aiT = 16;
  } else {
    const wantsSpecial = rand(s) < AGGRO[lvl] * 0.45;
    const [n1, x1] = def.ai.s1;
    const [n2, x2] = def.ai.s2;
    if (wantsSpecial && az < 16 && ax >= n1 && ax <= x1 && f.mp >= (def.moves.s1.cost ?? 0)) {
      command(f, dx >= 0 ? 1 : -1);
    } else if (wantsSpecial && az < 24 && ax >= n2 && ax <= x2 && f.mp >= (def.moves.s2.cost ?? 0)) {
      f.face = dx >= 0 ? 1 : -1;
      command(f, 2);
    } else if (ax > 130 && (goal = tempting(s, f))) {
      const gx = goal.x - f.x, gz = goal.z - f.z;
      hold = (Math.abs(gx) > 20 ? (gx > 0 ? R : L) : 0) | (Math.abs(gz) > 9 ? (gz > 0 ? D : U) : 0);
      if (hold === 0) press = A;
    } else if (item ? ax < 96 && az < 16 : ax < 64 && az < 14) {
      if (roll < AGGRO[lvl]) { hold = toward; press = A; f.aiT = 5; }
      else if (roll < AGGRO[lvl] + 0.12) hold = away | depth;
    } else if (f.st === 'run' && ax < 130 && az < 14 && roll < AGGRO[lvl]) {
      hold = toward;
      press = A;
    } else {
      hold = depth;
      if (ax > 46) hold |= toward;
      if (ax > 260 && roll < 0.5) f.runDir = 0;
      if (ax > 60 && ax < 170 && az < 20 && roll > 0.9) press = J;
      if (ax > 260 && roll < 0.55 && (f.st === 'idle' || f.st === 'walk')) {
        set(f, 'run');
        f.face = dx >= 0 ? 1 : -1;
      }
      if (nearbyItem(s, f) && roll < 0.35) press = A;
    }
  }
  f.aiIn = hold;
  return hold | press;
}

/** Something nearby that a bot would like to have right now. */
function tempting(s: World, f: Fighter): Item | undefined {
  if (f.st !== 'idle' && f.st !== 'walk') return undefined;
  return s.items.find((i) => {
    if (i.st !== 'ground' || i.y > 4 || Math.abs(i.x - f.x) > 190) return false;
    if (i.k === 'sausage') return f.hp < ROSTER[f.kind].hp - 25;
    if (i.k === 'coffee') return f.mp < 450;
    return i.k === 'salmiakki' ? f.pow === 0 : !f.held;
  });
}

function threatened(s: World, f: Fighter): boolean {
  for (const e of s.fighters) {
    if (e.team === f.team || e.st !== 'attack') continue;
    if (Math.abs(e.x - f.x) < 95 && Math.abs(e.z - f.z) < 22) return true;
  }
  for (const p of s.projs) {
    if (p.team === f.team || p.vx === 0) continue;
    const gap = f.x - p.x;
    if (gap * p.vx > 0 && Math.abs(gap) < 150 && Math.abs(p.z - f.z) < 24) return true;
  }
  return false;
}

// ---------------------------------------------------------------- hashing

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);

/** Exact fingerprint of the state, compared between players to detect a desync. */
export function hashWorld(s: World): number {
  let h = 0x811c9dc5;
  const num = (v: number) => {
    f64[0] = v;
    h = Math.imul(h ^ u32[0], 0x01000193);
    h = Math.imul(h ^ u32[1], 0x01000193);
  };
  const str = (v: string) => { for (let i = 0; i < v.length; i++) h = Math.imul(h ^ v.charCodeAt(i), 0x01000193); };
  const obj = (o: object) => {
    for (const v of Object.values(o)) {
      if (typeof v === 'number') num(v);
      else if (typeof v === 'string') str(v);
      else if (typeof v === 'boolean') num(v ? 1 : 0);
    }
  };
  num(s.frame); num(s.rng); str(s.phase); num(s.phaseT); num(s.round); num(s.winner); num(s.nid); num(s.dropT);
  for (const w of s.wins) num(w);
  for (const f of s.fighters) obj(f);
  for (const p of s.projs) obj(p satisfies Proj);
  for (const i of s.items) obj(i);
  return h >>> 0;
}
