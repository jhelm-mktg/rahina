import { ROSTER, projHalfWidth } from '../sim/data';
import { GUARD_MAX, MP_MAX, WINS_NEEDED, WORLD_W, type Fighter, type Item, type Proj, type SimEvent, type World } from '../sim/types';
import { Arena, DEPTH, GROUND_Y, VIEW_H, VIEW_W } from './arena';
import { play } from './audio';
import { ACCENT, drawPortrait, drawPuppet, easePose, restPose, wantedPose, type Pose } from './puppet';

type C2D = CanvasRenderingContext2D;

export const SLOT_COLORS = ['#ffc24a', '#6fd3ff', '#c3ccda', '#c3ccda', '#c3ccda', '#c3ccda', '#c3ccda', '#c3ccda'];
const FONT = '"Bahnschrift","DIN Alternate","Avenir Next Condensed","Arial Narrow",sans-serif';

interface Bit {
  x: number; y: number; z: number; vx: number; vy: number; g: number;
  life: number; max: number; size: number; grow: number; color: string;
  shape: 'dot' | 'shard' | 'star' | 'ring' | 'puff'; spin: number;
}

export interface ViewOptions {
  /** which slots are played by people, with their labels */
  labels: string[];
  hud: boolean;
}

export class Renderer {
  private c: C2D;
  private arena = new Arena();
  private cam = WORLD_W / 2 - VIEW_W / 2;
  private shake = 0;
  private poses = new Map<number, Pose>();
  private lastSt = new Map<number, string>();
  private bits: Bit[] = [];
  private trails = new Map<number, { x: number; z: number }[]>();

  constructor(private el: HTMLCanvasElement) {
    this.c = el.getContext('2d')!;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  private resize() {
    const s = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H);
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.el.style.width = `${VIEW_W * s}px`;
    this.el.style.height = `${VIEW_H * s}px`;
    this.el.width = Math.round(VIEW_W * s * dpr);
    this.el.height = Math.round(VIEW_H * s * dpr);
  }

  reset() {
    this.poses.clear();
    this.lastSt.clear();
    this.bits = [];
    this.trails.clear();
    this.cam = WORLD_W / 2 - VIEW_W / 2;
  }

  // -------------------------------------------------------------- events

  private burst(e: { x: number; y: number; z: number }, n: number, o: Partial<Bit> & { speed: number; up?: number }) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = o.speed * (0.4 + Math.random() * 0.8);
      const life = (o.life ?? 24) * (0.7 + Math.random() * 0.6);
      this.bits.push({
        x: e.x, y: e.y, z: e.z, vx: Math.cos(a) * v, vy: Math.sin(a) * v + (o.up ?? 0), g: o.g ?? 0.2,
        life, max: life, size: (o.size ?? 4) * (0.6 + Math.random() * 0.8), grow: o.grow ?? 0,
        color: o.color ?? '#fff', shape: o.shape ?? 'dot', spin: Math.random() * 6,
      });
    }
  }

  private one(e: { x: number; y: number; z: number }, o: Partial<Bit>) {
    this.bits.push({ x: e.x, y: e.y, z: e.z, vx: 0, vy: 0, g: 0, life: 14, max: 14, size: 20, grow: 0, color: '#fff', shape: 'star', spin: Math.random() * 3, ...o });
  }

  events(list: SimEvent[], sound: boolean) {
    for (const e of list) {
      if (sound) play(e.k);
      const mid = { x: e.x, y: e.y + 52, z: e.z };
      switch (e.k) {
        case 'hit':
          this.one(mid, { size: 22, life: 9, max: 9, color: '#fff3c0' });
          this.burst(mid, 6, { speed: 4, color: '#ffe08a', life: 13, size: 3 });
          this.shake = Math.max(this.shake, 2);
          break;
        case 'heavy': case 'burn': case 'shatter':
          this.one(mid, { size: 40, life: 12, max: 12, color: '#ffffff' });
          this.one(mid, { shape: 'ring', size: 14, grow: 5, life: 13, max: 13, color: '#ffe08a' });
          this.burst(mid, 12, { speed: 6.5, color: '#ffd15c', life: 20, size: 4 });
          if (e.k === 'burn') this.burst(mid, 16, { speed: 3.4, up: 2.4, g: -0.05, color: '#ff7a2e', life: 32, size: 7, shape: 'puff' });
          if (e.k === 'shatter') this.burst(mid, 22, { speed: 7, up: 2, color: '#c9f4ff', life: 34, size: 8, shape: 'shard' });
          this.shake = Math.max(this.shake, 6);
          break;
        case 'freeze':
          this.burst(mid, 14, { speed: 3.4, color: '#d9f8ff', life: 26, size: 6, shape: 'shard', g: 0.1 });
          break;
        case 'thaw':
          this.burst(mid, 12, { speed: 4, color: '#c9f4ff', life: 24, size: 6, shape: 'shard' });
          break;
        case 'block':
          this.one(mid, { shape: 'ring', size: 10, grow: 3, life: 9, max: 9, color: '#bcd8ff' });
          break;
        case 'guardbreak':
          this.one(mid, { shape: 'ring', size: 14, grow: 7, life: 16, max: 16, color: '#ff6b6b' });
          this.burst(mid, 14, { speed: 6, color: '#ffb3b3', life: 22, size: 5, shape: 'shard' });
          this.shake = Math.max(this.shake, 5);
          break;
        case 'thud': case 'land': case 'step': case 'jump': {
          const n = e.k === 'thud' ? 12 : e.k === 'step' ? 2 : 5;
          this.burst({ x: e.x, y: 3, z: e.z }, n, { speed: e.k === 'thud' ? 3 : 1.6, up: 1.2, g: 0.12, color: '#ffffff', life: 20, size: 6, shape: 'puff' });
          if (e.k === 'thud') this.shake = Math.max(this.shake, 3);
          break;
        }
        case 'leap':
          this.burst({ x: e.x, y: 4, z: e.z }, 11, { speed: 3.2, up: 1.6, g: 0.12, color: '#ffffff', life: 24, size: 8, shape: 'puff' });
          break;
        case 'break':
          this.burst({ x: e.x, y: e.y + 20, z: e.z }, 16, { speed: 6, up: 2, color: '#c08a4e', life: 34, size: 9, shape: 'shard' });
          break;
        case 'eat':
          this.burst(mid, 10, { speed: 2, up: 2, g: -0.03, color: '#9df0b0', life: 34, size: 4 });
          break;
        case 'sizzle':
          this.burst(e, 4, { speed: 1.3, up: 1.6, g: -0.03, color: '#e9eef5', life: 24, size: 6, shape: 'puff' });
          break;
        case 'pop_hole':
          this.burst({ x: e.x, y: 6, z: e.z }, 26, { speed: 4.4, up: 7, color: '#8fd4f2', life: 40, size: 6 });
          this.shake = Math.max(this.shake, 5);
          break;
        case 'pop_ball': case 'return': case 'post':
          this.one({ x: e.x, y: e.y + 14, z: e.z }, { size: 30, life: 11, max: 11, color: '#fff1a8' });
          break;
        case 'spawn_shock':
          this.shake = Math.max(this.shake, 9);
          this.burst({ x: e.x, y: 3, z: e.z }, 22, { speed: 5, up: 3, color: '#ffffff', life: 28, size: 9, shape: 'puff' });
          break;
        case 'spawn_steam':
          this.shake = Math.max(this.shake, 4);
          break;
        case 'ko':
          this.shake = Math.max(this.shake, 10);
          break;
      }
    }
  }

  // -------------------------------------------------------------- drawing

  /** Moves poses, particles and the camera forward. Call once per game frame, not once per picture. */
  advance(w: World, time: number, focus: number) {
    this.follow(w, focus);
    this.shake *= 0.86;
    for (const f of w.fighters) {
      const cheer = (w.phase === 'ko' || w.phase === 'match') && f.team === w.winner && f.hp > 0;
      let p = this.poses.get(f.slot);
      if (!p || (this.lastSt.get(f.slot) === 'dead' && f.st === 'idle')) { p = restPose(f.kind); this.poses.set(f.slot, p); }
      if (f.st !== 'frozen' && f.stop === 0) {
        const want = wantedPose(f, time, cheer);
        easePose(p, want.p, want.k);
      }
      this.lastSt.set(f.slot, f.st);
      if (f.burn > 0 && f.hp > 0 && Math.random() < 0.5) {
        this.burst({ x: f.x + (Math.random() - 0.5) * 26, y: f.y + 20 + Math.random() * 50, z: f.z + 1 }, 1, { speed: 0.6, up: 1.8, g: -0.05, color: Math.random() < 0.5 ? '#ff7a2e' : '#ffc34d', life: 20, size: 7, shape: 'puff' });
      }
    }
    for (const p of w.projs) {
      if (p.k === 'stone' && Math.random() < 0.4) this.burst({ x: p.x, y: p.y + 8, z: p.z }, 1, { speed: 0.5, up: 1, g: -0.03, color: '#ff9d4d', life: 14, size: 4, shape: 'puff' });
    }
    for (const b of this.bits) {
      b.life--; b.x += b.vx; b.y += b.vy; b.vy -= b.g; b.vx *= 0.95; b.size += b.grow;
      if (b.y < 0) { b.y = 0; b.vy *= -0.3; }
    }
    this.bits = this.bits.filter((b) => b.life > 0);
  }

  draw(w: World, time: number, v: ViewOptions) {
    const c = this.c;
    const k = this.el.width / VIEW_W;
    c.setTransform(k, 0, 0, k, 0, 0);
    const jx = (Math.random() - 0.5) * this.shake, jy = (Math.random() - 0.5) * this.shake;
    this.arena.back(c, this.cam, time);
    c.save();
    c.translate(jx - this.cam, jy);

    for (const p of w.projs) if (p.k === 'hole' || p.k === 'shock' || p.k === 'crack') this.drawFloorProj(p, time);

    const things: { z: number; draw: () => void }[] = [];
    for (const f of w.fighters) things.push({ z: f.z + (f.st === 'dead' || f.st === 'down' ? -6 : 0), draw: () => this.drawFighter(w, f, time, v) });
    for (const p of w.projs) if (p.k === 'stone' || p.k === 'ball' || p.k === 'steam') things.push({ z: p.z + 1, draw: () => this.drawAirProj(p, time) });
    for (const i of w.items) if (i.st !== 'held') things.push({ z: i.z, draw: () => this.drawItem(i) });
    things.sort((a, b) => a.z - b.z);
    for (const t of things) t.draw();
    this.drawBits();
    c.restore();
    this.arena.front(c, this.cam, time);
    if (v.hud) this.drawHud(w, time, v);
    for (const id of this.trails.keys()) if (!w.projs.some((p) => p.id === id)) this.trails.delete(id);
  }

  private follow(w: World, focus: number) {
    let lo = Infinity, hi = -Infinity;
    const me = w.fighters[focus];
    for (const f of w.fighters) if (f.hp > 0 || f === me) { lo = Math.min(lo, f.x); hi = Math.max(hi, f.x); }
    if (lo === Infinity) return;
    let want = (lo + hi) / 2;
    if (me && hi - lo > VIEW_W * 0.72) want = me.x + Math.sign(want - me.x) * Math.min(Math.abs(want - me.x), 230);
    else if (!me && hi - lo > VIEW_W * 0.8) {
      const people = w.fighters.filter((f) => !f.bot && f.hp > 0);
      if (people.length) want = people.reduce((s, f) => s + f.x, 0) / people.length;
    }
    const cam = Math.max(0, Math.min(WORLD_W - VIEW_W, want - VIEW_W / 2));
    this.cam += (cam - this.cam) * 0.08;
  }

  private at(o: { x: number; y: number; z: number }): [number, number] {
    return [o.x, GROUND_Y + o.z * DEPTH - o.y];
  }

  private shadow(x: number, z: number, y: number, r: number) {
    const c = this.c;
    const s = Math.max(0.35, 1 - y / 260);
    c.fillStyle = `rgba(30,48,84,${0.34 * s})`;
    c.beginPath(); c.ellipse(x, GROUND_Y + z * DEPTH + 1, r * s, r * 0.3 * s, 0, 0, 7); c.fill();
  }

  private drawFighter(w: World, f: Fighter, time: number, v: ViewOptions) {
    const c = this.c;
    const p = this.poses.get(f.slot) ?? restPose(f.kind);
    const [x, y] = this.at(f);
    this.shadow(f.x, f.z, f.y, 27);
    const person = f.slot < w.cfg.players.length;
    if (person && f.hp > 0) {
      c.strokeStyle = SLOT_COLORS[f.slot];
      c.lineWidth = 2.5;
      c.globalAlpha = 0.9;
      c.beginPath(); c.ellipse(f.x, GROUND_Y + f.z * DEPTH + 1, 29, 9.5, 0, 0, 7); c.stroke();
      c.globalAlpha = 1;
    }

    const struck = f.stop > 0 && (f.st === 'hurt' || f.st === 'fall');
    if (f.inv > 0 && f.st === 'idle' && Math.floor(time * 20) % 2) c.globalAlpha = 0.55;
    c.save();
    c.translate(x + (struck ? (Math.random() - 0.5) * 6 : 0), y);
    c.scale(f.face, 1);
    drawPuppet(c, f.kind, p, {
      time, flash: struck && f.stop > 4, grounded: f.y === 0,
      variant: w.fighters.filter((q) => q.kind === f.kind && q.slot < f.slot).length,
      spin: f.kind === 3 && f.st === 'attack' && f.move === 's1' && f.t < 50,
    });
    c.restore();
    c.globalAlpha = 1;

    if (f.held) {
      const it = w.items.find((i) => i.id === f.held);
      if (it) this.drawItem(it);
    }
    if (f.st === 'frozen') this.drawIce(x, y, f, time);
    if (f.kind === 3 && f.st === 'attack' && f.move === 's1' && f.t < 48) {
      c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 3;
      for (let i = 0; i < 3; i++) { const a = f.t * 0.55 + i * 2.1; c.beginPath(); c.ellipse(x, y - 24 - i * 18, 46, 11, 0, a, a + 1.7); c.stroke(); }
    }
    if (f.hp > 0 && v.hud) this.drawTag(f, x, y, person ? v.labels[f.slot] ?? '' : '');
  }

  private drawTag(f: Fighter, x: number, y: number, label: string) {
    const c = this.c;
    const top = y - (f.st === 'down' || f.st === 'fall' ? 52 : f.held ? 150 : 124);
    const max = ROSTER[f.kind].hp;
    c.fillStyle = '#0d1526'; c.fillRect(x - 24, top - 2, 48, 9);
    c.fillStyle = label ? SLOT_COLORS[f.slot] : '#ff5d50';
    c.fillRect(x - 22, top, 44 * (f.hp / max), 5);
    if (label) {
      c.font = `700 14px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.lineWidth = 3.5; c.strokeStyle = '#0d1526'; c.strokeText(label, x, top - 6); c.fillText(label, x, top - 6);
    }
    if (f.st === 'block' || f.guard < GUARD_MAX * 0.6) {
      c.fillStyle = '#0d1526'; c.fillRect(x - 24, top + 6, 48, 5);
      c.fillStyle = '#a9d0ff'; c.fillRect(x - 22, top + 7, 44 * (Math.max(0, f.guard) / GUARD_MAX), 3);
    }
  }

  private drawIce(x: number, y: number, f: Fighter, time: number) {
    const c = this.c;
    const wob = f.t > f.stun - 25 ? Math.sin(time * 60) * 1.6 : 0;
    c.save(); c.translate(x + wob, y);
    c.beginPath(); c.moveTo(-30, 2); c.lineTo(-35, -42); c.lineTo(-22, -92); c.lineTo(4, -108); c.lineTo(27, -90); c.lineTo(35, -38); c.lineTo(29, 3); c.closePath();
    c.fillStyle = 'rgba(150,226,250,.5)'; c.fill(); c.strokeStyle = 'rgba(240,253,255,.95)'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke();
    c.lineWidth = 2; c.beginPath(); c.moveTo(-22, -92); c.lineTo(-10, -50); c.lineTo(-18, 0); c.moveTo(-10, -50); c.lineTo(20, -66); c.stroke();
    c.restore();
  }

  private drawFloorProj(p: Proj, time: number) {
    const c = this.c;
    const y = GROUND_Y + p.z * DEPTH;
    if (p.k === 'hole') {
      const open = Math.min(1, p.t / 30);
      const fade = Math.min(1, p.life / 40);
      c.globalAlpha = fade;
      c.fillStyle = '#eef8ff'; c.beginPath(); c.ellipse(p.x, y, 38 * open, 15 * open, 0, 0, 7); c.fill();
      c.fillStyle = '#0e3a5c'; c.beginPath(); c.ellipse(p.x, y + 1, 31 * open, 11 * open, 0, 0, 7); c.fill();
      c.strokeStyle = 'rgba(140,214,240,.7)'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(p.x + Math.sin(time * 2) * 3, y + 2, 17 * open, 5 * open, 0, 0.4, 3.4); c.stroke();
      c.strokeStyle = '#5a4030'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(p.x + 30, y - 3); c.lineTo(p.x + 30, y - 32 * open); c.stroke();
      c.fillStyle = SLOT_COLORS[p.owner]; c.beginPath(); c.moveTo(p.x + 30, y - 32 * open); c.lineTo(p.x + 47, y - 26 * open); c.lineTo(p.x + 30, y - 20 * open); c.fill();
      c.globalAlpha = 1;
    } else if (p.k === 'shock') {
      const r = projHalfWidth('shock', p.t);
      c.globalAlpha = Math.max(0, p.life / 16);
      c.strokeStyle = '#ffffff'; c.lineWidth = 9; c.beginPath(); c.ellipse(p.x, y, r, r * 0.36, 0, 0, 7); c.stroke();
      c.strokeStyle = ACCENT[3]; c.lineWidth = 3; c.beginPath(); c.ellipse(p.x, y, r * 0.86, r * 0.3, 0, 0, 7); c.stroke();
      c.globalAlpha = 1;
    } else {
      const tr = this.trail(p, 16);
      const d = Math.sign(p.vx);
      for (let i = 0; i < tr.length; i++) {
        const q = tr[i];
        const size = (1 - i / tr.length) * 30 + 6;
        const qy = GROUND_Y + q.z * DEPTH;
        const tilt = ((q.x * 7) % 11) - 5;
        c.beginPath(); c.moveTo(q.x - 7, qy + 3); c.lineTo(q.x + d * 5 + tilt * 0.6, qy - size); c.lineTo(q.x + 8, qy + 3); c.closePath();
        c.fillStyle = i % 2 ? '#a9e8fa' : '#e6faff'; c.fill(); c.strokeStyle = '#4d9fc4'; c.lineWidth = 1.5; c.stroke();
      }
    }
  }

  private trail(p: Proj, n: number) {
    const t = this.trails.get(p.id) ?? [];
    this.trails.set(p.id, t);
    if (!t.length || Math.abs(t[0].x - p.x) > 5) t.unshift({ x: p.x, z: p.z });
    if (t.length > n) t.length = n;
    return t;
  }

  private drawAirProj(p: Proj, time: number) {
    const c = this.c;
    const [x, y] = this.at(p);
    if (p.k === 'steam') {
      const a = Math.min(1, p.life / 26) * Math.min(1, p.t / 5);
      const spread = Math.min(1, p.t / 10);
      for (let i = 0; i < 20; i++) {
        const ang = i * 2.4, r = spread * (24 + ((i * 37) % 74));
        const px = x + Math.cos(ang) * r, py = y - 20 - ((i * 29) % 82) * spread - p.t * 0.35 + Math.sin(time * 4 + i) * 3;
        c.fillStyle = i % 4 === 0 ? `rgba(255,190,140,${0.34 * a})` : `rgba(248,250,255,${0.4 * a})`;
        c.beginPath(); c.arc(px, py, 20 + ((i * 13) % 14) * spread, 0, 7); c.fill();
      }
      return;
    }
    this.shadow(p.x, p.z, p.y, 13);
    if (p.k === 'stone') {
      c.fillStyle = 'rgba(255,130,50,.3)'; c.beginPath(); c.arc(x, y - 9, 19, 0, 7); c.fill();
      c.save(); c.translate(x, y - 9); c.rotate(p.t * 0.25);
      c.beginPath(); c.moveTo(-10, -3); c.lineTo(-4, -10); c.lineTo(7, -8); c.lineTo(11, 2); c.lineTo(4, 10); c.lineTo(-8, 7); c.closePath();
      c.fillStyle = '#4a3438'; c.fill(); c.strokeStyle = '#ff8a3c'; c.lineWidth = 3; c.stroke();
      c.beginPath(); c.moveTo(-5, 2); c.lineTo(1, -2); c.lineTo(6, 3); c.strokeStyle = '#ffd15c'; c.lineWidth = 2; c.stroke();
      c.restore();
      return;
    }
    const tr = this.trail(p, 12);
    const color = SLOT_COLORS[p.owner];
    for (let i = tr.length - 1; i > 0; i--) {
      c.globalAlpha = (1 - i / tr.length) * 0.5; c.fillStyle = color;
      c.beginPath(); c.arc(tr[i].x, GROUND_Y + tr[i].z * DEPTH - p.y - 14, 13 * (1 - i / tr.length) + 2, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    c.save(); c.translate(x, y - 14); c.rotate(p.x * 0.05);
    c.beginPath(); c.arc(0, 0, 13, 0, 7); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = '#141a2c'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#141a2c'; c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 1.2566; c.lineTo(Math.cos(a) * 5.5, Math.sin(a) * 5.5); } c.fill();
    c.lineWidth = 2; for (let i = 0; i < 5; i++) { const a = i * 1.2566; c.beginPath(); c.moveTo(Math.cos(a) * 5.5, Math.sin(a) * 5.5); c.lineTo(Math.cos(a) * 12, Math.sin(a) * 12); c.stroke(); }
    c.restore();
  }

  private drawItem(it: Item) {
    const c = this.c;
    const [x, y] = this.at(it);
    if (it.st !== 'held') this.shadow(it.x, it.z, it.y, it.k === 'crate' ? 26 : 14);
    c.save(); c.translate(x, y); c.lineJoin = 'round';
    if (it.k === 'crate') {
      if (it.st === 'thrown') { c.translate(0, -19); c.rotate(it.t * 0.2); c.translate(0, 19); }
      c.fillStyle = '#c08a4e'; c.strokeStyle = '#141a2c'; c.lineWidth = 3.5;
      c.fillRect(-21, -38, 42, 38); c.strokeRect(-21, -38, 42, 38);
      c.strokeStyle = '#8a5a2c'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-19, -26); c.lineTo(19, -26); c.moveTo(-19, -13); c.lineTo(19, -13); c.stroke();
      c.strokeStyle = '#e0b277'; c.lineWidth = 5; c.beginPath(); c.moveTo(-16, -34); c.lineTo(16, -4); c.stroke();
      if (it.hp < 3) { c.strokeStyle = '#141a2c'; c.lineWidth = 2; c.beginPath(); c.moveTo(-8, -37); c.lineTo(-2, -24); c.lineTo(-10, -14); if (it.hp < 2) { c.moveTo(18, -8); c.lineTo(6, -14); c.lineTo(9, -26); } c.stroke(); }
      c.fillStyle = '#f2f7fd'; c.fillRect(-20, -41, 40, 5);
    } else {
      c.translate(0, -8); c.rotate(-0.25);
      c.lineCap = 'round'; c.strokeStyle = '#141a2c'; c.lineWidth = 15; c.beginPath(); c.moveTo(-12, 0); c.quadraticCurveTo(0, 6, 12, 0); c.stroke();
      c.strokeStyle = '#b5482a'; c.lineWidth = 10; c.stroke();
      c.strokeStyle = '#ffd23f'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-10, -1); c.lineTo(-5, 3); c.lineTo(0, 0); c.lineTo(5, 3); c.lineTo(10, -1); c.stroke();
    }
    c.restore();
  }

  private drawBits() {
    const c = this.c;
    for (const b of this.bits) {
      const [x, y] = this.at(b);
      const a = Math.max(0, b.life / b.max);
      c.globalAlpha = b.shape === 'puff' ? a * 0.7 : Math.min(1, a * 1.6);
      c.fillStyle = c.strokeStyle = b.color;
      if (b.shape === 'ring') { c.lineWidth = 5 * a + 1; c.beginPath(); c.arc(x, y, b.size, 0, 7); c.stroke(); }
      else if (b.shape === 'star') {
        c.save(); c.translate(x, y); c.rotate(b.spin); c.beginPath();
        for (let i = 0; i < 12; i++) { const r = b.size * (i % 2 ? 0.36 : 1) * (0.5 + a * 0.5); c.lineTo(Math.cos(i * 0.5236) * r, Math.sin(i * 0.5236) * r); }
        c.closePath(); c.fill(); c.restore();
      } else if (b.shape === 'shard') {
        c.save(); c.translate(x, y); c.rotate(b.spin + b.life * 0.2); c.fillRect(-b.size / 2, -b.size / 5, b.size, b.size / 2.5); c.restore();
      } else { c.beginPath(); c.arc(x, y, b.shape === 'puff' ? b.size * (1.4 - a * 0.6) : b.size * a, 0, 7); c.fill(); }
    }
    c.globalAlpha = 1;
  }

  // -------------------------------------------------------------- HUD

  private drawHud(w: World, time: number, v: ViewOptions) {
    const c = this.c;
    w.cfg.players.forEach((_, i) => this.drawPanel(w.fighters[i], i, time, w, v.labels[i] ?? `P${i + 1}`));

    const coop = w.cfg.mode === 'coop';
    const left = w.fighters.filter((f) => f.bot && f.hp > 0).length;
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    this.text(coop ? `Wave ${w.round}` : `Round ${w.round}`, VIEW_W / 2, 32, 22, '#ffffff');
    if (w.fighters.some((f) => f.bot)) this.text(coop ? `${left} left to beat` : `${left} bots standing`, VIEW_W / 2, 50, 14, '#c5d6ee');

    if (w.phase === 'ready') {
      const go = w.phaseT > 70;
      this.banner(go ? 'Ready…' : coop ? `Wave ${w.round}` : `Round ${w.round}`, '', 1);
    } else if (w.phase === 'fight' && w.phaseT < 34) this.banner('Fight!', '', 1 + w.phaseT * 0.006, 1 - Math.max(0, w.phaseT - 18) / 16);
    else if (w.phase === 'ko') {
      const who = w.winner < 0 ? 'Nobody is left standing' : coop ? (w.winner === 0 ? 'Yard cleared!' : 'Beaten by the bots') : `${this.nameOf(w, v)} takes the round`;
      this.banner('Knockout!', w.phaseT > 45 ? who : '', 1);
    } else if (w.phase === 'match') {
      this.banner(coop ? `You reached wave ${w.round}` : `${this.nameOf(w, v)} wins the match!`, w.phaseT > 80 ? 'Press Attack to play again' : '', 0.74);
    }
  }

  private nameOf(w: World, v: ViewOptions) {
    const f = w.fighters.find((q) => q.team === w.winner);
    if (!f) return 'Nobody';
    return f.slot < w.cfg.players.length ? `${v.labels[f.slot]} (${ROSTER[f.kind].name})` : `${ROSTER[f.kind].name} (bot)`;
  }

  private text(s: string, x: number, y: number, size: number, fill: string, weight = 800) {
    const c = this.c;
    c.font = `${weight} ${size}px ${FONT}`;
    c.lineJoin = 'round'; c.lineWidth = size * 0.24; c.strokeStyle = '#0d1526';
    c.strokeText(s, x, y); c.fillStyle = fill; c.fillText(s, x, y);
  }

  private banner(big: string, small: string, scale: number, alpha = 1) {
    const c = this.c;
    c.save(); c.globalAlpha = Math.max(0, alpha); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.translate(VIEW_W / 2, 190); c.scale(scale, scale); this.text(big, 0, 0, 68, '#ffcf5a', 900); c.restore();
    if (small) { c.textAlign = 'center'; this.text(small, VIEW_W / 2, 232, 26, '#ffffff'); }
  }

  private drawPanel(f: Fighter, i: number, time: number, w: World, label: string) {
    const c = this.c;
    const def = ROSTER[f.kind];
    const right = i === 1;
    const W = 300;
    const x0 = right ? VIEW_W - W - 14 : 14;
    const X = (x: number, wd = 0) => (right ? x0 + W - x - wd : x0 + x);
    c.fillStyle = 'rgba(13,21,38,.72)'; c.beginPath(); c.roundRect(x0, 12, W, 62, 10); c.fill();
    c.strokeStyle = SLOT_COLORS[i]; c.lineWidth = 2.5; c.stroke();
    c.save(); c.beginPath(); c.roundRect(X(6, 50), 18, 50, 50, 8); c.fillStyle = '#2b4468'; c.fill(); c.clip();
    c.translate(X(6, 50) + 25, 48); c.scale(right ? -1.05 : 1.05, 1.05); drawPortrait(c, f.kind, time);
    if (f.hp <= 0) { c.fillStyle = 'rgba(13,21,38,.65)'; c.fillRect(-40, -60, 90, 90); }
    c.restore();

    c.textAlign = right ? 'right' : 'left'; c.textBaseline = 'alphabetic';
    c.font = `800 15px ${FONT}`; c.fillStyle = SLOT_COLORS[i]; c.fillText(label, X(66), 31);
    const lw = c.measureText(label).width;
    c.fillStyle = '#ffffff'; c.fillText(def.name, right ? X(66) - lw - 7 : X(66) + lw + 7, 31);

    const bw = W - 76;
    const hp = f.hp / def.hp;
    c.fillStyle = '#26344f'; c.fillRect(X(66, bw), 37, bw, 14);
    c.fillStyle = hp > 0.3 ? '#ff9f43' : '#ff4d4d'; c.fillRect(X(66, bw * hp), 37, bw * hp, 14);
    const mp = f.mp / MP_MAX;
    c.fillStyle = '#26344f'; c.fillRect(X(66, bw), 55, bw, 8);
    c.fillStyle = '#5ab8ff'; c.fillRect(X(66, bw * mp), 55, bw * mp, 8);
    // Marks show how much energy each special needs.
    for (const m of ['s1', 's2']) { const q = ((def.moves[m].cost ?? 0) / MP_MAX) * bw; c.fillStyle = f.mp >= (def.moves[m].cost ?? 0) ? '#ffffff' : '#7f93b5'; c.fillRect(X(66 + q, 2), 54, 2, 10); }
    if (w.cfg.mode === 'versus') {
      for (let n = 0; n < WINS_NEEDED; n++) {
        c.beginPath(); c.arc(X(W - 14 - n * 14), 26, 4.6, 0, 7); c.fillStyle = n < w.wins[f.team] ? '#ffcf5a' : '#33456a'; c.fill();
      }
    }
  }
}

export { VIEW_H, VIEW_W };
