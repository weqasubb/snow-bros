// Main client controller wiring SnowBrosEngine, Renderer, Audio, Low-Latency Touch,
// Online Co-op Snapshot Interpolation & Local Player Prediction
import {
  FIXED_DT,
  TOTAL_STAGES,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_BOTTOM,
  PHYSICS,
} from '../shared/constants.js';
import { STAGES, getStage } from '../shared/stages.js';
import { SnowBrosEngine } from '../shared/engine.js';
import { ArcadeRenderer } from './renderer.js?v=2';
import { getSprites } from './sprites.js';
import { audio } from './audio.js';
import { SnowNetClient } from './net.js';

// Polyfill CanvasRenderingContext2D.roundRect for older Android WebViews
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r = 0) {
    const rad = Array.isArray(r) ? r[0] : r;
    const clamped = Math.max(0, Math.min(rad, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + clamped, y);
    this.arcTo(x + w, y, x + w, y + h, clamped);
    this.arcTo(x + w, y + h, x, y + h, clamped);
    this.arcTo(x, y + h, x, y, clamped);
    this.arcTo(x, y, x + w, y, clamped);
    this.closePath();
    return this;
  };
}

const $ = (id) => document.getElementById(id);

const appEl = $('app');
const canvas = $('gameCanvas');
const renderer = new ArcadeRenderer(canvas);

// Populate Nick & Tom pixel previews on title screen
function drawTitlePreviews() {
  const sp = getSprites();
  const nickCtx = $('previewNick').getContext('2d');
  nickCtx.imageSmoothingEnabled = false;
  nickCtx.clearRect(0, 0, 36, 40);
  nickCtx.drawImage(sp.players[0].idle.r, 0, 0, 36, 40);

  const tomCtx = $('previewTom').getContext('2d');
  tomCtx.imageSmoothingEnabled = false;
  tomCtx.clearRect(0, 0, 36, 40);
  tomCtx.drawImage(sp.players[1].idle.l, 0, 0, 36, 40);
}
drawTitlePreviews();

// Populate stage selectors (1..50 with boss markers!)
function populateStages(sel) {
  sel.innerHTML = '';
  for (let i = 0; i < TOTAL_STAGES; i++) {
    const st = STAGES[i];
    const opt = document.createElement('option');
    opt.value = st.num;
    opt.textContent = st.boss ? `Stage ${st.num} ★ BOSS (${st.boss.name})` : `Stage ${st.num} — ${st.name}`;
    sel.appendChild(opt);
  }
}
populateStages($('stageSelect'));
populateStages($('onlineStageSelect'));

// Screen mode (WIDE / CLASSIC 4:3) persisted
const touchBtns = Array.from(document.querySelectorAll('.touch-btn'));
let cachedBtnRects = null;
const TOUCH_SLOP = 16; // generous thumb margin in CSS px

function invalidateTouchRects() {
  cachedBtnRects = null;
}

let screenMode = localStorage.getItem('snow_screen_mode') === 'classic' ? 'classic' : 'wide';
function applyScreenMode() {
  appEl.classList.toggle('screen-wide', screenMode === 'wide');
  appEl.classList.toggle('screen-classic', screenMode === 'classic');
  $('btnScreenSize').textContent = screenMode === 'wide' ? 'WIDE' : '4:3';
  invalidateTouchRects();
}
applyScreenMode();

// App state
let mode = 'menu'; // 'menu' | 'solo' | 'online'
let paused = false;
let localEngine = new SnowBrosEngine({ coOp: false, startStage: 1 });
let demoEngine = new SnowBrosEngine({ coOp: true, startStage: 1 });

// Online interpolation & local prediction state
let prevOnlineSnap = null;
let currOnlineSnap = null;
let snapRecvAt = 0;
let snapInterval = 34; // ms, dynamically smoothed to match actual server arrival rate
let pausedForReconnect = false;
const pred = {
  active: false,
  stageNum: -1,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  dir: 1,
  grounded: true,
  coyote: 0,
  jumpBuf: 0,
  prevJump: false,
  prevAttack: false,
  walkPhase: 0,
  throwAnim: 0,
  shootCd: 0,
  lastJumpAt: 0,
  lastMoveAt: 0,
  red: false,
  blue: false,
  yellow: false,
  green: false,
  accum: 0,
};
// Instant client-side predicted snow shots so pressing SNOW gives 0ms visual & audio reflex!
let localPredShots = [];
let nextPredShotId = -1;

// Touch auto-detect
const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
if (isTouchDevice) appEl.classList.add('show-touch');

// Shared input state
const keys = { left: false, right: false, up: false, down: false, jump: false, attack: false };

function setMode(next) {
  mode = next;
  clearInputs();
  appEl.classList.toggle('mode-play', next === 'solo' || next === 'online');
  appEl.classList.toggle('mode-menu', next === 'menu');
  $('btnPause').hidden = next === 'menu';
  $('netStatusBadge').hidden = next !== 'online';
  invalidateTouchRects();
}

function showOverlay(id) {
  if (id) clearInputs();
  ['overlayTitle', 'overlayOnline', 'overlayPause', 'overlayEnd'].forEach((k) => {
    $(k).hidden = k !== id;
  });
}

function showError(msg) {
  const el = $('lobbyError');
  el.textContent = msg;
  el.hidden = !msg;
}

function resetOnlineSmoothing(snap, recvAt = performance.now()) {
  prevOnlineSnap = snap;
  currOnlineSnap = snap;
  snapRecvAt = recvAt;
  snapInterval = 34;
  pred.active = false;
  pred.shootCd = 0;
  localPredShots = [];
  if (snap) syncLocalPredFromSnap(snap, true);
}

function spawnLocalPredShot() {
  if (!pred.active || !currOnlineSnap || currOnlineSnap.phase !== 'playing' || pausedForReconnect) return;
  const isLong = pred.yellow;
  const isPower = pred.blue;
  const isGiant = pred.green;
  const speed = isLong ? PHYSICS.SNOW_SHOT_LONG_SPEED : PHYSICS.SNOW_SHOT_SPEED;
  const life = isLong ? PHYSICS.SNOW_SHOT_LONG_LIFE : PHYSICS.SNOW_SHOT_LIFE;
  const sx = pred.x + pred.dir * 8;
  const sy = pred.y - 10;
  pred.shootCd = isPower ? PHYSICS.SNOW_POWER_COOLDOWN : PHYSICS.SNOW_COOLDOWN;
  pred.throwAnim = 0.18;
  localPredShots.push({
    id: nextPredShotId--,
    x: sx,
    y: sy,
    vx: pred.dir * speed,
    vy: -22,
    r: isPower || isGiant ? 6.0 : 4.5,
    dir: pred.dir,
    isPower,
    isLong,
    life,
    bornAt: performance.now(),
    matched: false,
  });
  if (localPredShots.length > 6) localPredShots.shift();
  audio.playEvent({ type: 'throw', power: isPower || isGiant ? 2 : 1 });
}

function updateLocalPredShots(dt) {
  if (!localPredShots.length || !currOnlineSnap) return;
  const stage = getStage(currOnlineSnap.stageNum);
  const serverShots = currOnlineSnap.shots || [];
  const now = performance.now();
  for (let i = localPredShots.length - 1; i >= 0; i--) {
    const s = localPredShots[i];
    s.life -= dt;
    s.x += s.vx * dt;
    s.vy += PHYSICS.SNOW_SHOT_GRAVITY * dt;
    s.y += s.vy * dt;

    let done = s.life <= 0 || s.x < ARENA_LEFT + 2 || s.x > ARENA_RIGHT - 2 || s.y > ARENA_BOTTOM;
    if (!done) {
      for (let w = 0; w < stage.walls.length; w++) {
        const wl = stage.walls[w];
        if (s.x > wl.x && s.x < wl.x + wl.w && s.y > wl.y && s.y < wl.y + wl.h) {
          done = true;
          break;
        }
      }
    }
    // Remove predicted shot once the authoritative server shot appears nearby (no double shot!)
    if (!done && now - s.bornAt > 40) {
      for (let k = 0; k < serverShots.length; k++) {
        const sv = serverShots[k];
        if (sv.dir === s.dir && Math.abs(sv.y - s.y) < 18 && Math.abs(sv.x - s.x) < 28) {
          done = true;
          break;
        }
      }
    }
    if (done) {
      localPredShots.splice(i, 1);
    }
  }
}

function syncLocalPredFromSnap(snap, hard = false, ack = 0) {
  const slot = net.slot;
  if (slot < 0 || !snap || !snap.players) return;
  const p = snap.players[slot];
  if (!p || !p.alive || p.trapped || snap.phase !== 'playing' || pausedForReconnect) {
    pred.active = false;
    pred.accum = 0;
    return;
  }
  const now = performance.now();
  const stageChanged = pred.stageNum !== snap.stageNum;
  pred.red = p.red;
  pred.blue = p.blue;
  pred.yellow = p.yellow;
  pred.green = p.green;

  // Hard reset ONLY on init, stage change, respawn, or massive impossible desync (>90px)
  const rawDist = Math.hypot(p.x - pred.x, p.y - pred.y);
  if (hard || !pred.active || stageChanged || rawDist > 90) {
    pred.active = true;
    pred.stageNum = snap.stageNum;
    pred.x = p.x;
    pred.y = p.y;
    pred.vx = 0;
    pred.vy = 0;
    pred.dir = p.dir;
    pred.grounded = p.grounded;
    pred.coyote = p.grounded ? 0.08 : 0;
    pred.walkPhase = p.walkPhase;
    pred.throwAnim = p.throwAnim;
    pred.accum = 0;
    return;
  }

  // CRITICAL: If server hasn't acknowledged our latest input state yet,
  // DO NOT pull the player backward or cancel mid-air jumps!
  const latestSeq = net.inputSeq || 0;
  const serverAck = ack || net.lastAckSeq || 0;
  if (serverAck !== latestSeq) return;

  const rttMs = Math.min(600, Math.max(20, net.pingMs || 120));
  const halfRttSec = (rttMs * 0.5) / 1000;
  const moveX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const speed = pred.red || pred.green ? PHYSICS.PLAYER_FAST_SPEED : PHYSICS.PLAYER_SPEED;

  // Estimate where the server WOULD be if it were caught up to the present moment
  let expectedX = p.x + moveX * speed * halfRttSec;
  expectedX = Math.max(ARENA_LEFT + 7, Math.min(ARENA_RIGHT - 7, expectedX));

  const errX = expectedX - pred.x;
  const idleLong = moveX === 0 && now - pred.lastMoveAt > 180;

  if (idleLong) {
    // Player is standing still and server is caught up — settle pixel-perfectly
    pred.x += (p.x - pred.x) * 0.25;
  } else if (Math.abs(errX) > 6) {
    // Very gentle drift correction during continuous movement (zero rubberband!)
    pred.x += errX * 0.08;
  }

  // Vertical reconciliation: NEVER slam player onto the ground mid-jump!
  const recentJump = now - pred.lastJumpAt < rttMs + 160;
  const inAirLocal = !pred.grounded || pred.vy < 0;
  if (!recentJump && !inAirLocal && p.grounded) {
    const errY = p.y - pred.y;
    if (Math.abs(errY) > 2) {
      pred.y += errY * 0.25;
    }
  } else if (!recentJump && p.grounded && pred.vy >= 0 && Math.abs(p.y - pred.y) > 44) {
    pred.y = p.y;
    pred.vy = 0;
    pred.grounded = true;
  }
}

function stepLocalPrediction(dt) {
  if (!pred.active || !currOnlineSnap || currOnlineSnap.phase !== 'playing' || pausedForReconnect) return;
  const stage = getStage(currOnlineSnap.stageNum);
  const w = PHYSICS.PLAYER_WIDTH;
  const h = PHYSICS.PLAYER_HEIGHT;
  const now = performance.now();

  if (pred.throwAnim > 0) pred.throwAnim = Math.max(0, pred.throwAnim - dt);
  if (pred.shootCd > 0) pred.shootCd = Math.max(0, pred.shootCd - dt);
  if (keys.attack && pred.shootCd <= 0) {
    spawnLocalPredShot();
  }
  updateLocalPredShots(dt);

  // Fixed-timestep prediction matches server engine identically on 60/90/120Hz phones!
  pred.accum = Math.min(FIXED_DT * 4, pred.accum + dt);
  while (pred.accum >= FIXED_DT) {
    pred.accum -= FIXED_DT;
    const justJump = keys.jump && !pred.prevJump;
    pred.prevJump = keys.jump;

    if (justJump) pred.jumpBuf = 0.11;
    else pred.jumpBuf = Math.max(0, pred.jumpBuf - FIXED_DT);

    const moveX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const speed = pred.red || pred.green ? PHYSICS.PLAYER_FAST_SPEED : PHYSICS.PLAYER_SPEED;
    if (moveX !== 0) {
      pred.dir = moveX;
      pred.vx = moveX * speed;
      pred.walkPhase += FIXED_DT * (pred.red ? 15 : 11);
      pred.lastMoveAt = now;
    } else {
      pred.vx = 0;
      pred.walkPhase = 0;
    }

    const prevX = pred.x;
    const prevY = pred.y;

    if (pred.green) {
      const moveY = (keys.down ? 1 : 0) - ((keys.up || keys.jump) ? 1 : 0);
      pred.vy = moveY !== 0 ? moveY * 112 : -6;
      pred.x += pred.vx * FIXED_DT;
      resolveWallsPred(pred, prevX, w * 0.56, h, stage.walls);
      pred.y = Math.max(50, Math.min(ARENA_BOTTOM, pred.y + pred.vy * FIXED_DT));
      pred.grounded = pred.y >= ARENA_BOTTOM;
      continue;
    }

    if (pred.grounded) pred.coyote = 0.08;
    else pred.coyote = Math.max(0, pred.coyote - FIXED_DT);

    if (pred.jumpBuf > 0 && pred.coyote > 0) {
      pred.vy = pred.red ? PHYSICS.PLAYER_FAST_JUMP_VEL : PHYSICS.PLAYER_JUMP_VEL;
      pred.grounded = false;
      pred.coyote = 0;
      pred.jumpBuf = 0;
      pred.lastJumpAt = now;
    }

    pred.x += pred.vx * FIXED_DT;
    resolveWallsPred(pred, prevX, w * 0.46, h, stage.walls);

    pred.vy = Math.min(PHYSICS.MAX_FALL, pred.vy + PHYSICS.GRAVITY * FIXED_DT);
    pred.y += pred.vy * FIXED_DT;

    pred.grounded = false;
    if (pred.y >= ARENA_BOTTOM) {
      pred.y = ARENA_BOTTOM;
      pred.vy = 0;
      pred.grounded = true;
    } else if (pred.vy >= 0) {
      const halfW = w * 0.42;
      for (let i = 0; i < stage.ledges.length; i++) {
        const l = stage.ledges[i];
        if (pred.x + halfW > l.x + 1 && pred.x - halfW < l.x + l.w - 1 && prevY <= l.y + 4 && pred.y >= l.y) {
          pred.y = l.y;
          pred.vy = 0;
          pred.grounded = true;
          break;
        }
      }
    }
  }
}

function resolveWallsPred(ent, prevX, halfW, entH, walls) {
  if (ent.x - halfW < ARENA_LEFT) {
    ent.x = ARENA_LEFT + halfW;
    return;
  }
  if (ent.x + halfW > ARENA_RIGHT) {
    ent.x = ARENA_RIGHT - halfW;
    return;
  }
  for (let i = 0; i < walls.length; i++) {
    const wl = walls[i];
    if (ent.y > wl.y + 2 && ent.y - entH < wl.y + wl.h - 2) {
      if (ent.x + halfW > wl.x && ent.x - halfW < wl.x + wl.w) {
        ent.x = prevX <= wl.x + wl.w * 0.5 ? wl.x - halfW : wl.x + wl.w + halfW;
      }
    }
  }
}

function lerpVal(a, b, t, maxDist = 48) {
  return Math.abs(b - a) > maxDist ? b : a + (b - a) * t;
}

function buildInterpolatedSnap(now) {
  const curr = currOnlineSnap;
  if (!curr) return null;
  const prev = prevOnlineSnap;
  if (!prev || prev.stageNum !== curr.stageNum || pausedForReconnect) {
    return applyPredOverlay(curr);
  }
  const t = Math.max(0, Math.min(1, (now - snapRecvAt) / snapInterval));

  // Build quick ID lookups only when needed
  const prevP = prev.players;
  const players = curr.players.map((p, idx) => {
    const pp = prevP[idx];
    if (!pp || pp.id !== p.id || !p.alive || !pp.alive) return p;
    return {
      ...p,
      x: lerpVal(pp.x, p.x, t, 48),
      y: lerpVal(pp.y, p.y, t, 48),
    };
  });

  const interpById = (prevArr, currArr, extraAngle = false) => {
    if (!prevArr || !prevArr.length || !currArr.length) return currArr;
    const map = new Map();
    for (let i = 0; i < prevArr.length; i++) map.set(prevArr[i].id, prevArr[i]);
    return currArr.map((it) => {
      const pi = map.get(it.id);
      if (!pi) return it;
      const out = {
        ...it,
        x: lerpVal(pi.x, it.x, t, 48),
        y: lerpVal(pi.y, it.y, t, 48),
      };
      if (extraAngle) out.rollAngle = lerpVal(pi.rollAngle, it.rollAngle, t, 6);
      return out;
    });
  };

  const out = {
    ...curr,
    players,
    enemies: interpById(prev.enemies, curr.enemies),
    snowballs: interpById(prev.snowballs, curr.snowballs, true),
    shots: interpById(prev.shots, curr.shots),
    hazards: interpById(prev.hazards, curr.hazards),
  };

  if (curr.bosses && curr.bosses.length && prev.bosses && prev.bosses.length === curr.bosses.length) {
    out.bosses = curr.bosses.map((b, i) => ({
      ...b,
      x: lerpVal(prev.bosses[i].x, b.x, t, 48),
      y: lerpVal(prev.bosses[i].y, b.y, t, 48),
    }));
  }

  return applyPredOverlay(out);
}

function applyPredOverlay(snap) {
  if (!pred.active || !snap || snap.phase !== 'playing') return snap;
  const slot = net.slot;
  const p = snap.players[slot];
  if (!p || !p.alive || p.trapped) return snap;
  const players = snap.players.slice();
  players[slot] = {
    ...p,
    x: pred.x,
    y: pred.y,
    dir: pred.dir,
    grounded: pred.grounded,
    walkPhase: pred.walkPhase,
    throwAnim: Math.max(p.throwAnim, pred.throwAnim),
  };
  return {
    ...snap,
    players,
    shots: localPredShots.length ? snap.shots.concat(localPredShots) : snap.shots,
  };
}

function updatePingUI(ms) {
  $('pingBadge').textContent = `${ms}ms`;
  const dot = $('pingDot');
  dot.classList.remove('good', 'ok', 'bad');
  if (ms <= 85) dot.classList.add('good');
  else if (ms <= 165) dot.classList.add('ok');
  else dot.classList.add('bad');
}

// === ONLINE MULTIPLAYER CLIENT ===
const net = new SnowNetClient({
  onStatus: (status) => {
    if (status === 'connected') {
      showError('');
      $('reconnectBanner').hidden = true;
    } else if (status === 'disconnected' && mode === 'online') {
      $('reconnectBanner').textContent = 'Connection lost — reconnecting...';
      $('reconnectBanner').hidden = false;
    }
  },
  onPing: (ms) => updatePingUI(ms),
  onJoined: (msg) => {
    showError('');
    $('lobbySetup').hidden = true;
    $('lobbySearching').hidden = true;
    $('lobbyRoom').hidden = false;
    $('displayRoomCode').textContent = msg.room.code;
    $('roomBadgeCode').textContent = `${msg.room.code}`;
    updateRoomUI(msg.room);
    if (msg.state) {
      resetOnlineSmoothing(msg.state);
      setMode('online');
      showOverlay(null);
      audio.unlock();
      audio.startBGM(msg.state.boss ? 'boss' : 'normal');
    }
  },
  onRoom: (room) => updateRoomUI(room),
  onSearching: () => {
    showError('');
    $('lobbySetup').hidden = true;
    $('lobbyRoom').hidden = true;
    $('lobbySearching').hidden = false;
  },
  onSearchCancelled: () => {
    $('lobbySearching').hidden = true;
    $('lobbySetup').hidden = false;
  },
  onStarted: (msg) => {
    pausedForReconnect = false;
    resetOnlineSmoothing(msg.state, msg.recvAt || performance.now());
    paused = false;
    setMode('online');
    showOverlay(null);
    $('reconnectBanner').hidden = true;
    audio.unlock();
    audio.startBGM(msg.state.boss ? 'boss' : 'normal');
    if (msg.events) handleEvents(msg.events);
  },
  onState: (msg) => {
    const now = msg.recvAt || performance.now();
    if (currOnlineSnap) {
      const gap = now - snapRecvAt;
      if (gap >= 16 && gap <= 95) {
        snapInterval = snapInterval * 0.7 + gap * 0.3;
      }
      prevOnlineSnap = currOnlineSnap;
    } else {
      prevOnlineSnap = msg.state;
    }
    currOnlineSnap = msg.state;
    snapRecvAt = now;
    pausedForReconnect = Boolean(msg.pausedForReconnect);
    syncLocalPredFromSnap(msg.state, false, msg.ack || 0);

    $('reconnectBanner').textContent = 'Partner disconnected — waiting up to 45s to reconnect...';
    $('reconnectBanner').hidden = !pausedForReconnect;
    if (msg.events && msg.events.length) handleEvents(msg.events);
    if (msg.state.phase === 'gameover' || msg.state.phase === 'victory') {
      if ($('overlayEnd').hidden) showEndScreen(msg.state);
    } else if (mode === 'online' && !paused && $('overlayPause').hidden) {
      audio.startBGM(msg.state.boss ? 'boss' : 'normal');
    }
  },
  onReconnectFailed: () => {
    resetOnlineSmoothing(null);
    $('reconnectBanner').hidden = true;
    if (mode === 'online') {
      audio.stopBGM();
      setMode('menu');
      showOverlay('overlayOnline');
    }
    $('lobbyRoom').hidden = true;
    $('lobbySearching').hidden = true;
    $('lobbySetup').hidden = false;
    showError('Session expired — please create or join a room again.');
  },
  onError: (message) => showError(message),
  onLeft: () => {
    resetOnlineSmoothing(null);
    $('reconnectBanner').hidden = true;
    $('lobbyRoom').hidden = true;
    $('lobbySearching').hidden = true;
    $('lobbySetup').hidden = false;
  },
});

$('serverUrlInput').value = net.serverUrl;
$('playerNameInput').value = localStorage.getItem('snow_player_name') || '';

function getPlayerName() {
  const name = ($('playerNameInput').value || '').trim().toUpperCase() || 'NICK';
  localStorage.setItem('snow_player_name', name);
  return name;
}

function updateRoomUI(room) {
  for (let i = 0; i < 2; i++) {
    const p = room.players[i];
    const card = $(`slotCard${i}`);
    const label = $(`slotName${i}`);
    if (p) {
      card.classList.add('filled');
      label.textContent = p.connected ? `${p.name} ✓` : `${p.name} (Reconnecting...)`;
    } else {
      card.classList.remove('filled');
      label.textContent = 'Waiting...';
    }
  }
}

function handleEvents(events) {
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    renderer.handleEvent(ev);
    if (mode !== 'menu') {
      // Skip delayed echo of our own predicted snow throw SFX in online mode
      if (mode === 'online' && ev.type === 'throw' && ev.player === net.slot) continue;
      audio.playEvent(ev);
    }
  }
}

function showEndScreen(snap) {
  audio.stopBGM();
  const won = snap.phase === 'victory';
  $('endTitle').textContent = won ? '🏆 VICTORY! ALL 50 STAGES CLEARED!' : 'GAME OVER';
  const lines = snap.players.map((p) => `${p.name}: ${p.score.toLocaleString()} pts`);
  $('endSummary').innerHTML = `Reached Stage ${snap.stageNum}/50<br>${lines.join(' &nbsp;|&nbsp; ')}`;
  showOverlay('overlayEnd');
}

// Instant event-driven input dispatch (NO waiting for requestAnimationFrame!)
function pushOnlineInput() {
  if (mode === 'online') {
    net.sendInput(keys);
  }
}

// === UI BUTTON WIRING ===
$('btnPlaySolo').addEventListener('click', () => {
  audio.unlock();
  const stage = Number($('stageSelect').value) || 1;
  localEngine.resetGame({ coOp: false, startStage: stage });
  paused = false;
  setMode('solo');
  showOverlay(null);
  audio.startBGM(localEngine.boss ? 'boss' : 'normal');
});

$('btnOpenOnline').addEventListener('click', () => {
  audio.unlock();
  showOverlay('overlayOnline');
  showError('');
  net.connect().catch((err) => {
    showError(err.message || 'Server offline. Check Server Connection Settings.');
  });
});

$('btnCloseOnline').addEventListener('click', () => showOverlay('overlayTitle'));

$('btnSaveServer').addEventListener('click', () => {
  net.setServerUrl($('serverUrlInput').value);
  net.disconnect();
  net.connect()
    .then(() => showError('Connected!'))
    .catch((err) => showError(err.message));
});

$('btnQuickMatch').addEventListener('click', async () => {
  showError('');
  try {
    await net.connect();
    net.quickMatch(getPlayerName());
  } catch (err) {
    showError(err.message);
  }
});

$('btnCreateRoom').addEventListener('click', async () => {
  showError('');
  try {
    await net.connect();
    net.createRoom(getPlayerName(), true);
  } catch (err) {
    showError(err.message);
  }
});

$('btnJoinRoom').addEventListener('click', async () => {
  const code = ($('roomCodeInput').value || '').trim().toUpperCase();
  if (!code) return showError('Enter a room code first.');
  showError('');
  try {
    await net.connect();
    net.joinRoom(code, getPlayerName());
  } catch (err) {
    showError(err.message);
  }
});

$('btnCancelSearch').addEventListener('click', () => net.cancelQuickMatch());

$('btnCopyCode').addEventListener('click', () => {
  const code = $('displayRoomCode').textContent;
  navigator.clipboard?.writeText(code).catch(() => {});
  $('btnCopyCode').textContent = 'COPIED!';
  setTimeout(() => ($('btnCopyCode').textContent = 'COPY'), 1200);
});

$('btnStartOnline').addEventListener('click', () => {
  const st = Number($('onlineStageSelect').value) || 1;
  net.startGame(st);
});

$('btnLeaveRoom').addEventListener('click', () => net.leaveRoom());

$('btnPause').addEventListener('click', () => {
  if (mode === 'solo') {
    paused = !paused;
    showOverlay(paused ? 'overlayPause' : null);
  } else if (mode === 'online') {
    showOverlay($('overlayPause').hidden ? 'overlayPause' : null);
  }
});

$('btnResume').addEventListener('click', () => {
  paused = false;
  showOverlay(null);
});

$('btnRestart').addEventListener('click', () => {
  paused = false;
  showOverlay(null);
  if (mode === 'solo') {
    localEngine.resetGame({ coOp: false, startStage: 1 });
    audio.startBGM('normal');
  } else if (mode === 'online') {
    net.restart();
  }
});

$('btnPlayAgain').addEventListener('click', () => $('btnRestart').click());

function goMainMenu() {
  paused = false;
  audio.stopBGM();
  if (mode === 'online') net.leaveRoom();
  setMode('menu');
  showOverlay('overlayTitle');
}
$('btnQuitMenu').addEventListener('click', goMainMenu);
$('btnEndMenu').addEventListener('click', goMainMenu);

$('btnMute').addEventListener('click', () => {
  const next = !audio.muted;
  audio.setMuted(next);
  $('btnMute').textContent = next ? '🔇' : '🔊';
  if (!next && (mode === 'solo' || mode === 'online')) {
    audio.unlock();
    audio.startBGM('normal');
  }
});

$('btnTouchToggle').addEventListener('click', () => {
  appEl.classList.toggle('show-touch');
  invalidateTouchRects();
});

$('btnScreenSize').addEventListener('click', () => {
  screenMode = screenMode === 'wide' ? 'classic' : 'wide';
  localStorage.setItem('snow_screen_mode', screenMode);
  applyScreenMode();
});

$('btnRotate').addEventListener('click', async () => {
  try {
    const isLandscape = window.innerWidth >= window.innerHeight;
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock(isLandscape ? 'portrait' : 'landscape');
    }
  } catch {
    // Some WebViews disallow programmatic orientation lock; user can auto-rotate device freely.
  } finally {
    invalidateTouchRects();
  }
});

$('btnFullscreen').addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
  setTimeout(invalidateTouchRects, 150);
});

// === KEYBOARD INPUT (instant dispatch!) ===
function mapKey(code) {
  switch (code) {
    case 'ArrowLeft':
    case 'KeyA':
      return 'left';
    case 'ArrowRight':
    case 'KeyD':
      return 'right';
    case 'ArrowDown':
    case 'KeyS':
      return 'down';
    case 'ArrowUp':
    case 'KeyW':
    case 'Space':
    case 'KeyK':
      return 'jump';
    case 'KeyJ':
    case 'KeyX':
    case 'KeyZ':
    case 'KeyF':
    case 'ShiftLeft':
    case 'ShiftRight':
    case 'Enter':
      return 'attack';
    default:
      return null;
  }
}

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (mode !== 'menu') $('btnPause').click();
    return;
  }
  if (e.code === 'KeyM') {
    $('btnMute').click();
    return;
  }
  const k = mapKey(e.code);
  if (k) {
    e.preventDefault();
    audio.unlock();
    if (!keys[k]) {
      keys[k] = true;
      pushOnlineInput();
    }
  }
});

window.addEventListener('keyup', (e) => {
  const k = mapKey(e.code);
  if (k && keys[k]) {
    keys[k] = false;
    pushOnlineInput();
  }
});

// === ZERO-LATENCY GEOMETRY-CACHED MULTI-TOUCH CONTROLS ===
// Eliminates expensive document.elementFromPoint() layout thrashing on every touchmove!
function getTouchRects() {
  if (cachedBtnRects) return cachedBtnRects;
  cachedBtnRects = touchBtns.map((btn) => {
    const r = btn.getBoundingClientRect();
    return {
      btn,
      key: btn.dataset.key,
      left: r.left - TOUCH_SLOP,
      right: r.right + TOUCH_SLOP,
      top: r.top - TOUCH_SLOP,
      bottom: r.bottom + TOUCH_SLOP,
      cx: (r.left + r.right) * 0.5,
      cy: (r.top + r.bottom) * 0.5,
      active: false,
    };
  });
  return cachedBtnRects;
}

window.addEventListener('resize', invalidateTouchRects, { passive: true });
window.addEventListener('orientationchange', () => setTimeout(invalidateTouchRects, 80), { passive: true });
document.addEventListener('fullscreenchange', () => setTimeout(invalidateTouchRects, 100));

function clearInputs() {
  keys.left = false;
  keys.right = false;
  keys.up = false;
  keys.down = false;
  keys.jump = false;
  keys.attack = false;
  touchBtns.forEach((b) => b.classList.remove('pressed'));
  if (cachedBtnRects) cachedBtnRects.forEach((item) => (item.active = false));
  if (mode === 'online') net.sendInput(keys, true);
}

window.addEventListener('blur', clearInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearInputs();
});

const nextTouchState = { left: false, right: false, jump: false, attack: false };

function updateTouches(e) {
  if (e.cancelable) e.preventDefault();
  audio.unlock();
  const rects = getTouchRects();
  nextTouchState.left = false;
  nextTouchState.right = false;
  nextTouchState.jump = false;
  nextTouchState.attack = false;

  const touches = e.touches;
  for (let i = 0; i < touches.length; i++) {
    const tx = touches[i].clientX;
    const ty = touches[i].clientY;
    // Resolve left/right exclusively by nearest center so sliding across the gap never cancels out!
    let bestDir = null;
    let bestDirDist = Infinity;
    for (let j = 0; j < rects.length; j++) {
      const r = rects[j];
      if (tx >= r.left && tx <= r.right && ty >= r.top && ty <= r.bottom) {
        if (r.key === 'left' || r.key === 'right') {
          const d = Math.abs(tx - r.cx);
          if (d < bestDirDist) {
            bestDirDist = d;
            bestDir = r.key;
          }
        } else {
          nextTouchState[r.key] = true;
        }
      }
    }
    if (bestDir) nextTouchState[bestDir] = true;
  }

  let changed = false;
  if (keys.left !== nextTouchState.left) { keys.left = nextTouchState.left; changed = true; }
  if (keys.right !== nextTouchState.right) { keys.right = nextTouchState.right; changed = true; }
  if (keys.jump !== nextTouchState.jump) { keys.jump = nextTouchState.jump; changed = true; }
  if (keys.attack !== nextTouchState.attack) { keys.attack = nextTouchState.attack; changed = true; }

  // Toggle visual pressed state ONLY when it changed
  for (let j = 0; j < rects.length; j++) {
    const r = rects[j];
    const shouldActive = nextTouchState[r.key];
    if (r.active !== shouldActive) {
      r.active = shouldActive;
      r.btn.classList.toggle('pressed', shouldActive);
    }
  }

  // Send packet IMMEDIATELY on touch event — zero rAF delay!
  if (changed) pushOnlineInput();
}

const touchZone = $('touchControls');
['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach((evName) => {
  touchZone.addEventListener(evName, updateTouches, { passive: false });
});

// Mouse fallback for desktop testing of touch buttons
if (!isTouchDevice) {
  touchBtns.forEach((btn) => {
    const k = btn.dataset.key;
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      audio.unlock();
      if (!keys[k]) {
        keys[k] = true;
        pushOnlineInput();
      }
      btn.classList.add('pressed');
    });
    const release = () => {
      if (keys[k]) {
        keys[k] = false;
        pushOnlineInput();
      }
      btn.classList.remove('pressed');
    };
    btn.addEventListener('mouseup', release);
    btn.addEventListener('mouseleave', release);
  });
}

// === MAIN RENDER & SIMULATION LOOP ===
let lastTime = performance.now();
let accumulator = 0;
let demoAiTick = 0;

function frame(now) {
  try {
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(0.05, rawDt) : FIXED_DT;

    if (mode === 'menu') {
      demoAiTick += dt;
      demoEngine.setInput(0, {
        left: Math.sin(demoAiTick * 1.1) < -0.2,
        right: Math.sin(demoAiTick * 1.1) > 0.2,
        jump: Math.sin(demoAiTick * 3.1) > 0.85,
        attack: Math.sin(demoAiTick * 4.5) > 0.4,
      });
      demoEngine.setInput(1, {
        left: Math.cos(demoAiTick * 1.3) < -0.2,
        right: Math.cos(demoAiTick * 1.3) > 0.2,
        jump: Math.cos(demoAiTick * 2.7) > 0.85,
        attack: Math.cos(demoAiTick * 4.1) > 0.4,
      });
      accumulator = Math.min(FIXED_DT * 4, accumulator + dt);
      while (accumulator >= FIXED_DT) {
        demoEngine.step(FIXED_DT);
        handleEvents(demoEngine.consumeEvents());
        if (demoEngine.phase === 'gameover') demoEngine.resetGame({ coOp: true, startStage: 1 });
        accumulator -= FIXED_DT;
      }
      renderer.render(demoEngine.getSnapshot(), dt);
    } else if (mode === 'solo') {
      if (!paused) {
        localEngine.setInput(0, keys);
        if (localEngine.phase === 'gameover' || localEngine.phase === 'victory') {
          if ($('overlayEnd').hidden) showEndScreen(localEngine.getSnapshot());
        } else {
          accumulator = Math.min(FIXED_DT * 4, accumulator + dt);
          while (accumulator >= FIXED_DT) {
            localEngine.step(FIXED_DT);
            handleEvents(localEngine.consumeEvents());
            accumulator -= FIXED_DT;
          }
          if (localEngine.phase === 'gameover' || localEngine.phase === 'victory') {
            if ($('overlayEnd').hidden) showEndScreen(localEngine.getSnapshot());
          } else {
            audio.startBGM(localEngine.boss ? 'boss' : 'normal');
          }
        }
      }
      renderer.render(localEngine.getSnapshot(), dt);
    } else if (mode === 'online') {
      // Predict local player movement immediately for 0ms touch feel!
      stepLocalPrediction(dt);
      const snap = buildInterpolatedSnap(now);
      if (snap) {
        renderer.render(snap, dt);
      }
    }
  } catch (err) {
    console.error('[SnowBros loop error]', err);
    accumulator = 0;
  } finally {
    requestAnimationFrame(frame);
  }
}

requestAnimationFrame(frame);
