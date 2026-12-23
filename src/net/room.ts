import Peer, { type DataConnection } from 'peerjs';
import type { InputPacket } from './rollback';

// Two browsers find each other through PeerJS' free public matchmaking server using a room code.
// After that, game traffic goes directly between the two computers.

/** Raise this whenever the simulation or messages change, so mismatched versions refuse to play. */
export const PROTOCOL = 2;

const PREFIX = 'rahina-brawl-';
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';

export interface LobbySettings {
  mode: 'versus' | 'coop';
  bots: number;
  level: number;
}

export type Message =
  | { t: 'hello'; v: number }
  | { t: 'pick'; kind: number }
  | { t: 'set'; s: LobbySettings }
  | { t: 'start'; m: number; seed: number; players: number[]; s: LobbySettings }
  | { t: 'lobby' }
  | { t: 'bye' }
  | InputPacket;

export type RoomStatus = 'opening' | 'waiting' | 'connecting' | 'connected' | 'closed' | 'failed';

export class Room {
  status: RoomStatus = 'opening';
  error = '';
  onStatus: () => void = () => {};
  onMessage: (m: Message) => void = () => {};

  private peer: Peer;
  private conn: DataConnection | null = null;
  private timer = 0;

  private constructor(readonly code: string, readonly host: boolean) {
    this.peer = host ? new Peer(PREFIX + code) : new Peer();
    this.peer.on('open', () => {
      if (host) return this.to('waiting');
      this.to('connecting');
      // Ordered delivery would hold back fresh inputs behind a lost packet, so it is off.
      this.attach(this.peer.connect(PREFIX + code, { reliable: false, serialization: 'json' }));
      this.timer = window.setTimeout(() => {
        if (this.status === 'connecting') this.fail('Could not reach the other player. A strict network or firewall may be blocking the connection.');
      }, 20000);
    });
    this.peer.on('connection', (c) => {
      if (this.conn) {
        c.on('open', () => c.close());
        return;
      }
      this.attach(c);
    });
    this.peer.on('error', (e) => {
      if (this.status === 'connected') return;
      const type = (e as { type?: string }).type;
      if (type === 'peer-unavailable') this.fail(`No open room with the code ${code}. Check the code, or ask your friend to host again.`);
      else if (type === 'unavailable-id') this.fail('That room code is already in use. Try hosting again.');
      else this.fail('Could not reach the matchmaking server. Check your connection and try again.');
    });
  }

  static open(): Room {
    let code = '';
    const bytes = crypto.getRandomValues(new Uint8Array(5));
    for (const b of bytes) code += LETTERS[b % LETTERS.length];
    return new Room(code, true);
  }

  static join(code: string): Room {
    return new Room(code.trim().toUpperCase(), false);
  }

  send(m: Message) {
    if (this.conn?.open) this.conn.send(m);
  }

  close() {
    this.send({ t: 'bye' });
    this.onStatus = () => {};
    this.onMessage = () => {};
    clearTimeout(this.timer);
    // Give the goodbye a moment to leave before tearing the connection down.
    const peer = this.peer;
    setTimeout(() => peer.destroy(), 150);
  }

  private attach(c: DataConnection) {
    this.conn = c;
    c.on('open', () => {
      clearTimeout(this.timer);
      this.to('connected');
      this.send({ t: 'hello', v: PROTOCOL });
    });
    c.on('data', (d) => this.onMessage(d as Message));
    c.on('close', () => {
      if (this.status !== 'failed') this.to('closed');
    });
  }

  private to(s: RoomStatus) {
    this.status = s;
    this.onStatus();
  }

  private fail(msg: string) {
    this.error = msg;
    this.to('failed');
  }
}
