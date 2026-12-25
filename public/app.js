// Main client controller wiring SnowBrosEngine, Renderer, Audio, Input & Online Co-op
import { FIXED_DT, TOTAL_STAGES } from '../shared/constants.js';
import { STAGES } from '../shared/stages.js';
import { SnowBrosEngine } from '../shared/engine.js';
import { ArcadeRenderer } from './renderer.js';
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

// App state
let mode = 'menu'; // 'menu' | 'solo' | 'online'
let paused = false;
let localEngine = new SnowBrosEngine({ coOp: false, startStage: 1 });
let demoEngine = new SnowBrosEngine({ coOp: true, startStage: 1 });
let latestOnlineSnap = null;
let lastSentInput = '';

// Touch auto-detect
const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
if (isTouchDevice) appEl.classList.add('show-touch');

// Shared input state (includes up/down for Green Potion free-flying snowman!)
const keys = { left: false, right: false, up: false, down: false, jump: false, attack: false };

function setMode(next) {
  mode = next;
  clearInputs();
  appEl.classList.toggle('mode-play', next === 'solo' || next === 'online');
  appEl.classList.toggle('mode-menu', next === 'menu');
  $('btnPause').hidden = next === 'menu';
  $('netStatusBadge').hidden = next !== 'online';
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
  onPing: (ms) => {
    $('pingBadge').textContent = `${ms}ms`;
  },
  onJoined: (msg) => {
    showError('');
    $('lobbySetup').hidden = true;
    $('lobbySearching').hidden = true;
    $('lobbyRoom').hidden = false;
    $('displayRoomCode').textContent = msg.room.code;
    $('roomBadgeCode').textContent = `ROOM ${msg.room.code}`;
    updateRoomUI(msg.room);
    if (msg.state) {
      latestOnlineSnap = msg.state;
      setMode('online');
      showOverlay(null);
      audio.unlock();
      audio.startBGM(msg.state.boss ? 'boss' : 'normal');
    }
  },
  onRoom: (room) => {
    updateRoomUI(room);
  },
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
    latestOnlineSnap = msg.state;
    paused = false;
    setMode('online');
    showOverlay(null);
    $('reconnectBanner').hidden = true;
    audio.unlock();
    audio.startBGM(msg.state.boss ? 'boss' : 'normal');
    if (msg.events) handleEvents(msg.events);
  },
  onState: (msg) => {
    latestOnlineSnap = msg.state;
    $('reconnectBanner').textContent = 'Partner disconnected — waiting up to 45s to reconnect...';
    $('reconnectBanner').hidden = !msg.pausedForReconnect;
    if (msg.events && msg.events.length) handleEvents(msg.events);
    if (msg.state.phase === 'gameover' || msg.state.phase === 'victory') {
      if ($('overlayEnd').hidden) showEndScreen(msg.state);
    } else if (mode === 'online' && !paused && $('overlayPause').hidden) {
      audio.startBGM(msg.state.boss ? 'boss' : 'normal');
    }
  },
  onReconnectFailed: () => {
    latestOnlineSnap = null;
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
  onError: (message) => {
    showError(message);
  },
  onLeft: () => {
    latestOnlineSnap = null;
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
  for (const ev of events) {
    renderer.handleEvent(ev);
    if (mode !== 'menu') audio.playEvent(ev);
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

$('btnCloseOnline').addEventListener('click', () => {
  showOverlay('overlayTitle');
});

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
  if (mode === 'online') {
    net.leaveRoom();
  }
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
});

$('btnFullscreen').addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

// === KEYBOARD INPUT ===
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
    keys[k] = true;
  }
});

window.addEventListener('keyup', (e) => {
  const k = mapKey(e.code);
  if (k) keys[k] = false;
});

// === MULTI-TOUCH CONTROLS (supports sliding thumb smoothly Left<->Right!) ===
const touchBtns = Array.from(document.querySelectorAll('.touch-btn'));

function clearInputs() {
  keys.left = false;
  keys.right = false;
  keys.up = false;
  keys.down = false;
  keys.jump = false;
  keys.attack = false;
  touchBtns.forEach((b) => b.classList.remove('pressed'));
  if (mode === 'online' && lastSentInput !== '000000') {
    lastSentInput = '000000';
    net.sendInput(keys);
  }
}

window.addEventListener('blur', clearInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearInputs();
});

function updateTouches(e) {
  if (e.cancelable) e.preventDefault();
  audio.unlock();
  const next = { left: false, right: false, jump: false, attack: false };
  for (let i = 0; i < e.touches.length; i++) {
    const t = e.touches[i];
    const el = document.elementFromPoint(t.clientX, t.clientY);
    const btn = el?.closest?.('.touch-btn');
    if (btn && btn.dataset.key) {
      next[btn.dataset.key] = true;
    }
  }
  keys.left = next.left;
  keys.right = next.right;
  keys.jump = next.jump;
  keys.attack = next.attack;
  touchBtns.forEach((b) => b.classList.toggle('pressed', Boolean(next[b.dataset.key])));
}

const touchZone = $('touchControls');
['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach((evName) => {
  touchZone.addEventListener(evName, updateTouches, { passive: false });
});

// Mouse fallback for desktop testing of touch buttons (skipped on real touch devices to prevent double triggers)
if (!isTouchDevice) {
  touchBtns.forEach((btn) => {
    const k = btn.dataset.key;
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      audio.unlock();
      keys[k] = true;
      btn.classList.add('pressed');
    });
    const release = () => {
      keys[k] = false;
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
      // Lively animated background arcade attract demo!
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
      const serialized = `${keys.left ? 1 : 0}${keys.right ? 1 : 0}${keys.up ? 1 : 0}${keys.down ? 1 : 0}${keys.jump ? 1 : 0}${keys.attack ? 1 : 0}`;
      if (serialized !== lastSentInput) {
        lastSentInput = serialized;
        net.sendInput(keys);
      }
      if (latestOnlineSnap) {
        renderer.render(latestOnlineSnap, dt);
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
