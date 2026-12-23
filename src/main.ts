import './ui/style.css';
import { RollbackSession } from './net/rollback';
import { PROTOCOL, Room, type LobbySettings, type Message } from './net/room';
import { isMuted, play, toggleMute, unlockAudio } from './render/audio';
import { drawPuppet, easePose, restPose, wantedPose, type Pose } from './render/puppet';
import { Renderer } from './render/renderer';
import { ROSTER } from './sim/data';
import { createWorld, step } from './sim/engine';
import type { Fighter, MatchConfig, SimEvent, World } from './sim/types';
import { startClock } from './ui/clock';
import { Input } from './ui/input';

type Kind = 'solo' | 'local' | 'host' | 'guest';
type Screen = 'title' | 'help' | 'join' | 'setup' | 'play' | 'pause';

const ui = document.getElementById('ui')!;
const net = document.getElementById('net')!;
const renderer = new Renderer(document.getElementById('game') as HTMLCanvasElement);
const input = new Input();

let screen: Screen = 'title';
let kind: Kind = 'solo';
let picks: [number, number] = [0, 2];
let picking: 0 | 1 = 0;
let settings: LobbySettings = { mode: 'versus', bots: 2, level: 1 };
let room: Room | null = null;
let friendHere = false;
let notice = '';
let joinCode = new URLSearchParams(location.search).get('room')?.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5) ?? '';

let world: World | null = null;
let session: RollbackSession | null = null;
let matchNo = 0;
let stalledFor = 0;
let demo = newDemo();

function newDemo(): World {
  return createWorld({ mode: 'versus', players: [], bots: 4, level: 2, seed: seed() });
}
function seed() {
  return crypto.getRandomValues(new Int32Array(1))[0];
}

// ---------------------------------------------------------------- running a match

const online = () => kind === 'host' || kind === 'guest';
const localSlot = (): 0 | 1 => (kind === 'guest' ? 1 : 0);
const labels = () => (kind === 'solo' ? ['You'] : kind === 'local' ? ['P1', 'P2'] : localSlot() === 0 ? ['You', 'Friend'] : ['Friend', 'You']);

function startOffline() {
  const cfg: MatchConfig = { ...settings, players: kind === 'solo' ? [picks[0]] : [...picks], seed: seed() };
  world = createWorld(cfg);
  session = null;
  enterMatch();
}

function startOnline(m: Extract<Message, { t: 'start' }>) {
  matchNo = m.m;
  world = null;
  session = new RollbackSession(
    { ...m.s, players: m.players, seed: m.seed },
    { match: m.m, localSlot: localSlot(), delay: 2, maxRollback: 9, now: () => performance.now(), send: (p) => room?.send(p) },
  );
  enterMatch();
}

function enterMatch() {
  renderer.reset();
  input.clear();
  stalledFor = 0;
  show('play');
}

function tick() {
  simulate();
  const live = liveWorld();
  renderer.advance(live ?? demo, performance.now() / 1000, live ? focusSlot() : -1);
  if (screen === 'setup') moveCards(performance.now() / 1000);
}

const liveWorld = () => (screen === 'play' || screen === 'pause' ? session?.world ?? world : null);
const focusSlot = () => (online() ? localSlot() : kind === 'solo' ? 0 : -1);

function simulate() {
  if (screen !== 'play' && screen !== 'pause') {
    const ev: SimEvent[] = [];
    step(demo, [], ev);
    renderer.events(ev, false);
    if (demo.phase === 'match' || (demo.phase === 'ko' && demo.phaseT > 200)) { demo = newDemo(); renderer.reset(); }
    return;
  }
  if (session) {
    const buttons = input.read(1)[0];
    renderer.events(session.tick(screen === 'pause' ? 0 : buttons), true);
    stalledFor = session.stalled ? stalledFor + 1 : 0;
    return;
  }
  if (!world || screen === 'pause') return;
  const ev: SimEvent[] = [];
  step(world, input.read(kind === 'local' ? 2 : 1), ev);
  renderer.events(ev, true);
}

function draw(time: number) {
  const live = liveWorld();
  if (live) renderer.draw(live, time, { labels: labels(), hud: true });
  else renderer.draw(demo, time, { labels: [], hud: false });
  if (screen === 'setup') drawCards(time);
  drawNet();
}

function drawNet() {
  let text = '';
  let warn = false;
  if (session && (screen === 'play' || screen === 'pause')) {
    const silent = performance.now() - session.lastHeard;
    if (session.desync) { text = 'The two games no longer match. Press Esc and go back to the lobby to restart.'; warn = true; }
    else if (silent > 8000) { text = 'Lost contact with your friend. Press Esc to leave.'; warn = true; }
    else if (stalledFor > 30) { text = 'Waiting for your friend…'; warn = true; }
    else if (session.rtt > 0) text = `Ping ${Math.round(session.rtt)} ms`;
  }
  net.hidden = !text;
  net.classList.toggle('warn', warn);
  if (net.textContent !== text) net.textContent = text;
}

// ---------------------------------------------------------------- online room

function useRoom(r: Room, as: 'host' | 'guest') {
  room = r;
  kind = as;
  friendHere = false;
  notice = '';
  picking = localSlot();
  r.onStatus = () => {
    if (r.status === 'failed' || r.status === 'closed') {
      const msg = r.error || (friendHere ? 'Your friend left the room.' : 'The connection closed.');
      leaveRoom();
      notice = msg;
      show(as === 'guest' && !friendHere ? 'join' : 'title');
      return;
    }
    render();
  };
  r.onMessage = onMessage;
  show('setup');
}

function leaveRoom() {
  room?.close();
  room = null;
  session = null;
}

function onMessage(m: Message) {
  switch (m.t) {
    case 'i':
      session?.receive(m);
      return;
    case 'hello':
      if (m.v !== PROTOCOL) {
        leaveRoom();
        notice = 'You and your friend have different versions of the game. Reload the page on both computers.';
        show('title');
        return;
      }
      friendHere = true;
      share();
      render();
      return;
    case 'pick':
      if (Number.isInteger(m.kind) && ROSTER[m.kind]) picks[1 - localSlot()] = m.kind;
      render();
      return;
    case 'set':
      if (kind === 'guest') { settings = m.s; render(); }
      return;
    case 'start':
      if (kind === 'guest') startOnline(m);
      return;
    case 'lobby':
      session = null;
      show('setup');
      return;
    case 'bye':
      leaveRoom();
      notice = 'Your friend left the room.';
      show('title');
  }
}

/** Tell the other side what we picked, and as host what the rules are. */
function share() {
  if (!room) return;
  room.send({ t: 'pick', kind: picks[localSlot()] });
  if (kind === 'host') room.send({ t: 'set', s: settings });
}

const inviteLink = () => `${location.origin}${location.pathname}?room=${room?.code ?? ''}`;

// ---------------------------------------------------------------- screens

function show(s: Screen) {
  screen = s;
  input.active = s === 'play';
  input.clear();
  render();
}

function render() {
  ui.className = screen === 'play' ? '' : 'dim';
  if (screen === 'play') { ui.innerHTML = ''; return; }
  const keep = (document.activeElement as HTMLElement | null)?.dataset?.do;
  ui.innerHTML = { title: titleView, help: helpView, join: joinView, setup: setupView, pause: pauseView }[screen]();
  if (screen === 'setup') bindCards();
  const again = keep && ui.querySelector<HTMLElement>(`[data-do="${keep}"]`);
  (again || ui.querySelector<HTMLElement>('[autofocus]'))?.focus();
}

const titleView = () => `
  <main class="board">
    <h1>Rähinä</h1>
    <p class="lede">A winter-night brawl behind the snack kiosk. Bring friends, or fight the locals.</p>
    <nav class="menu">
      <button data-do="host" autofocus>Host an online game <i></i><span>invite a friend</span></button>
      <button data-do="join">Join a friend <i></i><span>with a room code</span></button>
      <button data-do="local">Same keyboard <i></i><span>2 players</span></button>
      <button data-do="solo">Fight the bots <i></i><span>1 player</span></button>
      <button data-do="help">How to play <i></i><span>keys and moves</span></button>
      <button data-do="mute">Sound <i></i><span>${isMuted() ? 'off' : 'on'}</span></button>
    </nav>
    ${notice ? `<p class="error" role="alert">${notice}</p>` : ''}
  </main>`;

const joinView = () => `
  <main class="board">
    <h2>Join a friend</h2>
    <p class="lede">Type the five letters your friend sees on their screen.</p>
    <form class="row" data-form="join">
      <input class="codebox" name="code" aria-label="Room code" maxlength="5" autocomplete="off" spellcheck="false" value="${joinCode}" autofocus>
      <button class="btn go">Join</button>
    </form>
    ${notice ? `<p class="error" role="alert">${notice}</p>` : ''}
    <div class="row end"><button class="btn" data-do="title">Back</button></div>
  </main>`;

const keyTable = () => `
  <table>
    <tr><th></th><th>Alone or online</th><th>Shared: player 1</th><th>Shared: player 2</th><th>Gamepad</th></tr>
    <tr><td>Move</td><td><kbd>W A S D</kbd> or arrows</td><td><kbd>W A S D</kbd></td><td>Arrows</td><td>Stick or D-pad</td></tr>
    <tr><td>Attack</td><td><kbd>J</kbd> or <kbd>Z</kbd></td><td><kbd>F</kbd></td><td><kbd>K</kbd></td><td>X / Square</td></tr>
    <tr><td>Jump</td><td><kbd>K</kbd> or <kbd>X</kbd></td><td><kbd>G</kbd></td><td><kbd>L</kbd></td><td>A / Cross</td></tr>
    <tr><td>Block</td><td><kbd>L</kbd> or <kbd>C</kbd></td><td><kbd>H</kbd></td><td><kbd>Ö</kbd> / <kbd>;</kbd></td><td>B / Circle</td></tr>
  </table>`;

const moveTable = () => `
  <table>
    <tr><td>Special 1</td><td>Block, then left or right, then Attack. Holding Block and pressing Attack works too.</td></tr>
    <tr><td>Special 2</td><td>Block, then up or down, then Attack. Or hold Block and press Jump.</td></tr>
    <tr><td>Run</td><td>Tap left or right twice. Attack while running for a charge, Block to roll through attacks.</td></tr>
    <tr><td>Fast leap</td><td>Press Jump again as you land, holding left or right. Attack in mid-leap knocks people down.</td></tr>
    <tr><td>Block</td><td>Hold it to stop hits from the front. It fills your energy a little, but the shield wears out.</td></tr>
    <tr><td>Parry</td><td>Press Block just before a hit lands. The attacker is left wide open, and shots and thrown things fly back.</td></tr>
    <tr><td>Pick up</td><td>Attack next to a thing. Throw crates and gas bottles, swing shovels. Run + Attack throws a shovel.</td></tr>
    <tr><td>Food</td><td>Sausage heals, coffee fills your energy, salmiakki makes you hit harder for a while.</td></tr>
    <tr><td>Frozen?</td><td>Mash Attack and Jump to break out sooner.</td></tr>
  </table>`;

const helpView = () => `
  <main class="board wide">
    <h2>How to play</h2>
    ${keyTable()}
    ${moveTable()}
    <div class="row end"><button class="btn go" data-do="title" autofocus>Back</button></div>
  </main>`;

function pauseView() {
  const me = ROSTER[picks[online() ? localSlot() : 0]];
  return `
  <main class="board wide">
    <h2>${online() ? 'Menu' : 'Paused'}</h2>
    <p class="lede">${online() ? 'The fight keeps going while this is open.' : `${me.name}: ${me.s1} and ${me.s2}.`}</p>
    <div class="split">
    <nav class="menu">
      <button data-do="resume" autofocus>Keep fighting <i></i><span>Esc</span></button>
      <button data-do="lobby">Change fighters or rules <i></i></button>
      <button data-do="areas">Show hit areas <i></i><span>${renderer.showAreas ? 'on' : 'off'}</span></button>
      <button data-do="mute">Sound <i></i><span>${isMuted() ? 'off' : 'on'}</span></button>
      <button data-do="leave">${online() ? 'Leave the room' : 'Main menu'} <i></i><span></span></button>
    </nav>
    <div>${moveTable()}</div>
    </div>
  </main>`;
}

function seg(name: string, options: [string, string][], value: string, off: boolean) {
  return `<span class="seg" role="group">${options
    .map(([v, t]) => `<button data-do="${name}:${v}" aria-pressed="${v === value}" ${off ? 'disabled' : ''}>${t}</button>`).join('')}</span>`;
}

function setupView() {
  const lab = labels();
  const two = kind !== 'solo';
  const waiting = online() && !friendHere;
  const locked = kind === 'guest';
  const shown = ROSTER[picks[picking]];
  const cards = ROSTER.map((r, i) => {
    const p1 = picks[0] === i, p2 = two && picks[1] === i && !(waiting && localSlot() === 0);
    const hide1 = waiting && localSlot() === 1;
    return `<button class="card ${p1 && !hide1 ? 'p1' : ''} ${p2 ? 'p2' : ''}" data-do="card:${i}">
      ${p1 && !hide1 ? `<span class="chip c1">${lab[0]}</span>` : ''}${p2 ? `<span class="chip c2">${lab[1]}</span>` : ''}
      <canvas width="400" height="300" data-card="${i}"></canvas><b>${r.name}</b><small>${r.title}</small></button>`;
  }).join('');

  const status = !room ? '' : room.status === 'opening' ? 'Opening a room…'
    : room.status === 'waiting' ? 'Waiting for your friend. Send them the link, or read them the code.'
      : room.status === 'connecting' ? 'Connecting to your friend…'
        : friendHere ? (kind === 'host' ? 'Your friend is here. Start when you are both ready.' : 'Connected. Your friend starts the match.') : 'Connecting…';

  return `
  <main class="board wide">
    <div class="row" style="justify-content:space-between">
      <h2>${online() ? 'Online game' : two ? 'Two players, one keyboard' : 'Fight the bots'}</h2>
      ${kind === 'local' ? `<span class="row"><span class="soft">Choosing for</span>${seg('picking', [['0', 'P1'], ['1', 'P2']], String(picking), false)}</span>` : ''}
    </div>
    ${room ? `<div class="room"><span class="code">${room.code}</span><p role="status">${status}</p>${kind === 'host' && !friendHere ? '<button class="btn" data-do="copy">Copy invite link</button>' : ''}</div>` : ''}
    <div class="cards">${cards}</div>
    <div class="about">
      <div><h3>${shown.name}</h3><p>${shown.blurb}</p></div>
      <dl><dt>Special 1</dt><dd>${shown.s1}</dd><dt>Special 2</dt><dd>${shown.s2}</dd></dl>
    </div>
    <div class="settings">
      <div>Mode ${seg('mode', [['versus', 'Everyone for themselves'], ['coop', 'Together against waves']], settings.mode, locked)}</div>
      <div>Bots ${seg('bots', (settings.mode === 'coop' ? ['1', '2', '3', '4'] : ['0', '1', '2', '3', '4']).map((n) => [n, n]), String(settings.bots), locked)}</div>
      <div>Bot skill ${seg('level', [['0', 'Easy'], ['1', 'Fair'], ['2', 'Rough']], String(settings.level), locked)}</div>
    </div>
    <div class="row end">
      <button class="btn" data-do="leave">${online() ? 'Leave the room' : 'Back'}</button>
      ${locked ? '' : `<button class="btn go" data-do="start" ${waiting ? 'disabled' : ''}>Start the fight</button>`}
    </div>
  </main>`;
}

// ---------------------------------------------------------------- animated fighter cards

const cardPoses: Pose[] = ROSTER.map((_, i) => restPose(i));
let cardCanvases: HTMLCanvasElement[] = [];
function bindCards() {
  cardCanvases = [...ui.querySelectorAll<HTMLCanvasElement>('[data-card]')];
}

const cardSpin = ROSTER.map(() => false);

function moveCards(time: number) {
  for (let k = 0; k < ROSTER.length; k++) {
    const active = picks[picking] === k;
    const moves = ROSTER[k].moves;
    // The chosen fighter shows off its first combo and first special in a loop.
    const beat = Math.floor(time * 60) % 240;
    let st: Fighter['st'] = 'idle', move = '', t = Math.floor(time * 60);
    if (active) {
      let at = 40;
      for (const m of ['a1', 'a2', 'a3', 's1']) {
        const span = m === 's1' ? moves[m].dur : Math.min(moves[m].dur, 30);
        if (m === 's1') at = 150;
        if (beat >= at && beat < at + span) { st = 'attack'; move = m; t = beat - at; }
        at += span;
      }
    }
    const f = { kind: k, st, move, t, slot: k, held: 0, vy: 0, stun: 0 } as unknown as Fighter;
    const want = wantedPose(f, time, false);
    easePose(cardPoses[k], want.p, want.k);
    cardSpin[k] = move === 's1' && k === 3 && t < 50;
  }
}

function drawCards(time: number) {
  for (const el of cardCanvases) {
    const k = Number(el.dataset.card);
    const c = el.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, el.width, el.height);
    c.setTransform(2.1, 0, 0, 2.1, el.width / 2 - 8, el.height - 28);
    c.fillStyle = 'rgba(8,14,30,.5)'; c.beginPath(); c.ellipse(0, 1, 32, 7, 0, 0, 7); c.fill();
    drawPuppet(c, k, cardPoses[k], { time, grounded: true, spin: cardSpin[k] });
  }
}

// ---------------------------------------------------------------- actions

function act(cmd: string) {
  const [name, arg] = cmd.split(':');
  play('ui');
  switch (name) {
    case 'title': notice = ''; return show('title');
    case 'help': return show('help');
    case 'mute': toggleMute(); return render();
    case 'areas':
      renderer.showAreas = !renderer.showAreas;
      localStorage.setItem('rahina-areas', renderer.showAreas ? '1' : '0');
      return render();
    case 'join': notice = ''; return show('join');
    case 'solo':
    case 'local':
      kind = name; picking = 0; notice = '';
      if (kind === 'solo' && settings.bots === 0) settings.bots = 2;
      return show('setup');
    case 'host': return useRoom(Room.open(), 'host');
    case 'copy': {
      const btn = ui.querySelector<HTMLElement>('[data-do="copy"]');
      navigator.clipboard.writeText(inviteLink()).then(
        () => { if (btn) btn.textContent = 'Link copied'; },
        () => { prompt('Copy this link and send it to your friend:', inviteLink()); },
      );
      return;
    }
    case 'card':
      picks[picking] = Number(arg);
      if (online()) share();
      return render();
    case 'picking': picking = Number(arg) as 0 | 1; return render();
    case 'mode':
      settings = { ...settings, mode: arg as LobbySettings['mode'], bots: arg === 'coop' ? Math.max(1, settings.bots) : settings.bots };
      share();
      return render();
    case 'bots': settings = { ...settings, bots: Number(arg) }; share(); return render();
    case 'level': settings = { ...settings, level: Number(arg) }; share(); return render();
    case 'start': {
      if (!online()) return startOffline();
      if (kind !== 'host' || !friendHere) return;
      const m = { t: 'start' as const, m: matchNo + 1, seed: seed(), players: [...picks], s: settings };
      room?.send(m);
      return startOnline(m);
    }
    case 'resume': return show('play');
    case 'lobby':
      if (online()) room?.send({ t: 'lobby' });
      session = null;
      world = null;
      return show('setup');
    case 'leave':
      leaveRoom();
      world = null;
      notice = '';
      return show('title');
  }
}

ui.addEventListener('click', (e) => {
  unlockAudio();
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
  if (el && !(el as HTMLButtonElement).disabled) act(el.dataset.do!);
});
ui.addEventListener('submit', (e) => {
  e.preventDefault();
  unlockAudio();
  const code = String(new FormData(e.target as HTMLFormElement).get('code') ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  joinCode = code.slice(0, 5);
  if (joinCode.length !== 5) { notice = 'A room code has five letters.'; return render(); }
  useRoom(Room.join(joinCode), 'guest');
});
addEventListener('keydown', (e) => {
  if (e.code !== 'Escape') return;
  if (screen === 'play') show('pause');
  else if (screen === 'pause') show('play');
  else if (screen === 'help' || screen === 'join') act('title');
});
addEventListener('pagehide', () => room?.send({ t: 'bye' }));

if (joinCode.length === 5) screen = 'join';
render();
startClock(tick, draw);

// Lets automated checks look inside a running game. Not included in the published build.
if (import.meta.env.DEV) {
  Object.assign(window, { rahina: { get world() { return session?.world ?? world; }, get session() { return session; }, get screen() { return screen; }, input, startOffline } });
}
