// Calls tick() 60 times a second. Browsers pause animation frames in background tabs, which would
// freeze an online opponent too, so a small worker timer takes over while the tab is hidden.

const STEP = 1000 / 60;

export function startClock(tick: () => void, draw: (seconds: number) => void) {
  let last = performance.now();
  let acc = 0;

  const pump = () => {
    const now = performance.now();
    let dt = Math.min(250, now - last);
    last = now;
    // On an ordinary 60 Hz screen, one tick per picture looks smoother than chasing tiny timing errors.
    if (Math.abs(dt - STEP) < 1.2) dt = STEP;
    acc += dt;
    while (acc >= STEP - 0.01) {
      acc -= STEP;
      tick();
    }
  };

  const frame = () => {
    pump();
    draw(performance.now() / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const src = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 8)'], { type: 'text/javascript' }));
  const worker = new Worker(src);
  worker.onmessage = () => { if (document.hidden) pump(); };
}
