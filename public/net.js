// Online Multiplayer WebSocket Client with Auto-Reconnect & Session Tokens

export class SnowNetClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.connected = false;
    this.serverUrl = this.getDefaultServerUrl();
    this.roomCode = sessionStorage.getItem('snow_room') || '';
    this.token = sessionStorage.getItem('snow_token') || '';
    this.slot = -1;
    this.manualClose = false;
    this.reconnectTimer = null;
    this.pingMs = null;
    this.pingTimer = null;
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
        // Auto-attempt session reconnect if we had an active room token
        if (this.roomCode && this.token) {
          this.send({ type: 'reconnect', code: this.roomCode, token: this.token });
        }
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
        this._stopPing();
        this.handlers.onStatus?.('disconnected');
        if (!this.manualClose && this.roomCode && this.token) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => {
            this.connect().catch(() => {});
          }, 1800);
        }
      };
    });
  }

  _startPing() {
    this._stopPing();
    this.pingTimer = setInterval(() => {
      if (this.connected) this.send({ type: 'ping', t: Date.now() });
    }, 5000);
  }

  _stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _handleMessage(msg) {
    switch (msg.type) {
      case 'pong':
        this.pingMs = Math.max(1, Date.now() - (msg.t || Date.now()));
        this.handlers.onPing?.(this.pingMs);
        break;
      case 'joined':
        this.slot = msg.slot;
        this.token = msg.token;
        this.roomCode = msg.room.code;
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
        this.handlers.onStarted?.(msg);
        break;
      case 'state':
        this.handlers.onState?.(msg);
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

  sendInput(input) {
    this.send({ type: 'input', input });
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
