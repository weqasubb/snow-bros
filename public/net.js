// Online Multiplayer WebSocket Client — v2 Compact Protocol, Auto-Reconnect & Low-Latency Ping
import { encodeInput, unpackSnapshot } from '../shared/netpack.js';

export class SnowNetClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.connected = false;
    this.compactV2 = false;
    this.serverUrl = this.getDefaultServerUrl();
    this.roomCode = sessionStorage.getItem('snow_room') || '';
    this.token = sessionStorage.getItem('snow_token') || '';
    this.slot = -1;
    this.manualClose = false;
    this.reconnectTimer = null;
    this.pingMs = null;
    this.pingTimer = null;
    this.inputSeq = 0;
    this.lastAckSeq = 0;
    this.lastMask = -1;
  }

  getDefaultServerUrl() {
    const saved = localStorage.getItem('snow_server_url');
    if (saved) return saved;
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${location.host}/ws`;
    }
    return 'ws://localhost:8080/ws';
  }

  setServerUrl(url) {
    const cleaned = (url || '').trim();
    if (!cleaned) return;
    this.serverUrl = cleaned;
    localStorage.setItem('snow_server_url', cleaned);
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return Promise.resolve();
    }
    this.manualClose = false;
    this.compactV2 = false;
    this.lastMask = -1;
    return new Promise((resolve, reject) => {
      let settled = false;
      try {
        this.ws = new WebSocket(this.serverUrl);
      } catch (err) {
        reject(err);
        return;
      }

      this.ws.onopen = () => {
        this.connected = true;
        this.handlers.onStatus?.('connected');
        // Request compact v2 protocol (server safely ignores if v1)
        this.send({ type: 'hello', v: 2 });
        if (this.roomCode && this.token) {
          this.send({ type: 'reconnect', code: this.roomCode, token: this.token });
        }
        // Send initial ping right away for fast RTT readout
        this._sendPing();
        this._startPing();
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      this.ws.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        this._handleMessage(msg);
      };

      this.ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error('Could not connect to multiplayer server.'));
        }
      };

      this.ws.onclose = () => {
        this.connected = false;
        this.compactV2 = false;
        this._stopPing();
        this.handlers.onStatus?.('disconnected');
        if (!this.manualClose && this.roomCode && this.token) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => {
            this.connect().catch(() => {});
          }, 1500);
        }
      };
    });
  }

  _sendPing() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const t = Math.round(performance.now() * 10) / 10;
    if (this.compactV2) this.ws.send(`{"t":"p","n":${t}}`);
    else this.send({ type: 'ping', t });
  }

  _startPing() {
    this._stopPing();
    this.pingTimer = setInterval(() => {
      if (this.connected && !document.hidden) {
        this._sendPing();
      }
    }, 2500);
  }

  _stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _handleMessage(msg) {
    // Fast path: ultra-compact pong { t: 'q', n }
    if (msg.t === 'q') {
      const rawRtt = Math.max(1, Math.round(performance.now() - (msg.n || performance.now())));
      if (rawRtt < 60000) {
        this.pingMs = this.pingMs == null ? rawRtt : Math.round(this.pingMs * 0.35 + rawRtt * 0.65);
        this.handlers.onPing?.(this.pingMs);
      }
      return;
    }
    // Fast path: compact v2 state packet { t: 's', p, d, e, a }
    if (msg.t === 's') {
      const state = unpackSnapshot(msg.d);
      if (typeof msg.a === 'number') this.lastAckSeq = msg.a;
      this.handlers.onState?.({
        type: 'state',
        pausedForReconnect: Boolean(msg.p),
        state,
        events: msg.e || [],
        ack: msg.a || 0,
        recvAt: performance.now(),
      });
      return;
    }

    switch (msg.type) {
      case 'welcome':
        if (msg.v === 2) {
          this.compactV2 = true;
        }
        break;
      case 'hello_ack':
        if (msg.v === 2) {
          this.compactV2 = true;
        }
        break;
      case 'pong': {
        const rawRtt = Math.max(1, Math.round(performance.now() - (msg.t || performance.now())));
        // Light sanity filter only for wildly impossible clock delta
        if (rawRtt < 60000) {
          this.pingMs = this.pingMs == null ? rawRtt : Math.round(this.pingMs * 0.35 + rawRtt * 0.65);
          this.handlers.onPing?.(this.pingMs);
        }
        break;
      }
      case 'joined':
        this.slot = msg.slot;
        this.token = msg.token;
        this.roomCode = msg.room.code;
        this.lastMask = -1;
        sessionStorage.setItem('snow_token', this.token);
        sessionStorage.setItem('snow_room', this.roomCode);
        this.handlers.onJoined?.(msg);
        break;
      case 'room':
        this.handlers.onRoom?.(msg.room);
        break;
      case 'searching':
        this.handlers.onSearching?.(msg);
        break;
      case 'search_cancelled':
        this.handlers.onSearchCancelled?.();
        break;
      case 'started':
        this.lastMask = -1;
        this.inputSeq = 0;
        this.lastAckSeq = 0;
        this.handlers.onStarted?.({ ...msg, recvAt: performance.now() });
        break;
      case 'state':
        this.handlers.onState?.({ ...msg, recvAt: performance.now() });
        break;
      case 'reconnect_failed':
        clearTimeout(this.reconnectTimer);
        this.clearSession();
        this.handlers.onReconnectFailed?.();
        break;
      case 'left':
        this.clearSession();
        this.handlers.onLeft?.();
        break;
      case 'error':
        this.handlers.onError?.(msg.message);
        break;
      default:
        break;
    }
  }

  clearSession() {
    this.roomCode = '';
    this.token = '';
    this.slot = -1;
    this.lastMask = -1;
    sessionStorage.removeItem('snow_room');
    sessionStorage.removeItem('snow_token');
  }

  send(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  createRoom(name, isPrivate = true) {
    this.send({ type: 'create_room', name, isPrivate });
  }

  joinRoom(code, name) {
    this.send({ type: 'join_room', code, name });
  }

  quickMatch(name) {
    this.send({ type: 'quick_match', name });
  }

  cancelQuickMatch() {
    this.send({ type: 'cancel_quick_match' });
  }

  startGame(stage = 1) {
    this.send({ type: 'start_game', stage });
  }

  restart() {
    this.send({ type: 'restart' });
  }

  sendInput(input, force = false) {
    const mask = encodeInput(input);
    if (!force && mask === this.lastMask) return this.inputSeq;
    this.lastMask = mask;
    this.inputSeq = (this.inputSeq + 1) & 0xffff;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (this.compactV2) {
        this.ws.send(`{"t":"i","m":${mask},"q":${this.inputSeq}}`);
      } else {
        this.ws.send(JSON.stringify({ type: 'input', input }));
      }
    }
    return this.inputSeq;
  }

  leaveRoom() {
    clearTimeout(this.reconnectTimer);
    this.send({ type: 'leave_room' });
    this.clearSession();
  }

  disconnect() {
    this.manualClose = true;
    clearTimeout(this.reconnectTimer);
    this._stopPing();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
