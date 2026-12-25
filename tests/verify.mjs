// End-to-end verification for Snow Bros Arcade:
//   1. All 50 stages valid, distinct layouts, 5 bosses present
//   2. Progressive snow coating -> snowball -> kick -> chain combo -> stage clear
//   3. Boss snowball damage & defeat
//   4. Pure-Node HTTP + RFC 6455 WebSocket server: create/join, quick match,
//      synchronized inputs/state, and disconnect -> reconnect with session token.

import assert from 'assert';
import crypto from 'crypto';
import net from 'net';
import http from 'http';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

import { STAGES } from '../shared/stages.js';
import { SnowBrosEngine } from '../shared/engine.js';
import { TOTAL_STAGES, ARENA_LEFT, ARENA_RIGHT, ARENA_BOTTOM, FIXED_DT } from '../shared/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function testStages() {
  assert.strictEqual(STAGES.length, TOTAL_STAGES, 'Must have 50 stages');
  const signatures = new Set();
  const bossStages = [];

  for (const st of STAGES) {
    assert(st.platforms.length >= 5, `Stage ${st.num} needs >= 5 platforms`);
    for (const p of st.platforms) {
      assert(p.x >= ARENA_LEFT && p.x + p.w <= ARENA_RIGHT, `Stage ${st.num} platform out of X bounds`);
      assert(p.y > 24 && p.y < ARENA_BOTTOM, `Stage ${st.num} platform out of Y bounds`);
    }
    assert(st.enemies.length >= 2, `Stage ${st.num} needs enemies`);
    if (st.boss) bossStages.push(st.num);
    const sig = st.platforms.map((p) => `${p.x},${p.y},${p.w},${p.isWall ? 'W' : 'L'}`).join('|');
    signatures.add(sig);
  }

  assert.deepStrictEqual(bossStages, [10, 20, 30, 40, 50], 'Bosses must appear on stages 10, 20, 30, 40, 50');
  assert.strictEqual(STAGES[9].boss.id, 'mogera', 'Stage 10 boss must be Mogera');
  assert.strictEqual(STAGES[19].boss.id, 'gamakichi', 'Stage 20 boss must be Gamakichi');
  assert.strictEqual(STAGES[29].boss.id, 'tochan_kachan', 'Stage 30 boss must be To-Chan & Ka-Chan');
  assert.strictEqual(STAGES[39].boss.id, 'bignose', 'Stage 40 boss must be Big Nose');
  assert.strictEqual(STAGES[49].boss.id, 'rock_bubbles', 'Stage 50 boss must be Rock Bubbles');
  assert.strictEqual(STAGES[49].spikedCeiling, true, 'Stage 50 must have spiked ceiling');
  assert(signatures.size >= 48, `Expected distinct layouts across 50 stages, got ${signatures.size}`);
  console.log(`✅ Stages check passed: 50 floors, ${signatures.size} unique layouts, 5 authentic 1990 bosses`);
}

function testSnowMechanics() {
  const engine = new SnowBrosEngine({ coOp: false, startStage: 1 });
  engine.phase = 'playing';
  engine.enemies = [];
  engine.snowballs = [];

  // Place 3 enemies on bottom floor in front of Nick
  const p = engine.players[0];
  p.x = 60; p.y = ARENA_BOTTOM; p.dir = 1; p.invuln = 0;
  engine.spawnEnemy('goblin', 95, ARENA_BOTTOM, 1);
  engine.spawnEnemy('goblin', 145, ARENA_BOTTOM, -1);
  engine.spawnEnemy('drake', 195, ARENA_BOTTOM, -1);

  // Coat enemy #0 four times to freeze into a snowball
  const e0 = engine.enemies[0];
  for (let hit = 1; hit <= 4; hit++) {
    const idx = engine.enemies.indexOf(e0);
    if (idx !== -1) engine.coatEnemy(e0, idx, 1, 0, 1);
  }
  assert.strictEqual(engine.snowballs.length, 1, 'Enemy must freeze into a snowball after 4 hits');
  assert.strictEqual(engine.enemies.length, 2, '2 unfrozen enemies should remain');

  // Position Nick next to snowball & kick it right!
  p.x = engine.snowballs[0].x - 14;
  p.dir = 1;
  const kicked = engine.tryKickSnowball(p);
  assert.strictEqual(kicked, true, 'Nick must be able to kick stationary snowball');
  assert.strictEqual(engine.snowballs[0].rolling, true, 'Snowball must be rolling');

  const startScore = p.score;
  // Step simulation so snowball rolls across both remaining enemies
  for (let i = 0; i < 120; i++) engine.step(FIXED_DT);
  assert.strictEqual(engine.enemies.length, 0, 'Rolling snowball must eliminate both enemies in path');
  assert(p.score >= startScore + 2500, `Expected combo bonus score >= ${startScore + 2500}, got ${p.score}`);

  // Fast-forward snowball bursting & stage clear transition
  for (let i = 0; i < 360; i++) engine.step(FIXED_DT);
  assert(engine.phase === 'stage_clear' || engine.stageNum === 2, `Expected stage clear/advance, got phase=${engine.phase} stage=${engine.stageNum}`);
  console.log(`✅ Snow mechanics check passed: freeze -> kick -> multi-kill combo (${p.score} pts) -> stage clear`);
}

function testBossEncounter() {
  // Stage 10: Mogera (single perched boss)
  const e10 = new SnowBrosEngine({ coOp: false, startStage: 10 });
  e10.phase = 'playing';
  assert(e10.boss && e10.boss.bossId === 'mogera', 'Stage 10 must spawn Mogera boss');
  const startHp = e10.boss.hp;
  e10.damageBoss(e10.boss, 3, 0, e10.boss.x, e10.boss.y);
  assert.strictEqual(e10.boss.hp, startHp - 3, 'Boss HP should drop on snowball hit');
  e10.damageBoss(e10.boss, e10.boss.hp, 0, e10.boss.x, e10.boss.y);
  assert.strictEqual(e10.boss, null, 'Mogera must be defeated at 0 HP');
  assert(e10.items.length >= 4, 'Defeating boss must shower treasures');

  // Stage 30 & 50: Dual bosses!
  const e30 = new SnowBrosEngine({ coOp: false, startStage: 30 });
  assert.strictEqual(e30.bosses.length, 2, 'Stage 30 must spawn dual To-Chan & Ka-Chan bosses');
  const e50 = new SnowBrosEngine({ coOp: false, startStage: 50 });
  assert.strictEqual(e50.bosses.length, 2, 'Stage 50 must spawn dual Rock Bubbles statues');
  assert.strictEqual(e50.stage.spikedCeiling, true, 'Stage 50 must enable spiked ceiling');

  // Authentic 1990 potion effects: Red=Speed, Blue=Power, Yellow=Range, Green=Fly
  const ep = new SnowBrosEngine({ coOp: false, startStage: 1 });
  ep.phase = 'playing';
  const p = ep.players[0];
  ep.collectItem(p, { type: 'potion_red', x: p.x, y: p.y });
  ep.collectItem(p, { type: 'potion_blue', x: p.x, y: p.y });
  ep.collectItem(p, { type: 'potion_yellow', x: p.x, y: p.y });
  ep.collectItem(p, { type: 'potion_green', x: p.x, y: p.y });
  assert.strictEqual(p.hasRed, true, 'Red potion must grant persistent Speed Up');
  assert.strictEqual(p.hasBlue, true, 'Blue potion must grant persistent Power Up');
  assert.strictEqual(p.hasYellow, true, 'Yellow potion must grant persistent Range Up');
  assert(p.greenTimer > 0, 'Green potion must grant Giant Flying state');
  console.log('✅ Boss & Potion checks passed: Mogera, dual To-Chan/Ka-Chan, Rock Bubbles + spiked ceiling, authentic potions');
}

// Minimal RFC 6455 test client over raw Node net.Socket
class TestWSClient {
  constructor(port) {
    this.port = port;
    this.messages = [];
    this.waiters = [];
    this.buf = Buffer.alloc(0);
  }

  connect() {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
      this.socket = net.createConnection(this.port, '127.0.0.1', () => {
        this.socket.write(
          `GET /ws HTTP/1.1\r\nHost: 127.0.0.1:${this.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
        );
      });
      let upgraded = false;
      this.socket.on('data', (chunk) => {
        this.buf = Buffer.concat([this.buf, chunk]);
        if (!upgraded) {
          const idx = this.buf.indexOf('\r\n\r\n');
          if (idx === -1) return;
          upgraded = true;
          this.buf = this.buf.subarray(idx + 4);
          resolve();
        }
        this._parse();
      });
      this.socket.on('error', reject);
    });
  }

  _parse() {
    while (this.buf.length >= 2) {
      const opcode = this.buf[0] & 0x0f;
      let len = this.buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        off = 10;
      }
      if (this.buf.length < off + len) return;
      const payload = this.buf.subarray(off, off + len);
      this.buf = this.buf.subarray(off + len);
      if (opcode === 0x1) {
        const msg = JSON.parse(payload.toString('utf8'));
        const wi = this.waiters.findIndex((w) => w.pred(msg));
        if (wi !== -1) {
          const w = this.waiters.splice(wi, 1)[0];
          clearTimeout(w.timer);
          w.resolve(msg);
        } else {
          this.messages.push(msg);
        }
      }
    }
  }

  sendJSON(obj) {
    const data = Buffer.from(JSON.stringify(obj), 'utf8');
    const mask = crypto.randomBytes(4);
    let header;
    if (data.length < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x81;
      header[1] = 0x80 | data.length;
    } else {
      header = Buffer.alloc(4);
      header[0] = 0x81;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(data.length, 2);
    }
    const masked = Buffer.from(data);
    for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i & 3];
    this.socket.write(Buffer.concat([header, mask, masked]));
  }

  waitFor(pred, label = 'message', timeout = 4000) {
    const existing = this.messages.findIndex(pred);
    if (existing !== -1) return Promise.resolve(this.messages.splice(existing, 1)[0]);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${label}`)), timeout);
      this.waiters.push({ pred, resolve, timer });
    });
  }

  close() {
    this.socket?.destroy();
  }
}

async function testOnlineMultiplayer() {
  const port = 18080 + Math.floor(Math.random() * 1000);
  const proc = spawn(process.execPath, [path.join(ROOT, 'server/index.js')], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server failed to start')), 4000);
    proc.stdout.on('data', (d) => {
      if (d.toString().includes('listening')) {
        clearTimeout(timer);
        resolve();
      }
    });
    proc.stderr.on('data', (d) => process.stderr.write(d));
  });

  try {
    // 1. Health endpoint
    const health = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/health`, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve(JSON.parse(body)));
      }).on('error', reject);
    });
    assert.strictEqual(health.ok, true, '/health must return ok: true');

    // 2. Private room create -> join -> start -> synced state
    const c1 = new TestWSClient(port);
    const c2 = new TestWSClient(port);
    await Promise.all([c1.connect(), c2.connect()]);

    c1.sendJSON({ type: 'create_room', name: 'NICK' });
    const j1 = await c1.waitFor((m) => m.type === 'joined', 'c1 joined');
    assert.strictEqual(j1.slot, 0);
    const code = j1.room.code;

    c2.sendJSON({ type: 'join_room', code, name: 'TOM' });
    const j2 = await c2.waitFor((m) => m.type === 'joined', 'c2 joined');
    assert.strictEqual(j2.slot, 1);

    c1.sendJSON({ type: 'start_game', stage: 1 });
    await Promise.all([
      c1.waitFor((m) => m.type === 'started', 'c1 started'),
      c2.waitFor((m) => m.type === 'started', 'c2 started'),
    ]);

    c1.sendJSON({ type: 'input', input: { left: false, right: true, jump: false, attack: true } });
    const s2 = await c2.waitFor((m) => m.type === 'state', 'c2 synced state');
    assert.strictEqual(s2.state.players.length, 2, 'State must sync both players');

    // 3. Disconnect & reconnect with session token!
    const token2 = j2.token;
    c2.close();
    const pauseNotice = await c1.waitFor((m) => m.type === 'state' && m.pausedForReconnect === true, 'reconnect pause');
    assert.strictEqual(pauseNotice.pausedForReconnect, true, 'Game should pause gracefully for reconnect');

    const c2Back = new TestWSClient(port);
    await c2Back.connect();
    c2Back.sendJSON({ type: 'reconnect', code, token: token2 });
    const rej = await c2Back.waitFor((m) => m.type === 'joined' && m.reconnected === true, 'c2 reconnect');
    assert.strictEqual(rej.slot, 1, 'Reconnected player must reclaim slot 1');

    // 4. Quick match auto-pairing
    const q1 = new TestWSClient(port);
    const q2 = new TestWSClient(port);
    await Promise.all([q1.connect(), q2.connect()]);
    q1.sendJSON({ type: 'quick_match', name: 'P1' });
    await q1.waitFor((m) => m.type === 'searching', 'q1 searching');
    q2.sendJSON({ type: 'quick_match', name: 'P2' });
    await Promise.all([
      q1.waitFor((m) => m.type === 'started', 'q1 quick match started'),
      q2.waitFor((m) => m.type === 'started', 'q2 quick match started'),
    ]);

    c1.close(); c2Back.close(); q1.close(); q2.close();
    console.log(`✅ Online multiplayer check passed: /health, room code "${code}", sync, reconnect, quick match`);
  } finally {
    proc.kill();
  }
}

async function main() {
  testStages();
  testSnowMechanics();
  testBossEncounter();
  await testOnlineMultiplayer();
  console.log('\n🎉 ALL SNOW BROS VERIFICATION TESTS PASSED!');
}

main().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
