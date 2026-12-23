import { cloneWorld, createWorld, hashWorld, step } from '../sim/engine';
import type { MatchConfig, SimEvent, World } from '../sim/types';

// Rollback netcode for two players.
// Each side simulates immediately, guessing that the other player keeps holding the same buttons.
// When the real buttons arrive and the guess was wrong, we rewind to that frame and replay.

export interface InputPacket {
  t: 'i';
  /** match number, so late packets from the previous match are ignored */
  m: number;
  /** first frame in d */
  s: number;
  d: number[];
  /** how many of the receiver's inputs we have */
  a: number;
  /** sender's current frame, and how far ahead it believes it is */
  f: number;
  v: number;
  /** latest confirmed state fingerprint */
  hf: number;
  h: number;
  /** round-trip measurement: sender's clock, and the last clock value it received */
  p: number;
  q: number;
}

export interface RollbackOptions {
  match: number;
  localSlot: 0 | 1;
  delay: number;
  maxRollback: number;
  send: (p: InputPacket) => void;
  now: () => number;
}

const RING = 64;
const HASH_EVERY = 30;

export class RollbackSession {
  world: World;
  /** number of frames simulated so far, guesses included */
  frame = 0;
  desync = false;
  stalled = false;
  rtt = 0;
  rollbacks = 0;
  deepest = 0;
  lastHeard: number;

  private local: number[] = [];
  private remote: number[] = [];
  private guessed: number[] = [];
  private saved: World[] = new Array(RING);
  private wrongFrom = -1;
  private acked = 0;
  private remoteFrame = 0;
  private remoteLead = 0;
  private lead = 0;
  private sinceSkip = 0;
  private echo = 0;
  private hashes = new Map<number, number>();
  private hashDue = HASH_EVERY;
  private lastHash: [number, number] = [0, 0];
  private seen = new Map<string, number>();

  constructor(cfg: MatchConfig, private o: RollbackOptions) {
    this.world = createWorld(cfg);
    for (let i = 0; i < o.delay; i++) {
      this.local.push(0);
      this.remote.push(0);
    }
    this.lastHeard = o.now();
  }

  /** Advance one frame. Returns the events that have not been shown yet. */
  tick(input: number): SimEvent[] {
    const events: SimEvent[] = [];
    this.repair(events);
    this.checkHashes();

    this.lead = this.lead * 0.9 + (this.frame - this.remoteFrame) * 0.1;
    this.sinceSkip++;
    const tooFarAhead = this.frame - this.remote.length >= this.o.maxRollback;
    const drifting = this.sinceSkip > 12 && (this.lead - this.remoteLead) / 2 > 0.9;
    this.stalled = tooFarAhead;
    if (tooFarAhead || drifting) {
      this.sinceSkip = 0;
      this.transmit();
      return events;
    }

    while (this.local.length <= this.frame + this.o.delay) this.local.push(input);
    this.advance(events);
    this.transmit();
    return events;
  }

  receive(p: InputPacket) {
    if (p.m !== this.o.match) return;
    this.lastHeard = this.o.now();
    this.echo = p.p;
    if (p.q > 0) {
      const sample = Math.max(0, this.o.now() - p.q);
      this.rtt = this.rtt === 0 ? sample : this.rtt * 0.9 + sample * 0.1;
    }
    this.acked = Math.max(this.acked, p.a);
    if (p.f >= this.remoteFrame) {
      this.remoteFrame = p.f;
      this.remoteLead = p.v;
    }
    for (let i = 0; i < p.d.length; i++) {
      const f = p.s + i;
      if (f !== this.remote.length) continue; // already known, or a gap that a later packet fills
      this.remote.push(p.d[i]);
      if (f < this.frame && this.guessed[f] !== p.d[i] && this.wrongFrom < 0) this.wrongFrom = f;
    }
    if (p.hf > 0) this.compare(p.hf, p.h);
  }

  /** Frames whose inputs are known for both players. */
  get confirmed(): number {
    return Math.min(this.frame, this.remote.length);
  }

  private repair(events: SimEvent[]) {
    if (this.wrongFrom < 0) return;
    const target = this.frame;
    const depth = target - this.wrongFrom;
    this.rollbacks++;
    this.deepest = Math.max(this.deepest, depth);
    this.frame = this.wrongFrom;
    this.world = cloneWorld(this.saved[this.frame % RING]);
    this.wrongFrom = -1;
    while (this.frame < target) this.advance(events);
  }

  private advance(events: SimEvent[]) {
    const f = this.frame;
    this.saved[f % RING] = cloneWorld(this.world);
    const theirs = f < this.remote.length ? this.remote[f] : this.remote[this.remote.length - 1] ?? 0;
    this.guessed[f] = theirs;
    const mine = this.local[f];
    const inputs = this.o.localSlot === 0 ? [mine, theirs] : [theirs, mine];
    const fresh: SimEvent[] = [];
    step(this.world, inputs, fresh);
    this.frame++;
    for (const e of fresh) {
      // A replayed frame produces the same events again, so only show each one once.
      const key = `${e.k}:${e.a}:${e.b}`;
      const last = this.seen.get(key);
      if (last !== undefined && Math.abs(last - f) <= 3) continue;
      this.seen.set(key, f);
      events.push(e);
    }
  }

  private checkHashes() {
    // A frame is final once both players' inputs before it are known.
    while (this.hashDue <= this.confirmed) {
      const f = this.hashDue;
      const w = f === this.frame ? this.world : this.saved[f % RING];
      const h = hashWorld(w);
      this.hashes.set(f, h);
      this.hashes.delete(f - HASH_EVERY * 20);
      this.lastHash = [f, h];
      this.hashDue += HASH_EVERY;
    }
  }

  private compare(f: number, h: number) {
    const mine = this.hashes.get(f);
    if (mine !== undefined && mine !== h) this.desync = true;
  }

  private transmit() {
    this.o.send({
      t: 'i',
      m: this.o.match,
      s: this.acked,
      d: this.local.slice(this.acked, this.acked + 60),
      a: this.remote.length,
      f: this.frame,
      v: this.lead,
      hf: this.lastHash[0],
      h: this.lastHash[1],
      p: this.o.now(),
      q: this.echo,
    });
  }
}
