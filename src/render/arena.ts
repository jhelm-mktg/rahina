import { WORLD_W } from '../sim/types';

// The arena: a snack kiosk's yard on a winter night. Painted once into offscreen layers.

export const VIEW_W = 960;
export const VIEW_H = 540;
export const GROUND_Y = 356;
export const DEPTH = 0.95;

type C2D = CanvasRenderingContext2D;
const SCALE = 2;

function layer(w: number, h: number, paint: (c: C2D) => void): HTMLCanvasElement {
  const el = document.createElement('canvas');
  el.width = w * SCALE;
  el.height = h * SCALE;
  const c = el.getContext('2d')!;
  c.scale(SCALE, SCALE);
  paint(c);
  return el;
}

/** Small repeatable random source so the scenery looks the same every time. */
function scatter(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
}

function spruce(c: C2D, x: number, y: number, h: number, fill: string, snow: string | null) {
  for (let i = 0; i < 4; i++) {
    const top = y - h + (i * h) / 5;
    const w = (h * (0.13 + i * 0.075));
    c.beginPath(); c.moveTo(x, top); c.lineTo(x + w, top + h * 0.36); c.lineTo(x - w, top + h * 0.36); c.closePath();
    c.fillStyle = fill; c.fill();
    if (snow) { c.beginPath(); c.moveTo(x, top); c.lineTo(x + w * 0.7, top + h * 0.25); c.lineTo(x + w * 0.1, top + h * 0.17); c.lineTo(x - w * 0.5, top + h * 0.2); c.closePath(); c.fillStyle = snow; c.fill(); }
  }
}

const FAR_W = 1160;

export class Arena {
  private far: HTMLCanvasElement;
  private near: HTMLCanvasElement;
  private aurora = Object.assign(document.createElement('canvas'), { width: 96, height: 60 });
  private flakes: { x: number; y: number; s: number; w: number }[] = [];

  constructor() {
    this.far = layer(FAR_W, 260, (c) => {
      const r = scatter(3);
      c.fillStyle = '#1d3a5c';
      c.beginPath(); c.moveTo(0, 200); c.quadraticCurveTo(200, 120, 420, 170); c.quadraticCurveTo(700, 90, 900, 160); c.quadraticCurveTo(1050, 130, FAR_W, 180); c.lineTo(FAR_W, 260); c.lineTo(0, 260); c.fill();
      for (let i = 0; i < 90; i++) spruce(c, r() * FAR_W, 250 + r() * 10, 50 + r() * 60, '#132a47', null);
    });
    this.near = layer(WORLD_W, VIEW_H, (c) => this.paintNear(c));
    const r = scatter(11);
    for (let i = 0; i < 110; i++) this.flakes.push({ x: r() * VIEW_W, y: r() * VIEW_H, s: 0.8 + r() * 2.2, w: r() * 6 });
  }

  private paintNear(c: C2D) {
    const r = scatter(21);
    const g = c.createLinearGradient(0, GROUND_Y - 30, 0, VIEW_H);
    g.addColorStop(0, '#8fabd0');
    g.addColorStop(0.35, '#b9cde6');
    g.addColorStop(1, '#dfeaf6');
    c.fillStyle = g;
    c.fillRect(0, GROUND_Y - 26, WORLD_W, VIEW_H);

    for (let i = 0; i < 26; i++) spruce(c, r() * WORLD_W, GROUND_Y - 18, 110 + r() * 90, i % 2 ? '#17375a' : '#1c4266', '#9db7d8');

    // Ploughed snow bank along the back edge
    c.beginPath(); c.moveTo(0, GROUND_Y - 8);
    for (let x = 0; x <= WORLD_W; x += 50) c.quadraticCurveTo(x + 25, GROUND_Y - 44 - r() * 14, x + 50, GROUND_Y - 22 - r() * 8);
    c.lineTo(WORLD_W, GROUND_Y - 6); c.lineTo(0, GROUND_Y - 6); c.fillStyle = '#c9daee'; c.fill();
    c.strokeStyle = '#7f9cc3'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, GROUND_Y - 6); c.lineTo(WORLD_W, GROUND_Y - 6); c.stroke();

    // Trodden tracks
    c.strokeStyle = 'rgba(94,126,170,.28)'; c.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const y = GROUND_Y + 20 + i * 32;
      c.lineWidth = 5 + i * 1.5;
      c.beginPath(); c.moveTo(-20, y); c.bezierCurveTo(400, y - 26, 900, y + 30, WORLD_W + 20, y - 8); c.stroke();
    }
    for (let i = 0; i < 160; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.55)' : 'rgba(110,142,186,.28)'; c.beginPath(); c.ellipse(r() * WORLD_W, GROUND_Y + r() * 180, 3 + r() * 12, 1 + r() * 3, 0, 0, 7); c.fill(); }

    this.paintCar(c, 235);
    this.paintKiosk(c, 750);
    this.paintSnowman(c, 1190);
    for (const x of [470, 1040, 1390, 70]) this.paintLamp(c, x);
  }

  private paintLamp(c: C2D, x: number) {
    const y = GROUND_Y - 12;
    c.strokeStyle = '#16233d'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 200); c.quadraticCurveTo(x, y - 222, x + 30, y - 222); c.stroke();
    const g = c.createRadialGradient(x + 32, y - 214, 4, x + 32, y - 214, 100);
    g.addColorStop(0, 'rgba(255,222,150,.85)'); g.addColorStop(0.25, 'rgba(255,200,110,.28)'); g.addColorStop(1, 'rgba(255,190,90,0)');
    c.fillStyle = g; c.fillRect(x - 70, y - 320, 204, 210);
    c.fillStyle = '#fff1c4'; c.beginPath(); c.ellipse(x + 32, y - 216, 13, 6, 0, 0, 7); c.fill();
    const p = c.createRadialGradient(x + 30, 0, 5, x + 30, 0, 150);
    p.addColorStop(0, 'rgba(255,205,120,.34)'); p.addColorStop(1, 'rgba(255,205,120,0)');
    c.save(); c.translate(0, GROUND_Y + 50); c.scale(1, 0.42); c.fillStyle = p; c.fillRect(x - 130, -150, 320, 300); c.restore();
  }

  private paintKiosk(c: C2D, x: number) {
    const b = GROUND_Y - 8;
    c.save();
    c.translate(x, b);
    c.lineJoin = 'round'; c.strokeStyle = '#141a2c'; c.lineWidth = 4;
    c.fillStyle = '#a93226'; c.fillRect(-135, -138, 270, 138); c.strokeRect(-135, -138, 270, 138);
    c.strokeStyle = 'rgba(60,14,16,.45)'; c.lineWidth = 2;
    for (let i = -120; i < 135; i += 15) { c.beginPath(); c.moveTo(i, -136); c.lineTo(i, -2); c.stroke(); }
    const w = c.createLinearGradient(0, -112, 0, -48);
    w.addColorStop(0, '#fff0b8'); w.addColorStop(1, '#ffb347');
    c.fillStyle = w; c.fillRect(-104, -112, 150, 62); c.strokeStyle = '#f4ead4'; c.lineWidth = 6; c.strokeRect(-104, -112, 150, 62);
    // The cook, and sausages on the rack
    c.fillStyle = '#7a4526'; c.beginPath(); c.arc(-60, -76, 13, 0, 7); c.fill(); c.fillRect(-78, -64, 36, 12);
    c.fillStyle = '#fffaf0'; c.beginPath(); c.roundRect(-72, -99, 24, 14, 5); c.fill();
    c.strokeStyle = '#b5482a'; c.lineWidth = 7; c.lineCap = 'round';
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-22 + i * 16, -96); c.lineTo(-22 + i * 16, -76); c.stroke(); }
    c.fillStyle = '#f4ead4'; c.fillRect(-114, -50, 170, 9);
    c.fillStyle = '#20304e'; c.fillRect(68, -112, 50, 78); c.strokeStyle = '#f4ead4'; c.lineWidth = 3; c.strokeRect(68, -112, 50, 78);
    c.strokeStyle = 'rgba(255,240,200,.8)'; c.lineWidth = 2.4;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(76, -98 + i * 13); c.lineTo(94 + (i % 3) * 5, -98 + i * 13); c.moveTo(104, -98 + i * 13); c.lineTo(110, -98 + i * 13); c.stroke(); }
    // Roof with snow, and the sign
    c.fillStyle = '#26365a'; c.strokeStyle = '#141a2c'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-158, -138); c.lineTo(-136, -164); c.lineTo(136, -164); c.lineTo(158, -138); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#eef5fd'; c.beginPath(); c.moveTo(-152, -146); c.quadraticCurveTo(-140, -184, -96, -174); c.quadraticCurveTo(-10, -186, 60, -175); c.quadraticCurveTo(146, -184, 152, -147); c.quadraticCurveTo(110, -156, 80, -146); c.quadraticCurveTo(20, -158, -40, -147); c.quadraticCurveTo(-110, -158, -152, -146); c.fill();
    c.fillStyle = '#ffcf5a'; c.strokeStyle = '#141a2c'; c.lineWidth = 4; c.beginPath(); c.roundRect(-82, -222, 164, 44, 8); c.fill(); c.stroke();
    c.fillStyle = '#a93226'; c.font = '900 32px "Bahnschrift","Arial Black",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('GRILLI', 0, -199);
    // String lights
    const bulbs = ['#ffcf5a', '#ff7a59', '#8fe3c0', '#7fb0f0'];
    c.strokeStyle = '#141a2c'; c.lineWidth = 2; c.beginPath(); c.moveTo(-280, -196); c.quadraticCurveTo(-210, -130, -140, -160); c.moveTo(140, -160); c.quadraticCurveTo(220, -130, 290, -196); c.stroke();
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7, q = (1 - t) * (1 - t);
      const y = q * -196 + 2 * t * (1 - t) * -130 + t * t * -160;
      for (const sx of [-1, 1]) {
        const bx = sx * (q * 285 + 2 * t * (1 - t) * 215 + t * t * 140);
        c.fillStyle = bulbs[i % 4]; c.beginPath(); c.arc(bx, y + 6, 5, 0, 7); c.fill();
        c.globalAlpha = 0.25; c.beginPath(); c.arc(bx, y + 6, 12, 0, 7); c.fill(); c.globalAlpha = 1;
      }
    }
    c.restore();
    const glow = c.createRadialGradient(x - 28, 0, 10, x - 28, 0, 230);
    glow.addColorStop(0, 'rgba(255,186,92,.5)'); glow.addColorStop(1, 'rgba(255,186,92,0)');
    c.save(); c.translate(0, GROUND_Y + 26); c.scale(1, 0.4); c.fillStyle = glow; c.fillRect(x - 270, -80, 480, 320); c.restore();
  }

  private paintCar(c: C2D, x: number) {
    c.save(); c.translate(x, GROUND_Y - 10); c.lineJoin = 'round'; c.strokeStyle = '#141a2c'; c.lineWidth = 4;
    c.fillStyle = '#4d7f6a'; c.beginPath(); c.moveTo(-100, -14); c.lineTo(-100, -44); c.lineTo(-62, -50); c.lineTo(-40, -82); c.lineTo(44, -82); c.lineTo(68, -50); c.lineTo(102, -42); c.lineTo(102, -14); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#22395c'; c.beginPath(); c.moveTo(-50, -52); c.lineTo(-34, -74); c.lineTo(0, -74); c.lineTo(0, -52); c.closePath(); c.fill(); c.beginPath(); c.moveTo(8, -52); c.lineTo(8, -74); c.lineTo(40, -74); c.lineTo(56, -52); c.closePath(); c.fill();
    c.fillStyle = '#eef5fd'; c.beginPath(); c.moveTo(-48, -78); c.quadraticCurveTo(-40, -102, 0, -98); c.quadraticCurveTo(46, -102, 52, -78); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(66, -50); c.quadraticCurveTo(86, -62, 104, -42); c.closePath(); c.fill();
    for (const w of [-62, 62]) { c.fillStyle = '#1a2138'; c.beginPath(); c.arc(w, -12, 17, 0, 7); c.fill(); c.fillStyle = '#8fa4bf'; c.beginPath(); c.arc(w, -12, 7, 0, 7); c.fill(); }
    c.restore();
  }

  private paintSnowman(c: C2D, x: number) {
    c.save(); c.translate(x, GROUND_Y - 6); c.strokeStyle = '#6f8fba'; c.lineWidth = 3; c.fillStyle = '#eef5fd';
    for (const [y, r] of [[-26, 30], [-68, 22], [-100, 16]]) { c.beginPath(); c.arc(0, y, r, 0, 7); c.fill(); c.stroke(); }
    c.fillStyle = '#ff8a3c'; c.beginPath(); c.moveTo(4, -100); c.lineTo(26, -95); c.lineTo(4, -94); c.fill();
    c.fillStyle = '#141a2c'; for (const q of [[-5, -105], [6, -105], [0, -74], [0, -62]]) { c.beginPath(); c.arc(q[0], q[1], 2.6, 0, 7); c.fill(); }
    c.strokeStyle = '#c8452f'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(-13, -86); c.lineTo(13, -86); c.moveTo(-9, -86); c.lineTo(-15, -64); c.stroke();
    c.strokeStyle = '#5a4030'; c.lineWidth = 4; c.beginPath(); c.moveTo(-20, -72); c.lineTo(-48, -92); c.moveTo(20, -72); c.lineTo(46, -60); c.stroke();
    c.restore();
  }

  back(c: C2D, cam: number, time: number) {
    const sky = c.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#0b1734'); sky.addColorStop(0.6, '#1b3a63'); sky.addColorStop(1, '#3c6590');
    c.fillStyle = sky; c.fillRect(0, 0, VIEW_W, VIEW_H);
    const r = scatter(5);
    c.fillStyle = '#dcebff';
    for (let i = 0; i < 70; i++) { c.globalAlpha = 0.3 + r() * 0.6; const s = 0.6 + r() * 1.3; c.fillRect(r() * VIEW_W, r() * 210, s, s); }
    // Northern lights
    c.globalAlpha = 1;
    const a = this.aurora.getContext('2d')!;
    a.setTransform(1, 0, 0, 0.25, 0, 0);
    a.clearRect(0, 0, 96, 240);
    a.globalCompositeOperation = 'lighter';
    for (let b = 0; b < 3; b++) {
      for (let x = 0; x < 96; x++) {
        const i = x / 2 + cam * 0.0024;
        const y = 70 + b * 26 + Math.sin(i * 0.19 + time * 0.25 + b * 2) * 26 + Math.sin(i * 0.07 - time * 0.13 + b) * 20;
        const h = 74 + Math.sin(i * 0.5 + time * 0.8 + b) * 26;
        const g = a.createLinearGradient(0, y - h, 0, y + 16);
        g.addColorStop(0, 'rgba(90,120,220,0)');
        g.addColorStop(0.75, b === 1 ? 'rgba(90,210,190,.2)' : 'rgba(80,230,150,.24)');
        g.addColorStop(1, 'rgba(120,255,190,0)');
        a.fillStyle = g; a.fillRect(x, y - h, 1, h + 16);
      }
    }
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(this.aurora, 0, 0, VIEW_W, 240);
    c.drawImage(this.far, -cam * 0.35, GROUND_Y - 244, FAR_W, 260);
    c.drawImage(this.near, -cam, 0, WORLD_W, VIEW_H);
  }

  front(c: C2D, cam: number, time: number) {
    c.fillStyle = '#ffffff';
    for (const f of this.flakes) {
      const x = (((f.x + Math.sin(time * 0.7 + f.w) * 22 - cam * f.s * 0.35 - time * 9 * f.s) % VIEW_W) + VIEW_W) % VIEW_W;
      const y = (f.y + time * 26 * f.s) % VIEW_H;
      c.globalAlpha = 0.35 + f.s * 0.16;
      c.beginPath(); c.arc(x, y, f.s, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }
}
