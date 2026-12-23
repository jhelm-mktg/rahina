import { describe, expect, it } from 'vitest';
import { RollbackSession, type InputPacket } from '../src/net/rollback';
import { createWorld, hashWorld, step } from '../src/sim/engine';
import type { MatchConfig } from '../src/sim/types';

const cfg: MatchConfig = { mode: 'versus', players: [2, 3], bots: 2, level: 2, seed: 99 };

function rng(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
}

/** Two sessions talking over a fake network, on a fake clock. */
function duel(o: { latency: number; jitter: number; loss: number; seconds: number; bLateStart?: number; bSlow?: number }) {
  let clock = 0;
  const r = rng(4242);
  const wire: { at: number; to: 0 | 1; p: InputPacket }[] = [];
  const recorded: number[][] = [[], []];
  const make = (slot: 0 | 1) =>
    new RollbackSession(cfg, {
      match: 1, localSlot: slot, delay: 2, maxRollback: 9, now: () => clock,
      send: (p) => {
        if (r() < o.loss) return;
        wire.push({ at: clock + o.latency + r() * o.jitter, to: slot === 0 ? 1 : 0, p: JSON.parse(JSON.stringify(p)) });
      },
    });
  const peers = [make(0), make(1)];
  const held = [0, 0];
  let stalls = 0;
  let maxGap = 0;
  const step60 = 1000 / 60;
  const next = [0, o.bLateStart ?? 0];
  while (clock < o.seconds * 1000) {
    clock += 1;
    for (let i = wire.length - 1; i >= 0; i--) {
      if (wire[i].at <= clock) {
        const [m] = wire.splice(i, 1);
        peers[m.to].receive(m.p);
      }
    }
    for (const i of [0, 1] as const) {
      if (clock < next[i]) continue;
      next[i] += i === 1 ? step60 * (o.bSlow ?? 1) : step60;
      if (r() < 0.12) held[i] = Math.floor(r() * 128);
      peers[i].tick(held[i]);
      if (peers[i].stalled) stalls++;
    }
    if (clock > 3000) maxGap = Math.max(maxGap, Math.abs(peers[0].frame - peers[1].frame));
  }
  void recorded;
  return { peers, stalls, maxGap };
}

/** Replays both players' final inputs with no network at all. */
function truth(p: RollbackSession, frames: number) {
  const { local, remote } = p as unknown as { local: number[]; remote: number[] };
  const w = createWorld(cfg);
  for (let f = 0; f < frames; f++) step(w, [local[f], remote[f]], []);
  return hashWorld(w);
}

describe('rollback', () => {
  it.each([
    ['same city', { latency: 10, jitter: 5, loss: 0 }],
    ['across Europe', { latency: 45, jitter: 20, loss: 0.02 }],
    ['bad wifi', { latency: 60, jitter: 60, loss: 0.15 }],
    ['late start', { latency: 30, jitter: 10, loss: 0.01, bLateStart: 400 }],
    ['one slow computer', { latency: 30, jitter: 10, loss: 0.01, bSlow: 1.04 }],
  ])('stays in sync: %s', (_name, net) => {
    const { peers, maxGap } = duel({ ...net, seconds: 40 });
    const [a, b] = peers;
    expect(a.desync).toBe(false);
    expect(b.desync).toBe(false);
    expect(a.confirmed).toBeGreaterThan(1500);
    expect(maxGap).toBeLessThan(14);
    // The state both sides agreed on matches a plain offline replay of the same inputs.
    const f = Math.floor((Math.min(a.confirmed, b.confirmed) - 1) / 30) * 30;
    const hash = (p: RollbackSession) => (p as unknown as { hashes: Map<number, number> }).hashes.get(f);
    expect(hash(a)).toBe(truth(a, f));
    expect(hash(b)).toBe(truth(a, f));
  });

  it('actually rolls back when there is lag, and rarely stalls', () => {
    const { peers, stalls } = duel({ latency: 45, jitter: 15, loss: 0.01, seconds: 30 });
    expect(peers[0].rollbacks).toBeGreaterThan(50);
    expect(stalls).toBeLessThan(40);
  });

  it('notices when the two games differ', () => {
    let clock = 0;
    const q: InputPacket[][] = [[], []];
    const mk = (slot: 0 | 1) => new RollbackSession(cfg, { match: 1, localSlot: slot, delay: 2, maxRollback: 9, now: () => clock, send: (p) => q[1 - slot].push(p) });
    const a = mk(0), b = mk(1);
    for (let i = 0; i < 200; i++) {
      clock += 16;
      a.tick(0); b.tick(0);
      if (i === 50) b.world.fighters[0].hp -= 1;
      for (const p of q[0].splice(0)) a.receive(p);
      for (const p of q[1].splice(0)) b.receive(p);
    }
    expect(a.desync && b.desync).toBe(true);
  });
});
