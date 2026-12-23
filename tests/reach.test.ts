import { expect, it } from 'vitest';
import { bodyPoints, easePose, restPose, wantedPose } from '../src/render/puppet';
import { ROSTER, SHARED } from '../src/sim/data';
import type { Fighter, HitDef } from '../src/sim/types';

// What you see is what hits: every attack must reach as far as the drawn hand, foot or tool, and no further.

/** The most forward drawn point while a hit is active. */
function drawnTip(kind: number, move: string, h: HitDef, air: boolean) {
  const pose = restPose(kind);
  const armed = move === 'swing';
  let tip = [-99, 0];
  for (let t = 0; t <= h.to; t++) {
    const f = { kind, st: 'attack', move, t, slot: 0, held: armed ? 1 : 0, vy: 0, stun: 0 } as unknown as Fighter;
    const want = wantedPose(f, 0, false, false);
    easePose(pose, want.p, want.k);
    if (t < h.from) continue;
    const b = bodyPoints(kind, pose, !air, armed);
    const points = [b.handF, b.handB, b.footF, b.footB, ...(b.tool ? [b.tool] : [])];
    // The belly charge leads with the belly.
    if (kind === 0 && move === 'runatk') points.push([b.hip[0] + 18, b.hip[1] + 8]);
    for (const p of points) if (p[0] > tip[0]) tip = p;
  }
  return tip;
}

const cases = ROSTER.flatMap((r, kind) =>
  Object.entries({ ...r.moves, ...SHARED }).flatMap(([move, mv]) => (mv.hits ?? []).map((h, i) => ({ name: `${r.name} ${move} #${i + 1}`, kind, move, h, air: !!mv.air }))));

it.each(cases)('$name hits where it is drawn', ({ kind, move, h, air }) => {
  const [x, y] = drawnTip(kind, move, h, air);
  expect(Math.abs(h.x + h.w - x), `box ends at ${h.x + h.w}, drawing at ${Math.round(x)}`).toBeLessThanOrEqual(6);
  // The two flips turn right round, so their most forward point is not at one height.
  if (!(kind === 2 && move === 's2') && !(kind === 3 && move === 's2')) {
    expect(y).toBeGreaterThanOrEqual(h.y - 4);
    expect(y).toBeLessThanOrEqual(h.y + h.h + 4);
  }
});
