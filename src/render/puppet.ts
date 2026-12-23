import { moveOf } from '../sim/data';
import type { Fighter } from '../sim/types';

// Fighters are jointed puppets drawn in code. A pose is a list of joint angles; the
// displayed pose eases toward the wanted one, which gives us the in-between frames for free.
// Limb angles: 0 hangs straight down, positive swings forward.

type C2D = CanvasRenderingContext2D;
type Pt = [number, number];

interface PoseSpec {
  lean?: number; hx?: number; hy?: number; rot?: number; head?: number;
  af?: Pt; ab?: Pt; lf?: Pt; lb?: Pt; tool?: number; sx?: number;
  /** how much a raised, straight limb stretches at the moment of impact */
  ext?: number;
}
export type Pose = number[];

const pose = (p: PoseSpec): Pose => {
  const af = p.af ?? [0.5, 1.2], ab = p.ab ?? [-0.2, 1], lf = p.lf ?? [0.28, 0.2], lb = p.lb ?? [-0.28, 0.2];
  return [p.lean ?? 0.08, p.hx ?? 0, p.hy ?? 0, p.rot ?? 0, p.head ?? 0, ...af, ...ab, ...lf, ...lb, p.tool ?? 0, p.sx ?? 1, p.ext ?? 0];
};

const INK = '#141a2c';

interface Look {
  skin: string; shade: string; top: string; sleeve: string; leg: string; boot: string;
  body: number; arm: number; thigh: number; hair: string;
}
const LOOKS: Look[] = [
  { skin: '#f0a583', shade: '#d98263', top: '#f0a583', sleeve: '#f0a583', leg: '#f0a583', boot: '#6b4a35', body: 32, arm: 11, thigh: 13, hair: '#7d5a44' },
  { skin: '#e8c3a4', shade: '#c99d7d', top: '#1f8a8c', sleeve: '#1f8a8c', leg: '#2c3b57', boot: '#d9642c', body: 31, arm: 13, thigh: 13, hair: '#2f2b33' },
  { skin: '#9a6242', shade: '#7c4b30', top: '#f4cf3a', sleeve: '#6a3fa0', leg: '#9a6242', boot: '#f2f5fa', body: 22, arm: 8, thigh: 10, hair: '#2a1b18' },
  { skin: '#f3c9a8', shade: '#d9a37e', top: '#f7f3e8', sleeve: '#f7f3e8', leg: '#ece6d6', boot: '#3a2a2a', body: 22, arm: 9, thigh: 10, hair: '#b9532a' },
];
/** Outfit colour swaps for the second, third... copy of a fighter in the same match. */
const OUTFITS: Record<string, string>[][] = [
  [{}, { '#3f6fb5': '#b5485f', '#a9b0b8': '#6f7f5c', '#c8452f': '#f2c14b' }, { '#3f6fb5': '#3d8f5a', '#a9b0b8': '#7b6a8f', '#c8452f': '#8fe3c0' }, { '#3f6fb5': '#e0922f', '#a9b0b8': '#4d5a75', '#c8452f': '#ff9f43' }],
  [{}, { '#1f8a8c': '#8d3f72', '#d9642c': '#f0c24a' }, { '#1f8a8c': '#4a5fb0', '#d9642c': '#e05a6e' }, { '#1f8a8c': '#5d7a35', '#d9642c': '#e8e2d2' }],
  [{}, { '#f4cf3a': '#e8f0fa', '#6a3fa0': '#c23b3b' }, { '#f4cf3a': '#5fc6a0', '#6a3fa0': '#234a6b' }, { '#f4cf3a': '#f08a5a', '#6a3fa0': '#2f5b3c' }],
  [{}, { '#b3243c': '#2f5fa8', '#1f5b45': '#e8e2d2', '#2a2140': '#24508a' }, { '#b3243c': '#5a3f8f', '#1f5b45': '#e07f4a', '#2a2140': '#4a3380' }, { '#b3243c': '#2c7a55', '#1f5b45': '#f2c14b', '#2a2140': '#1f5b45' }],
];
export const ACCENT = ['#ff8a3c', '#59d4e6', '#f4cf3a', '#e0506e'];

const STANCE: PoseSpec[] = [
  { lean: 0.02, af: [0.75, 1.5], ab: [-0.35, 0.7], lf: [0.3, 0.15], lb: [-0.3, 0.15], tool: 0.5 },
  { lean: 0.1, af: [0.55, 1.0], ab: [0.25, 1.35], lf: [0.32, 0.25], lb: [-0.32, 0.25], tool: 0.3 },
  { lean: 0.12, af: [0.5, 1.3], ab: [-0.55, 0.9], lf: [0.4, 0.4], lb: [-0.4, 0.45] },
  { lean: -0.04, af: [-0.75, 1.75], ab: [-0.5, 1.6], lf: [0.22, 0.1], lb: [-0.2, 0.1] },
];

/** [wind-up, strike] per fighter and move */
const STRIKES: Record<string, [PoseSpec, PoseSpec]>[] = [
  {
    a1: [{ lean: -0.12, af: [-1.1, 0.9], ab: [0.5, 0.8] }, { lean: 0.3, af: [1.55, 0.05], ab: [-0.8, 0.6], lf: [0.5, 0.2], lb: [-0.45, 0.1] }],
    a2: [{ lean: -0.1, af: [2.6, 0.6] }, { lean: 0.34, af: [1.1, 0.05], ab: [-0.9, 0.5], lf: [0.5, 0.25], lb: [-0.45, 0.1] }],
    a3: [{ lean: -0.32, af: [3.4, 0.2], ab: [2.6, 0.5] }, { lean: 0.6, af: [0.95, 0], ab: [0.4, 0.4], lf: [0.75, 0.5], lb: [-0.6, 0.1] }],
    runatk: [{ lean: 0.1, af: [-0.8, 0.5], ab: [-1, 0.5] }, { lean: -0.38, hx: 16, af: [-1.1, 0.4], ab: [-1.2, 0.4], lf: [0.2, 0.4], lb: [-0.7, 0.3] }],
    airatk: [{ lean: 0.2, rot: 0.5, af: [2.4, 0.2], ab: [2.2, 0.2] }, { lean: 0.1, rot: 1.25, af: [2.5, 0.1], ab: [2.2, 0.1], lf: [-0.2, 0.3], lb: [-0.4, 0.4] }],
    s1: [{ lean: 0.62, af: [0.15, 0.2], ab: [-0.6, 0.6], lf: [0.6, 0.7], lb: [-0.4, 0.4] }, { lean: -0.1, af: [2.0, 0.05], ab: [-0.9, 0.5], lf: [0.45, 0.2] }],
    s2: [{ lean: 0.35, af: [0.4, 0.4], ab: [0.3, 0.6], lf: [0.5, 0.7], lb: [-0.4, 0.6] }, { lean: -0.2, af: [2.7, 0.1], ab: [-2.5, -0.1], lf: [0.45, 0.2], lb: [-0.45, 0.2], head: -0.2 }],
  },
  {
    a1: [{ lean: -0.1, af: [-0.7, 1.7], ab: [-0.9, 2], tool: 0 }, { lean: 0.3, af: [1.45, 0.05], ab: [1.1, 0.4], tool: 0, lf: [0.6, 0.3], lb: [-0.5, 0.1] }],
    a2: [{ lean: 0, af: [-0.6, 1.5], ab: [-0.9, 1.8], tool: 0 }, { lean: 0.42, af: [1.2, 0.05], ab: [0.9, 0.4], tool: 0, lf: [0.65, 0.4], lb: [-0.55, 0.1] }],
    a3: [{ lean: -0.35, af: [-1.9, 0.1], ab: [-1.4, 0.3], tool: 0 }, { lean: 0.35, af: [1.75, 0], ab: [1.4, 0.2], tool: 0, lf: [0.7, 0.4], lb: [-0.6, 0.1] }],
    runatk: [{ lean: -0.4, lf: [0.9, 0.5] }, { lean: -1.05, hx: 4, ext: 0.25, af: [-0.6, 0.3], ab: [-1.1, 0.2], lf: [1.28, 0.05], lb: [1.1, 1.5] }],
    airatk: [{ lean: -0.2, af: [2.8, 0.3], ab: [2.5, 0.4], tool: 0, lf: [0.7, 1.3], lb: [-0.1, 1.2] }, { lean: 0.45, af: [0.95, 0], ab: [0.7, 0.2], tool: 0, lf: [0.5, 1.2], lb: [-0.5, 1] }],
    s1: [{ lean: -0.3, af: [2.9, 0.2], ab: [2.6, 0.3], tool: 0 }, { lean: 0.65, af: [0.6, 0], ab: [0.45, 0.2], tool: 0, lf: [0.8, 0.7], lb: [-0.6, 0.2] }],
    s2: [{ lean: 0.1, af: [1.6, 0.4], ab: [1.4, 0.6], tool: -1.6 }, { lean: 0.42, af: [1.0, 0.2], ab: [0.8, 0.6], tool: -1.15, lf: [0.6, 0.7], lb: [-0.5, 0.5] }],
  },
  {
    a1: [{ lean: -0.1, lf: [1.1, 1.9] }, { lean: -0.32, hx: 12, ext: 0.35, af: [-0.5, 0.8], ab: [0.7, 1], lf: [1.35, 0.02], lb: [-0.15, 0.1] }],
    a2: [{ lean: 0.1, lb: [-0.7, 1.4] }, { lean: -0.4, hx: 12, ext: 0.35, af: [-0.8, 0.6], ab: [0.8, 0.8], lb: [1.7, 0.02], lf: [-0.12, 0.1] }],
    a3: [{ lean: 0.2, lf: [-0.6, 1.5] }, { lean: -0.68, hx: 12, ext: 0.45, af: [-1.2, 0.4], ab: [0.4, 0.8], lf: [1.92, 0], lb: [-0.1, 0.05] }],
    runatk: [{ lean: -0.4, lf: [0.9, 0.5] }, { lean: -1.1, hx: 4, ext: 0.3, af: [-0.8, 0.2], ab: [-1.3, 0.2], lf: [1.3, 0.02], lb: [0.9, 1.6] }],
    airatk: [{ lean: 0.1, lf: [1, 1.8], lb: [0.3, 1.8] }, { lean: -0.4, hx: 6, ext: 0.35, af: [-0.9, 0.5], ab: [0.6, 0.8], lf: [1.4, 0], lb: [0.4, 1.8] }],
    s1: [{ lean: 0.2, lb: [-1.15, 1.2], af: [0.9, 0.6], ab: [-1, 0.4] }, { lean: -0.38, lb: [1.5, 0], lf: [-0.15, 0.1], af: [-0.9, 0.5], ab: [0.8, 0.5] }],
    s2: [{ lean: 0.1, hy: -8, lf: [0.6, 1.1], lb: [0.1, 1.1] }, { lean: -0.3, ext: 0.5, af: [-1.4, 0.2], ab: [-1.7, 0.2], lf: [2.3, 0], lb: [0.8, 1.2] }],
  },
  {
    a1: [{ lean: 0, af: [-0.5, 1.8] }, { lean: 0.3, hx: 7, ext: 0.4, af: [1.5, 0.02], ab: [-0.9, 1.2], lf: [0.45, 0.2] }],
    a2: [{ lean: 0.05, ab: [-0.6, 1.8] }, { lean: 0.36, hx: 9, ext: 0.45, ab: [1.5, 0.02], af: [-0.8, 1.4], lf: [0.4, 0.2] }],
    a3: [{ lean: -0.1, lf: [0.9, 1.6] }, { lean: -0.3, hx: 7, ext: 0.35, lf: [1.25, 0.02], af: [-0.9, 0.4], ab: [0.9, 0.6] }],
    a4: [{ lean: 0.2, lb: [-0.6, 0.9], af: [2.6, 0.2] }, { lean: -0.55, hx: 11, ext: 0.5, lb: [2.0, 0], lf: [-0.1, 0], af: [2.5, 0.2], ab: [-1.7, 0.1] }],
    runatk: [{ lean: 0.1, lf: [1, 1.6], lb: [0.2, 1.4] }, { lean: -0.25, hx: 4, ext: 0.35, lf: [1.4, 0], lb: [0.35, 1.9], af: [2.4, 0.2], ab: [-1.6, 0.2] }],
    airatk: [{ lean: 0, lf: [1.2, 1.9], lb: [0.9, 1.9] }, { lean: -0.15, hx: 4, ext: 0.55, lf: [0.95, 0], lb: [0.55, 0.1], af: [2.4, 0.2], ab: [-2.2, 0.1] }],
    s1: [{ lean: 0, af: [1.5, 0], ab: [-1.5, 0] }, { lean: 0, ext: 0.4, af: [1.57, 0], ab: [-1.57, 0], lf: [0.12, 0.05], lb: [0.3, 1.1] }],
    s2: [{ lean: 0.05, af: [2.8, 0.1], ab: [-2.8, 0], lf: [1.2, 2], lb: [0.8, 2] }, { lean: 0, af: [2.5, 0.1], ab: [-2.5, 0], lf: [0.12, 0], lb: [-0.12, 0] }],
    stomp: [{ lean: 0.3, af: [1.2, 0.2], ab: [-1.2, 0], lf: [0.8, 1.4], lb: [-0.2, 1.4] }, { lean: 0.35, af: [1, 0.2], ab: [-1, 0], lf: [0.9, 1.5], lb: [-0.2, 1.5] }],
  },
];

/** Everyone swings a picked-up weapon the same way. */
const SWING: [PoseSpec, PoseSpec] = [
  { lean: -0.28, af: [3.3, 0.3], ab: [2.5, 0.8], tool: 0 },
  { lean: 0.42, hx: 5, af: [1.28, 0], ab: [0.9, 0.3], lf: [0.65, 0.4], lb: [-0.55, 0.1], tool: 0 },
];

/** What pose this fighter should be in right now, and how quickly to get there. */
export function wantedPose(f: Fighter, time: number, cheer: boolean, heavy = f.held > 0): { p: Pose; k: number } {
  const base = f.held && !heavy ? { ...STANCE[f.kind], af: [0.7, 1.1] as Pt, tool: 1.1 } : STANCE[f.kind];
  const t = f.t;
  if (cheer && (f.st === 'idle' || f.st === 'walk')) {
    const b = Math.abs(Math.sin(time * 6 + f.slot));
    return { p: pose({ ...base, lean: -0.08, hy: 0, af: [2.7 + b * 0.2, 0.2], ab: [-2.7 - b * 0.2, -0.1], lf: [0.25, b * 0.5], lb: [-0.25, b * 0.5] }), k: 0.25 };
  }
  switch (f.st) {
    case 'idle':
    case 'walk': {
      const s = Math.sin(t * 0.2);
      const idle = Math.sin(time * (f.kind === 2 ? 7 : 3.4) + f.slot);
      const legs: PoseSpec = f.st === 'walk'
        ? { lf: [s * 0.55, Math.max(0, -s) * 0.8 + 0.1], lb: [-s * 0.55, Math.max(0, s) * 0.8 + 0.1] }
        : { lf: [base.lf![0], base.lf![1] + idle * 0.09], lb: [base.lb![0], base.lb![1] + idle * 0.09] };
      const arms: PoseSpec = heavy
        ? { af: [2.75, 0.25], ab: [2.95, 0.2], lean: -0.04 }
        : f.st === 'walk' && f.kind !== 1 && !f.held ? { af: [base.af![0] - s * 0.3, base.af![1]], ab: [base.ab![0] + s * 0.3, base.ab![1]] } : {};
      return { p: pose({ ...base, ...legs, ...arms }), k: 0.35 };
    }
    case 'run': {
      const s = Math.sin(t * 0.36);
      return {
        p: pose({ ...base, lean: 0.38, lf: [s * 1.0 + 0.1, Math.max(0, -s) * 1.4 + 0.25], lb: [-s * 1.0 + 0.1, Math.max(0, s) * 1.4 + 0.25], af: [-s * 0.9, 1.4], ab: [s * 0.9, 1.4] }),
        k: 0.6,
      };
    }
    case 'jump': {
      const up = f.vy > 0;
      return { p: pose({ ...base, lean: up ? 0.12 : -0.02, lf: up ? [0.9, 1.5] : [0.5, 0.6], lb: up ? [-0.1, 1.0] : [-0.3, 0.7], af: up ? [1.8, 0.5] : [1.3, 0.6], ab: up ? [-0.8, 0.6] : [-1.3, 0.3] }), k: 0.4 };
    }
    case 'leap':
      return { p: pose({ ...base, lean: 0.62, head: -0.35, lf: [1.25, 0.2], lb: [-1.05, 0.45], af: [1.9, 0.2], ab: [-1.5, 0.2] }), k: 0.65 };
    case 'land':
      return { p: pose({ ...base, lean: 0.35, lf: [0.8, 1.3], lb: [-0.1, 1.3] }), k: 0.6 };
    case 'attack': {
      const mv = moveOf(f);
      const pair = f.move === 'swing' ? SWING : STRIKES[f.kind][f.move === 'leapatk' ? (f.kind === 3 ? 'runatk' : 'airatk') : f.move];
      const from = mv.hits?.[0]?.from ?? mv.spawn?.t ?? 1;
      const last = mv.hits?.[mv.hits.length - 1]?.to ?? from + 8;
      if (f.move === 's1' && f.kind === 3) {
        const spinning = t < 50;
        return { p: pose({ ...pair[1], sx: spinning ? Math.cos(t * 0.55) : 1, ...(spinning ? {} : base) }), k: 1 };
      }
      if (f.move === 's2' && f.kind === 2) {
        const turn = Math.min(1, Math.max(0, (t - 4) / 24));
        return { p: pose({ ...(t < 3 ? pair[0] : pair[1]), rot: -turn * Math.PI * 2 }), k: t < 3 ? 0.6 : 0.75 };
      }
      if (f.move === 's2' && f.kind === 1 && t > 8 && t < 26) {
        return { p: pose({ ...pair[1], hx: Math.sin(t * 2.4) * 1.6 }), k: 0.7 };
      }
      if (t < from - 2) return { p: pose({ ...base, ...pair[0] }), k: 0.45 };
      // Pull the limb back as soon as it stops being dangerous.
      if (t <= last + 1) return { p: pose({ ...base, ...pair[1] }), k: 0.7 };
      return { p: pose(base), k: 0.38 };
    }
    case 'block':
      return { p: pose({ lean: -0.08, af: [1.3, 1.7], ab: [1.0, 1.9], lf: [0.5, 0.7], lb: [-0.4, 0.6], head: 0.15, tool: 0.6 }), k: 0.6 };
    case 'roll':
      return { p: pose({ lean: 0.9, af: [1.2, 1.5], ab: [1, 1.5], lf: [1.9, 2.2], lb: [1.7, 2.2], rot: (t / 26) * Math.PI * 2, head: 0.5 }), k: 0.9 };
    case 'hurt':
      return { p: pose({ lean: -0.42, head: -0.35, af: [0.9, 0.3], ab: [-1.1, 0.3], lf: [0.45, 0.3], lb: [-0.25, 0.5] }), k: 0.6 };
    case 'fall':
      return { p: pose({ lean: -0.2, head: -0.3, rot: f.vy > 1 ? -0.95 : -1.45, af: [2.2, 0.3], ab: [-1.7, 0.3], lf: [0.9, 0.7], lb: [0.3, 0.9] }), k: 0.28 };
    case 'down':
    case 'dead':
      return { p: pose({ lean: 0, rot: -Math.PI / 2, af: [2.3, 0.3], ab: [-0.6, 0.2], lf: [0.15, 0.2], lb: [-0.1, 0.05] }), k: 0.45 };
    case 'getup':
      return { p: pose({ ...base, lean: 0.75, lf: [1.2, 1.9], lb: [0, 1.7], af: [0.4, 0.3], rot: 0 }), k: 0.28 };
    case 'lift':
      return { p: t < 6 ? pose({ lean: 0.8, af: [0.6, 0.2], ab: [0.4, 0.3], lf: [0.9, 1.4], lb: [-0.1, 1.4] }) : heavy ? pose({ ...base, af: [2.75, 0.25], ab: [2.95, 0.2] }) : pose(base), k: 0.5 };
    case 'throw':
      return { p: t < 7 ? pose({ ...base, lean: -0.4, af: [3.3, 0.3], ab: [3.4, 0.3] }) : pose({ ...base, lean: 0.5, af: [1.4, 0.1], ab: [1.2, 0.1], lf: [0.7, 0.4], lb: [-0.6, 0.1] }), k: 0.6 };
    default:
      return { p: pose(base), k: 0.35 };
  }
}

export const restPose = (kind: number): Pose => pose(STANCE[kind]);

export function easePose(cur: Pose, to: Pose, k: number): Pose {
  // Rolls and flips wrap round, so a finished turn must not unwind backwards.
  if (Math.abs(cur[3] - to[3]) > Math.PI) cur[3] += Math.sign(to[3] - cur[3]) * Math.PI * 2;
  for (let i = 0; i < cur.length; i++) cur[i] += (to[i] - cur[i]) * k;
  return cur;
}

const along = (p: Pt, a: number, len: number): Pt => [p[0] + Math.sin(a) * len, p[1] + Math.cos(a) * len];

export interface DrawOptions {
  flash?: boolean;
  grounded?: boolean;
  time: number;
  spin?: boolean;
  variant?: number;
  /** holding a picked-up weapon instead of the fighter's own tool */
  weapon?: boolean;
}

/** Where every joint is, before the whole body is turned. Shared by the drawing and by the hitbox checks. */
function skeleton(p: Pose, grounded: boolean) {
  const [lean, hx, hy, rot, headTilt, afS, afE, abS, abE, lfH, lfK, lbH, lbK, tool, sx, ext] = p;
  // Only a limb that points forward and is nearly straight stretches, so standing legs keep their length.
  const long = (a: number, bend: number) => 1 + ext * Math.max(0, Math.sin(a)) * Math.max(0, 1 - Math.abs(bend) * 1.6);
  let hip: Pt = [hx, -38 - hy];
  const nF = long(lfH, lfK), nB = long(lbH, lbK), mF = long(afS, afE), mB = long(abS, abE);
  let kneeF = along(hip, lfH, 19 * nF), footF = along(kneeF, lfH - lfK, 19 * nF);
  let kneeB = along(hip, lbH, 19 * nB), footB = along(kneeB, lbH - lbK, 19 * nB);
  const drop = grounded ? -Math.max(footF[1], footB[1]) : 0;
  const shift = (q: Pt): Pt => [q[0], q[1] + drop];
  hip = shift(hip); kneeF = shift(kneeF); footF = shift(footF); kneeB = shift(kneeB); footB = shift(footB);
  const chest: Pt = [hip[0] + Math.sin(lean) * 29, hip[1] - Math.cos(lean) * 29];
  const ha = lean + headTilt;
  const head: Pt = [chest[0] + Math.sin(ha) * 19, chest[1] - Math.cos(ha) * 19];
  const shF: Pt = [chest[0] + 3, chest[1] + 5], shB: Pt = [chest[0] - 3, chest[1] + 5];
  const elF = along(shF, afS, 15 * mF), haF = along(elF, afS + afE, 15 * mF);
  const elB = along(shB, abS, 15 * mB), haB = along(elB, abS + abE, 15 * mB);
  const lie = Math.abs(Math.sin(rot)), upside = (1 - Math.cos(rot)) / 2;
  return {
    hip, chest, head, ha, shF, shB, elF, haF, elB, haB, kneeF, footF, kneeB, footB, rot, tool,
    grip: afS + afE + tool,
    sx: Math.abs(sx) < 0.18 ? 0.18 * (sx < 0 ? -1 : 1) : sx,
    // Turn around the middle of the body, and settle onto the ground when lying flat.
    ty: -46 + (grounded ? lie * 32 : lie * 14) - upside * 4,
  };
}

/** Length from the front hand to the tip of what it holds. */
const TOOL_TIP = [38, 50, 0, 0];
export const WEAPON_TIP = 52;

/** Drawn positions of the parts that hit and get hit: [forward, up] from the fighter's feet. */
export function bodyPoints(kind: number, p: Pose, grounded: boolean, armed = false) {
  const s = skeleton(p, grounded);
  const cos = Math.cos(s.rot), sin = Math.sin(s.rot);
  const out = (q: Pt): Pt => {
    const y = q[1] + 46;
    return [(q[0] * cos - y * sin) * s.sx, -(q[0] * sin + y * cos + s.ty)];
  };
  const toe = (k: Pt, f: Pt): Pt => { const a = Math.atan2(f[0] - k[0], f[1] - k[1]); return [f[0] + Math.cos(a) * 11, f[1] - Math.sin(a) * 11]; };
  const tip = armed ? WEAPON_TIP : TOOL_TIP[kind];
  return {
    head: out(s.head), chest: out(s.chest), hip: out(s.hip), handF: out(s.haF), handB: out(s.haB),
    footF: out(toe(s.kneeF, s.footF)), footB: out(toe(s.kneeB, s.footB)), tool: tip ? out(along(s.haF, s.grip, tip)) : null,
  };
}

/** Draws at the origin with feet at y=0, facing right. */
export function drawPuppet(c: C2D, kind: number, p: Pose, o: DrawOptions) {
  const look = LOOKS[kind];
  const outfit = OUTFITS[kind][(o.variant ?? 0) % 4];
  const col = (v: string) => (o.flash ? '#ffffff' : outfit[v] ?? v);
  const { hip, chest, head, ha, shF, shB, elF, haF, elB, haB, kneeF, footF, kneeB, footB, rot, grip, sx, ty } = skeleton(p, !!o.grounded);

  c.save();
  c.scale(sx, 1);
  c.translate(0, ty);
  c.rotate(rot);
  c.translate(0, 46);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  const limb = (pts: Pt[], w: number, color: string) => {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (const q of pts.slice(1)) c.lineTo(q[0], q[1]);
    c.strokeStyle = INK;
    c.lineWidth = w + 4;
    c.stroke();
    c.strokeStyle = col(color);
    c.lineWidth = w;
    c.stroke();
  };
  const dot = (q: Pt, r: number, color: string, outline = true) => {
    c.beginPath();
    c.arc(q[0], q[1], r, 0, 7);
    if (outline) { c.strokeStyle = INK; c.lineWidth = 4; c.stroke(); }
    c.fillStyle = col(color);
    c.fill();
  };
  const shape = (pts: Pt[], color: string, line = 2.4) => {
    c.beginPath();
    pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
    c.closePath();
    c.fillStyle = col(color);
    c.fill();
    if (line) { c.strokeStyle = INK; c.lineWidth = line; c.stroke(); }
  };

  const leg = (k: Pt, f: Pt) => {
    limb([hip, k, f], look.thigh, look.leg);
    if (kind === 2) limb([[(k[0] * 2 + f[0]) / 3, (k[1] * 2 + f[1]) / 3], f], look.thigh - 1, '#6a3fa0');
    const a = Math.atan2(f[0] - k[0], f[1] - k[1]);
    limb([f, [f[0] + Math.cos(a) * 8, f[1] - Math.sin(a) * 8 - 1]], kind === 1 ? 11 : 9, look.boot);
  };
  const arm = (sh: Pt, el: Pt, ha: Pt) => {
    limb([sh, el, ha], look.arm, look.sleeve);
    dot(ha, look.arm * 0.62, kind === 1 ? '#d9642c' : look.skin);
  };

  arm(shB, elB, haB);
  leg(kneeB, footB);
  leg(kneeF, footF);

  // Skirt, towel, shorts or parka hem
  const flare = o.spin ? 15 : 0;
  const swing = (footF[0] + footB[0]) * 0.18;
  if (kind === 3) {
    const y0 = hip[1] - 5, y1 = hip[1] + (o.spin ? 15 : 25);
    const w0 = 10, w1 = 18 + flare;
    const cols = ['#b3243c', '#1f5b45', '#f2c14b', '#2a2140', '#b3243c', '#1f5b45', '#f2c14b'];
    shape([[hip[0] - w0, y0], [hip[0] + w0, y0], [hip[0] + w1 + swing, y1], [hip[0] - w1 + swing, y1]], cols[0], 4);
    for (let i = 0; i < 7; i++) {
      const a = i / 7, b = (i + 1) / 7;
      shape([
        [hip[0] - w0 + a * w0 * 2, y0], [hip[0] - w0 + b * w0 * 2, y0],
        [hip[0] - w1 + b * w1 * 2 + swing, y1], [hip[0] - w1 + a * w1 * 2 + swing, y1],
      ], cols[i], 0);
    }
  } else if (kind === 0) {
    shape([[hip[0] - 17, hip[1] - 9], [hip[0] + 17, hip[1] - 9], [hip[0] + 19 + swing, hip[1] + 17], [hip[0] - 19 + swing, hip[1] + 17]], '#f3efe4', 2.6);
    for (const q of [-9, 0, 9]) shape([[hip[0] + q - 1.6, hip[1] - 8], [hip[0] + q + 1.6, hip[1] - 8], [hip[0] + q * 1.1 + 1.8 + swing, hip[1] + 16], [hip[0] + q * 1.1 - 1.8 + swing, hip[1] + 16]], '#3f6fb5', 0);
  } else if (kind === 2) {
    shape([[hip[0] - 11, hip[1] - 6], [hip[0] + 11, hip[1] - 6], [hip[0] + 13 + swing, hip[1] + 12], [hip[0] - 13 + swing, hip[1] + 12]], '#6a3fa0', 2.6);
  }

  // Torso
  const belly: Pt = kind === 0 ? [hip[0] + 2, hip[1] - 5] : hip;
  limb([belly, [chest[0], chest[1] + 5]], look.body, look.top);
  if (kind === 0) {
    dot([chest[0] + 8, chest[1] + 9], 1.6, look.shade, false);
    c.beginPath(); c.arc(belly[0] + 5, belly[1] - 3, 8, 0.3, 2.2); c.strokeStyle = col(look.shade); c.lineWidth = 2; c.stroke();
  } else if (kind === 1) {
    shape([[hip[0] - 17, hip[1] - 6], [hip[0] + 17, hip[1] - 6], [hip[0] + 19, hip[1] + 11], [hip[0] - 19, hip[1] + 11]], '#1f8a8c', 2.4);
    limb([[chest[0] + 8, chest[1] + 4], [hip[0] + 8, hip[1] + 8]], 1.6, '#f2e6c8');
    limb([[hip[0] - 15, hip[1] - 5], [hip[0] + 15, hip[1] - 5]], 3, '#d9642c');
  } else if (kind === 2) {
    limb([[chest[0] - 6, chest[1] + 14], [chest[0] + 8, chest[1] + 14]], 3.4, '#6a3fa0');
  } else {
    shape([[chest[0] - 9, chest[1]], [chest[0] - 2, chest[1] + 2], [hip[0] + 1, hip[1] - 6], [hip[0] - 9, hip[1] - 5]], '#2a2140', 0);
    shape([[chest[0] + 11, chest[1]], [chest[0] + 6, chest[1] + 2], [hip[0] + 4, hip[1] - 6], [hip[0] + 11, hip[1] - 5]], '#2a2140', 0);
    limb([[hip[0] - 9, hip[1] - 5], [hip[0] + 9, hip[1] - 5]], 3.4, '#f2c14b');
  }

  c.save();
  c.translate(head[0], head[1]);
  c.rotate(ha);
  drawHead(c, kind, col, o);
  c.restore();

  // Tool in the front hand
  if (o.weapon) {
    c.save();
    c.translate(haF[0], haF[1]);
    c.rotate(-grip);
    drawShovel(c);
    c.restore();
  } else if (kind <= 1) {
    c.save();
    c.translate(haF[0], haF[1]);
    c.rotate(-grip);
    if (kind === 0) {
      limb([[0, -6], [0, 24]], 3.4, '#b98048');
      c.beginPath(); c.ellipse(0, 31, 9, 8, 0, 0, 7); c.fillStyle = col('#c9763a'); c.fill(); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke();
      c.beginPath(); c.ellipse(2, 30, 5, 4, 0, 0, 7); c.fillStyle = col('#ff9d4d'); c.fill();
    } else {
      limb([[0, -26], [0, 26]], 3.6, '#d9642c');
      limb([[-7, -26], [7, -26]], 4, '#2c3b57');
      for (let i = 0; i < 4; i++) limb([[-6 + i, 26 + i * 6], [6 - i, 30 + i * 6]], 2.6, '#dfeaf2');
      limb([[0, 26], [0, 50]], 2.4, '#aebfce');
    }
    c.restore();
  }
  arm(shF, elF, haF);
  c.restore();
}

/** Handle at the origin, blade pointing down. */
export function drawShovel(c: C2D) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [w, col] of [[7.5, INK], [3.8, '#b98048']] as const) {
    c.strokeStyle = col; c.lineWidth = w;
    c.beginPath(); c.moveTo(0, -14); c.lineTo(0, 34); c.moveTo(-6, -15); c.lineTo(6, -15); c.stroke();
  }
  c.beginPath(); c.moveTo(-11, 30); c.lineTo(11, 30); c.lineTo(12, 48); c.quadraticCurveTo(0, 56, -12, 48); c.closePath();
  c.fillStyle = '#d8402f'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.8; c.stroke();
  c.beginPath(); c.moveTo(-9, 48); c.quadraticCurveTo(0, 53, 9, 48); c.strokeStyle = '#ffb3a6'; c.lineWidth = 2; c.stroke();
}

function drawHead(c: C2D, kind: number, col: (v: string) => string, o: DrawOptions) {
  const look = LOOKS[kind];
  const oval = (x: number, y: number, rx: number, ry: number, fill: string, line = 2.6) => {
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fillStyle = col(fill); c.fill();
    if (line) { c.strokeStyle = INK; c.lineWidth = line; c.stroke(); }
  };
  if (kind === 1) {
    oval(-2, 0, 18, 18, '#1f8a8c');
    c.beginPath(); c.arc(1, 1, 14.5, 0, 7); c.setLineDash([3.4, 2.4]); c.strokeStyle = col('#f2e6c8'); c.lineWidth = 6; c.stroke(); c.setLineDash([]);
  }
  if (kind === 3) {
    const sway = Math.sin(o.time * 5) * 3 + (o.spin ? 10 : 0);
    c.beginPath(); c.moveTo(-10, 2); c.quadraticCurveTo(-20 - sway, 12, -16 - sway, 28);
    c.strokeStyle = INK; c.lineWidth = 10; c.stroke(); c.strokeStyle = col(look.hair); c.lineWidth = 6.5; c.stroke();
    oval(-16 - sway, 29, 3, 3, '#b3243c', 1.6);
  }
  if (kind === 2) oval(-12, -11, 7, 7, look.hair);
  if (kind === 2 || kind === 3) oval(-2, -2, 14.5, 14.5, look.hair);
  oval(1, 1, 13, 13.5, look.skin);

  // Face
  if (kind === 1) {
    c.beginPath(); c.roundRect(-5, -7, 19, 9, 4.5); c.fillStyle = col('#e9a13b'); c.fill(); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke();
    c.beginPath(); c.moveTo(0, -4); c.lineTo(4, -1); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.moveTo(4, 8); c.lineTo(10, 7); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
  } else {
    c.fillStyle = INK;
    for (const x of [3, 10]) { c.beginPath(); c.ellipse(x, -1, 1.8, 2.7, 0, 0, 7); c.fill(); }
    c.strokeStyle = INK; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -6); c.lineTo(5, -5); c.moveTo(8, -5); c.lineTo(13, -6.4); c.stroke();
    if (kind !== 0) { c.beginPath(); c.arc(7, 5, 3, 0.2, 2.2); c.stroke(); }
  }
  if (kind === 0) {
    c.beginPath(); c.moveTo(-9, 3); c.quadraticCurveTo(-8, 22, 6, 20); c.quadraticCurveTo(15, 17, 13, 5); c.quadraticCurveTo(7, 3, 5, 7); c.quadraticCurveTo(-2, 3, -9, 3);
    c.fillStyle = col(look.hair); c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke();
    // Felt sauna hat
    c.beginPath(); c.moveTo(-15, -5); c.quadraticCurveTo(-12, -30, 1, -33); c.quadraticCurveTo(12, -28, 15, -6); c.quadraticCurveTo(0, -12, -15, -5);
    c.fillStyle = col('#a9b0b8'); c.fill(); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke();
    c.beginPath(); c.moveTo(-14, -8); c.quadraticCurveTo(0, -15, 14, -9); c.strokeStyle = col('#c8452f'); c.lineWidth = 3; c.stroke();
  } else if (kind === 2) {
    c.beginPath(); c.arc(0, 0, 13.5, Math.PI * 1.08, Math.PI * 1.88); c.strokeStyle = col('#f2f5fa'); c.lineWidth = 4.5; c.stroke();
  } else if (kind === 3) {
    c.beginPath(); c.arc(-1, 0, 13.5, Math.PI * 1.02, Math.PI * 1.72); c.strokeStyle = col(look.hair); c.lineWidth = 6; c.stroke();
    const petals = ['#f7f3e8', '#e0506e', '#f2c14b', '#7fb0f0', '#f7f3e8'];
    petals.forEach((pc, i) => { const a = Math.PI * (1.08 + i * 0.19); oval(Math.cos(a) * 14 - 1, Math.sin(a) * 14 - 1, 3.6, 3.6, pc, 1.4); });
  }
}

/** Head-only portrait for the HUD. */
export function drawPortrait(c: C2D, kind: number, time: number) {
  c.lineCap = 'round';
  drawHead(c, kind, (v) => v, { time });
}
