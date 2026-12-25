// Authoritative Online Co-op Room Manager (Quick Match, Private Codes, Reconnection)
import crypto from 'crypto';
import { SnowBrosEngine } from '../shared/engine.js';
import { FIXED_DT } from '../shared/constants.js';
import { decodeInput, packSnapshot } from '../shared/netpack.js';
import { encodeTextFrame } from './ws.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RECONNECT_GRACE_MS = 45000;
const SIM_TICK_MS = 1000 / 60;
const BROADCAST_INTERVAL_MS = 29.0; // Locks cleanly to every 2nd 16.6ms tick = exact steady 30Hz (no 50ms skips!)

function generateCode(existing) {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

function makeToken() {
  return crypto.randomBytes(12).toString('hex');
}

class GameRoom {
  constructor(code, isPrivate, onEmpty) {
    this.code = code;
    this.isPrivate = isPrivate;
    this.onEmpty = onEmpty;
    this.slots = [null, null]; // { token, name, ws, disconnectedAt, lastSeq }
    this.started = false;
    this.engine = new SnowBrosEngine({ coOp: true, startStage: 1, noHitstop: true });
    this.pendingEvents = [];
    this.accumulator = 0;
    this.lastTime = performance.now();
    this.lastBroadcastAt = 0;
    this.nextTickAt = 0;
    this.timer = null;
    this.destroyed = false;
  }

  getPlayerCount(includeDisconnected = false) {
    return this.slots.filter((s) => s && (includeDisconnected || s.ws)).length;
  }

  getFreeSlot() {
    const idx = this.slots.findIndex((s) => !s);
    return idx;
  }

  addPlayer(ws, name, existingToken = null) {
    // Reconnect check
    if (existingToken) {
      const idx = this.slots.findIndex((s) => s && s.token === existingToken);
      if (idx !== -1) {
        const slot = this.slots[idx];
        slot.ws = ws;
        slot.disconnectedAt = null;
        if (this.engine.players[idx]) this.engine.players[idx].disconnected = false;
        return { slot: idx, token: slot.token, reconnected: true };
      }
    }

    const freeIdx = this.getFreeSlot();
    if (freeIdx === -1) return null;
    const token = makeToken();
    this.slots[freeIdx] = {
      token,
      name: (name || (freeIdx === 0 ? 'NICK' : 'TOM')).slice(0, 10).toUpperCase(),
      ws,
      disconnectedAt: null,
      lastSeq: 0,
    };
    if (this.engine.players[freeIdx]) {
      this.engine.players[freeIdx].name = this.slots[freeIdx].name;
      this.engine.players[freeIdx].disconnected = false;
    }
    return { slot: freeIdx, token, reconnected: false };
  }

  markDisconnected(slotIdx) {
    const slot = this.slots[slotIdx];
    if (!slot) return;
    slot.ws = null;
    slot.disconnectedAt = Date.now();
    if (this.engine.players[slotIdx]) {
      this.engine.players[slotIdx].disconnected = true;
      this.engine.players[slotIdx].input = { left: false, right: false, up: false, down: false, jump: false, attack: false };
    }
    this.broadcastRoomState();

    // Clean up if nobody is connected for too long
    if (this.getPlayerCount(false) === 0 && !this.started) {
      this.destroy();
    }
  }

  removePlayer(slotIdx) {
    this.slots[slotIdx] = null;
    this.broadcastRoomState();
    if (this.getPlayerCount(true) === 0) {
      this.destroy();
    }
  }

  startGame(startStage = 1) {
    const stage = Math.max(1, Math.min(50, Number(startStage) || 1));
    this.engine.resetGame({ coOp: true, startStage: stage });
    this.slots.forEach((s, idx) => {
      if (s && this.engine.players[idx]) {
        this.engine.players[idx].name = s.name;
      }
    });
    this.started = true;
    this.lastTime = performance.now();
    this.lastBroadcastAt = this.lastTime;
    this.nextTickAt = this.lastTime + SIM_TICK_MS;
    this.accumulator = 0;
    this.pendingEvents = [];

    if (!this.timer) {
      this._scheduleTick(SIM_TICK_MS);
    }
    this.broadcastRoomState();
    this.broadcast({ type: 'started', stage, state: this.engine.getSnapshot(), events: this.engine.consumeEvents() });
  }

  _scheduleTick(delayMs) {
    if (this.destroyed) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      try {
        this._tick();
      } catch (err) {
        console.error(`[Room ${this.code} tick error]`, err);
        this.accumulator = 0;
        if (!this.destroyed) this._scheduleTick(SIM_TICK_MS);
      }
    }, Math.max(1, Math.round(delayMs)));
  }

  _tick() {
    if (this.destroyed) return;
    const now = performance.now();
    const wallNow = Date.now();
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;

    // Expire long-disconnected players
    let anyExpired = false;
    for (let i = 0; i < 2; i++) {
      const s = this.slots[i];
      if (s && !s.ws && s.disconnectedAt && wallNow - s.disconnectedAt > RECONNECT_GRACE_MS) {
        this.slots[i] = null;
        anyExpired = true;
      }
    }
    if (anyExpired) this.broadcastRoomState();

    if (this.getPlayerCount(false) === 0) {
      if (this.getPlayerCount(true) === 0) {
        this.destroy();
        return;
      }
      this._scheduleTick(250);
      return;
    }

    // Pause simulation gracefully while waiting for a reconnecting partner
    const waitingReconnect = this.started && this.slots.some((s) => s && !s.ws);
    if (!waitingReconnect) {
      this.accumulator += dt;
      while (this.accumulator >= FIXED_DT) {
        this.engine.step(FIXED_DT);
        const evs = this.engine.consumeEvents();
        if (evs.length) this.pendingEvents.push(...evs);
        this.accumulator -= FIXED_DT;
      }
    }

    // Steady ~30Hz broadcast prevents TCP bufferbloat & keeps ping low on mobile!
    if (now - this.lastBroadcastAt >= BROADCAST_INTERVAL_MS) {
      this.lastBroadcastAt = now;
      const events = this.pendingEvents;
      const snap = this.engine.getSnapshot();
      const hasV1 = this.slots.some((s) => s && s.ws && !s.ws.closed && !s.ws.compactV2);
      const hasV2 = this.slots.some((s) => s && s.ws && !s.ws.closed && s.ws.compactV2);

      let frameV1 = null;
      let packed = null;
      if (hasV1) {
        frameV1 = encodeTextFrame(
          JSON.stringify({
            type: 'state',
            pausedForReconnect: waitingReconnect,
            state: snap,
            events,
          }),
        );
      }
      if (hasV2) {
        packed = packSnapshot(snap);
      }

      let deliveredAny = false;
      for (let i = 0; i < 2; i++) {
        const s = this.slots[i];
        if (!s || !s.ws || s.ws.closed) continue;
        // Backpressure guard: drop non-event routine state frame on backed-up sockets
        // so slow mobile connections don't accumulate seconds of lag/high ping.
        if (s.ws.isCongested() && events.length === 0) continue;
        if (s.ws.compactV2) {
          const frame = encodeTextFrame(
            JSON.stringify({
              t: 's',
              p: waitingReconnect ? 1 : 0,
              d: packed,
              e: events.length ? events : 0,
              a: s.lastSeq || 0,
            }),
          );
          s.ws._sendRaw(frame);
        } else if (frameV1) {
          s.ws._sendRaw(frameV1);
        }
        deliveredAny = true;
      }
      if (deliveredAny || this.pendingEvents.length > 64) {
        this.pendingEvents = [];
      }
    }

    // Drift-compensated next tick
    this.nextTickAt += SIM_TICK_MS;
    if (this.nextTickAt < now) this.nextTickAt = now + SIM_TICK_MS;
    this._scheduleTick(this.nextTickAt - performance.now());
  }

  getRoomInfo() {
    return {
      code: this.code,
      isPrivate: this.isPrivate,
      started: this.started,
      players: this.slots.map((s, idx) =>
        s
          ? {
              slot: idx,
              name: s.name,
              connected: Boolean(s.ws),
            }
          : null,
      ),
    };
  }

  broadcastRoomState() {
    this.broadcast({ type: 'room', room: this.getRoomInfo() });
  }

  broadcast(msg) {
    const frame = encodeTextFrame(JSON.stringify(msg));
    for (const s of this.slots) {
      if (s && s.ws && !s.ws.closed) {
        s.ws._sendRaw(frame);
      }
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.onEmpty(this.code);
  }
}

export class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.quickQueue = []; // [{ ws, name }]
    this.clientMeta = new WeakMap(); // ws -> { room, slot, token }
  }

  getStats() {
    let onlinePlayers = 0;
    for (const room of this.rooms.values()) {
      onlinePlayers += room.getPlayerCount(false);
    }
    return {
      rooms: this.rooms.size,
      onlinePlayers,
      quickQueue: this.quickQueue.length,
    };
  }

  attach(ws) {
    ws.sendJSON({ type: 'welcome', v: 2, stats: this.getStats() });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (!msg) return;
      // Fast path: ultra-compact v2 bitmask input packet { t: 'i', m, q }
      if (msg.t === 'i') {
        const meta = this.clientMeta.get(ws);
        if (!meta || !meta.room || !meta.room.started) return;
        const slot = meta.room.slots[meta.slot];
        if (slot && typeof msg.q === 'number') slot.lastSeq = msg.q;
        meta.room.engine.setInput(meta.slot, decodeInput(msg.m));
        return;
      }
      // Fast path: ultra-compact ping/pong { t: 'p', n }
      if (msg.t === 'p') {
        ws._sendFrame(0x1, `{"t":"q","n":${Number(msg.n) || 0}}`);
        return;
      }
      if (typeof msg.type !== 'string') return;
      this.handleMessage(ws, msg);
    });

    ws.on('close', () => {
      this._removeFromQueue(ws);
      const meta = this.clientMeta.get(ws);
      if (meta && meta.room && !meta.room.destroyed) {
        meta.room.markDisconnected(meta.slot);
      }
      this.clientMeta.delete(ws);
    });
  }

  _removeFromQueue(ws) {
    this.quickQueue = this.quickQueue.filter((item) => item.ws !== ws && !item.ws.closed);
  }

  _leaveCurrent(ws, permanent = true) {
    this._removeFromQueue(ws);
    const meta = this.clientMeta.get(ws);
    if (meta && meta.room && !meta.room.destroyed) {
      if (permanent) meta.room.removePlayer(meta.slot);
      else meta.room.markDisconnected(meta.slot);
    }
    this.clientMeta.delete(ws);
  }

  _createRoom(isPrivate) {
    const code = generateCode(this.rooms);
    const room = new GameRoom(code, isPrivate, (c) => this.rooms.delete(c));
    this.rooms.set(code, room);
    return room;
  }

  handleMessage(ws, msg) {
    switch (msg.type) {
      case 'hello': {
        if (msg.v === 2) {
          ws.compactV2 = true;
          ws.sendJSON({ type: 'hello_ack', v: 2 });
        }
        break;
      }

      case 'ping': {
        ws.sendJSON({ type: 'pong', t: msg.t || Date.now() });
        break;
      }

      case 'create_room': {
        this._leaveCurrent(ws, true);
        const room = this._createRoom(msg.isPrivate !== false);
        const joined = room.addPlayer(ws, msg.name);
        this.clientMeta.set(ws, { room, slot: joined.slot, token: joined.token });
        ws.sendJSON({
          type: 'joined',
          slot: joined.slot,
          token: joined.token,
          room: room.getRoomInfo(),
        });
        room.broadcastRoomState();
        break;
      }

      case 'join_room': {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = this.rooms.get(code);
        if (!room || room.destroyed) {
          ws.sendJSON({ type: 'error', message: `Room "${code}" not found.` });
          return;
        }
        const prev = this.clientMeta.get(ws);
        if (prev && prev.room && prev.room !== room) {
          this._leaveCurrent(ws, true);
        }
        const joined = room.addPlayer(ws, msg.name, msg.token || null);
        if (!joined) {
          ws.sendJSON({ type: 'error', message: `Room "${code}" is full (2/2 players).` });
          return;
        }
        this._removeFromQueue(ws);
        this.clientMeta.set(ws, { room, slot: joined.slot, token: joined.token });
        ws.sendJSON({
          type: 'joined',
          slot: joined.slot,
          token: joined.token,
          reconnected: joined.reconnected,
          room: room.getRoomInfo(),
          state: room.started ? room.engine.getSnapshot() : null,
        });
        room.broadcastRoomState();
        break;
      }

      case 'reconnect': {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = this.rooms.get(code);
        if (!room || room.destroyed || !msg.token) {
          ws.sendJSON({ type: 'reconnect_failed' });
          return;
        }
        const prev = this.clientMeta.get(ws);
        if (prev && prev.room && prev.room !== room) {
          this._leaveCurrent(ws, true);
        }
        const joined = room.addPlayer(ws, msg.name, msg.token);
        if (!joined || !joined.reconnected) {
          ws.sendJSON({ type: 'reconnect_failed' });
          return;
        }
        this.clientMeta.set(ws, { room, slot: joined.slot, token: joined.token });
        ws.sendJSON({
          type: 'joined',
          slot: joined.slot,
          token: joined.token,
          reconnected: true,
          room: room.getRoomInfo(),
          state: room.started ? room.engine.getSnapshot() : null,
        });
        room.broadcastRoomState();
        break;
      }

      case 'quick_match': {
        this._leaveCurrent(ws, true);
        // Clean dead entries
        this.quickQueue = this.quickQueue.filter((item) => !item.ws.closed && !item.ws.socket?.destroyed);
        if (this.quickQueue.length > 0) {
          const partner = this.quickQueue.shift();
          const room = this._createRoom(false);
          const j1 = room.addPlayer(partner.ws, partner.name);
          const j2 = room.addPlayer(ws, msg.name);
          this.clientMeta.set(partner.ws, { room, slot: j1.slot, token: j1.token });
          this.clientMeta.set(ws, { room, slot: j2.slot, token: j2.token });
          partner.ws.sendJSON({
            type: 'joined',
            slot: j1.slot,
            token: j1.token,
            room: room.getRoomInfo(),
          });
          ws.sendJSON({
            type: 'joined',
            slot: j2.slot,
            token: j2.token,
            room: room.getRoomInfo(),
          });
          // Auto-start Quick Match right away!
          room.startGame(1);
        } else {
          this.quickQueue.push({ ws, name: msg.name || 'NICK' });
          ws.sendJSON({ type: 'searching', position: this.quickQueue.length });
        }
        break;
      }

      case 'cancel_quick_match': {
        this._removeFromQueue(ws);
        ws.sendJSON({ type: 'search_cancelled' });
        break;
      }

      case 'start_game': {
        const meta = this.clientMeta.get(ws);
        if (!meta || !meta.room) return;
        meta.room.startGame(msg.stage || 1);
        break;
      }

      case 'restart': {
        const meta = this.clientMeta.get(ws);
        if (!meta || !meta.room) return;
        meta.room.startGame(1);
        break;
      }

      case 'input': {
        const meta = this.clientMeta.get(ws);
        if (!meta || !meta.room || !meta.room.started) return;
        meta.room.engine.setInput(meta.slot, msg.input || {});
        break;
      }

      case 'leave_room': {
        this._leaveCurrent(ws, true);
        ws.sendJSON({ type: 'left' });
        break;
      }

      default:
        break;
    }
  }
}
