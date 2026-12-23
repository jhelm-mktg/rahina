import { A, B, D, J, L, R, U } from '../sim/types';

// Keys are matched by position on the keyboard (event.code), so layouts do not matter.

type KeyMap = Record<string, number>;

const SOLO: KeyMap = {
  KeyW: U, KeyA: L, KeyS: D, KeyD: R, ArrowUp: U, ArrowLeft: L, ArrowDown: D, ArrowRight: R,
  KeyJ: A, KeyK: J, KeyL: B, KeyZ: A, KeyX: J, KeyC: B,
};
const LEFT: KeyMap = { KeyW: U, KeyA: L, KeyS: D, KeyD: R, KeyF: A, KeyG: J, KeyH: B };
const RIGHT: KeyMap = {
  ArrowUp: U, ArrowLeft: L, ArrowDown: D, ArrowRight: R,
  KeyK: A, KeyL: J, Semicolon: B, Numpad1: A, Numpad2: J, Numpad3: B,
};

export class Input {
  /** the game only swallows keys while a match is running */
  active = false;
  private down = new Set<string>();
  private tapped = new Set<string>();

  constructor() {
    addEventListener('keydown', (e) => {
      if (!this.active || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code in SOLO || e.code in LEFT || e.code in RIGHT || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      this.tapped.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
  }

  clear() {
    this.down.clear();
    this.tapped.clear();
  }

  /** Buttons for each local player. Quick taps between two frames are never lost. */
  read(players: 1 | 2): number[] {
    const maps = players === 1 ? [SOLO] : [LEFT, RIGHT];
    const out = maps.map((m) => {
      let bits = 0;
      for (const code of this.down) bits |= m[code] ?? 0;
      for (const code of this.tapped) bits |= m[code] ?? 0;
      return bits;
    });
    this.tapped.clear();
    const pads = (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected);
    pads.forEach((p, i) => { out[players === 1 ? 0 : i % 2] |= readPad(p); });
    return out;
  }
}

function readPad(p: Gamepad): number {
  const on = (i: number) => p.buttons[i]?.pressed ?? false;
  const x = p.axes[0] ?? 0, y = p.axes[1] ?? 0;
  let b = 0;
  if (on(14) || x < -0.45) b |= L;
  if (on(15) || x > 0.45) b |= R;
  if (on(12) || y < -0.5) b |= U;
  if (on(13) || y > 0.5) b |= D;
  if (on(2)) b |= A;
  if (on(0)) b |= J;
  if (on(1) || on(4) || on(5) || on(7)) b |= B;
  return b;
}
