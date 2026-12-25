// Pure Node.js RFC 6455 WebSocket helper (zero external dependencies)
import crypto from 'crypto';
import { EventEmitter } from 'events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const CONGESTED_BYTES = 32 * 1024;

export function encodeTextFrame(str) {
  const payloadLen = Buffer.byteLength(str, 'utf8');
  let headerLen = 2;
  if (payloadLen >= 65536) headerLen = 10;
  else if (payloadLen >= 126) headerLen = 4;
  const frame = Buffer.allocUnsafe(headerLen + payloadLen);
  frame[0] = 0x81; // FIN + text frame
  if (payloadLen < 126) {
    frame[1] = payloadLen;
  } else if (payloadLen < 65536) {
    frame[1] = 126;
    frame.writeUInt16BE(payloadLen, 2);
  } else {
    frame[1] = 127;
    frame.writeBigUInt64BE(BigInt(payloadLen), 2);
  }
  frame.write(str, headerLen, payloadLen, 'utf8');
  return frame;
}

export class WebSocketClient extends EventEmitter {
  constructor(socket) {
    super();
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.closed = false;
    this.alive = true;
    this.compactV2 = false;

    socket.setNoDelay(true);
    socket.setKeepAlive?.(true, 10000);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._cleanup());
    socket.on('error', () => this._cleanup());
    socket.on('end', () => this._cleanup());
  }

  isCongested() {
    return this.socket.writableLength > CONGESTED_BYTES;
  }

  _cleanup() {
    if (this.closed) return;
    this.closed = true;
    this.emit('close');
  }

  _onData(chunk) {
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        payloadLen = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }

      if (payloadLen > 1024 * 1024) {
        // Guard against oversized frames
        this.close(1009);
        return;
      }

      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + payloadLen) return;

      let maskKey = null;
      if (masked) {
        maskKey = this.buffer.subarray(offset, offset + 4);
        offset += 4;
      }

      const payload = Buffer.from(this.buffer.subarray(offset, offset + payloadLen));
      this.buffer = this.buffer.subarray(offset + payloadLen);

      if (masked && maskKey) {
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= maskKey[i & 3];
        }
      }

      if (opcode === 0x8) {
        // Close
        this.close();
        return;
      } else if (opcode === 0x9) {
        // Ping -> Pong
        this._sendFrame(0xA, payload);
      } else if (opcode === 0xA) {
        // Pong
        this.alive = true;
      } else if (opcode === 0x1) {
        // UTF-8 text frame
        this.alive = true;
        this.emit('message', payload.toString('utf8'));
      }
    }
  }

  _sendRaw(buf) {
    if (this.closed || this.socket.destroyed) return;
    try {
      this.socket.write(buf);
    } catch {
      this._cleanup();
    }
  }

  _sendFrame(opcode, data) {
    if (this.closed || this.socket.destroyed) return;
    if (opcode === 0x1 && typeof data === 'string') {
      this._sendRaw(encodeTextFrame(data));
      return;
    }
    const payload = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const len = payload.length;
    let headerLen = 2;
    if (len >= 65536) headerLen = 10;
    else if (len >= 126) headerLen = 4;
    const frame = Buffer.allocUnsafe(headerLen + len);
    frame[0] = 0x80 | opcode;
    if (len < 126) {
      frame[1] = len;
    } else if (len < 65536) {
      frame[1] = 126;
      frame.writeUInt16BE(len, 2);
    } else {
      frame[1] = 127;
      frame.writeBigUInt64BE(BigInt(len), 2);
    }
    payload.copy(frame, headerLen);
    this._sendRaw(frame);
  }

  sendJSON(obj) {
    this._sendFrame(0x1, JSON.stringify(obj));
  }

  ping() {
    this._sendFrame(0x9, Buffer.alloc(0));
  }

  close(code = 1000) {
    if (this.closed) return;
    try {
      const buf = Buffer.alloc(2);
      buf.writeUInt16BE(code, 0);
      this._sendFrame(0x8, buf);
      this.socket.end();
    } catch {
      // ignore
    }
    this._cleanup();
  }
}

export function acceptWebSocketUpgrade(req, socket) {
  const key = req.headers['sec-websocket-key'];
  const upgrade = (req.headers.upgrade || '').toLowerCase();
  if (!key || upgrade !== 'websocket') {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return null;
  }

  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ].join('\r\n'),
  );

  return new WebSocketClient(socket);
}
