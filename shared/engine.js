// Authoritative, deterministic 1990 Snow Bros arcade simulation
// Runs identically in the browser (Solo Arcade) and on the Node.js server (Online Co-op).

import {
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  ARENA_BOTTOM,
  PHYSICS,
  ENEMY_SPECS,
  COMBO_SCORES,
  ITEMS,
  TOTAL_STAGES,
} from './constants.js';
import { getStage } from './stages.js';

const SUSHI_POOL = [
  'onigiri',
  'sushi_tamago',
  'sushi_maki',
  'sushi_salmon',
  'sushi_shrimp',
  'sushi_temaki',
  'sushi_ikura',
  'money_bag',
];
const POTION_POOL = ['potion_red', 'potion_blue', 'potion_yellow', 'potion_green'];
const LETTERS = ['S', 'N', 'O', 'W'];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export class SnowBrosEngine {
  constructor({ coOp = false, startStage = 1, noHitstop = false } = {}) {
    this.coOp = coOp;
    this.noHitstop = noHitstop;
    this.nextId = 1;
    this.events = [];
    this.rngState = (Date.now() & 0x7fffffff) || 1337;
    this.credits = 5;
    this.resetGame({ coOp, startStage });
  }

  rand() {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  consumeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  resetGame({ coOp = this.coOp, startStage = 1 } = {}) {
    this.coOp = coOp;
    this.phase = 'playing'; // 'playing' | 'stage_intro' | 'stage_clear' | 'gameover' | 'victory'
    this.stageNum = startStage;
    this.time = 0;
    this.stageTime = 0;
    this.phaseTimer = 0;
    this.hitstop = 0;
    this.shake = 0;
    this.highScore = Math.max(this.highScore || 0, 20000);
    this.events = [];
    this.kickRings = [];
    this.cleanSweepTriggered = false;

    this.players = [this.createPlayer(0, 'NICK')];
    if (coOp) {
      this.players.push(this.createPlayer(1, 'TOM'));
    }

    this.loadStage(startStage, true);
  }

  ensurePlayer(slot) {
    if (slot === 1 && !this.players[1]) {
      this.coOp = true;
      const p = this.createPlayer(1, 'TOM');
      const sp = this.stage.spawns[1];
      p.x = sp.x;
      p.y = sp.y;
      p.dir = sp.dir;
      this.players.push(p);
    }
    return this.players[slot];
  }

  createPlayer(slot, name) {
    return {
      id: slot,
      name,
      x: slot === 0 ? ARENA_LEFT + 34 : ARENA_RIGHT - 34,
      y: ARENA_BOTTOM,
      vx: 0,
      vy: 0,
      w: PHYSICS.PLAYER_WIDTH,
      h: PHYSICS.PLAYER_HEIGHT,
      dir: slot === 0 ? 1 : -1,
      grounded: true,
      coyote: 0,
      jumpBuf: 0,
      attackBuf: 0,
      shootCd: 0,
      throwAnim: 0,
      pushAnim: 0,
      walkPhase: 0,
      lives: PHYSICS.PLAYER_START_LIVES,
      score: 0,
      alive: true,
      respawnTimer: 0,
      invuln: PHYSICS.PLAYER_INVULN_TIME,
      // Authentic 1990 arcade persistent potions (cleared only on death!)
      hasRed: false,    // SPEED UP
      hasBlue: false,   // POWER UP (bigger snow stream, freezes faster)
      hasYellow: false, // RANGE UP (longer snow shot distance)
      greenTimer: 0,    // GIANT INVINCIBLE FLYING SNOWMAN (timed)
      trappedTimer: 0,  // Stage 50 Rock Bubbles rising trap!
      trappedShake: 0,
      letters: { S: false, N: false, O: false, W: false },
      input: { left: false, right: false, up: false, down: false, jump: false, attack: false },
      prevJump: false,
      prevAttack: false,
      latchedJump: false,
      latchedAttack: false,
      disconnected: false,
      comboStreak: 0,
    };
  }

  loadStage(num, fullIntro = true) {
    this.stageNum = clamp(num, 1, TOTAL_STAGES);
    this.stage = getStage(this.stageNum);
    this.stageTime = 0;
    this.enemies = [];
    this.snowballs = [];
    this.shots = [];
    this.hazards = [];
    this.items = [];
    this.popups = [];
    this.kickRings = [];
    this.evilPumpkin = null;
    this.bosses = [];
    this.comboBestThisStage = 0;
    this.cleanSweepTriggered = false;

    this.players.forEach((p, idx) => {
      const sp = this.stage.spawns[idx] || this.stage.spawns[0];
      p.x = sp.x;
      p.y = sp.y;
      p.vx = 0;
      p.vy = 0;
      p.dir = sp.dir;
      p.grounded = true;
      p.trappedTimer = 0;
      p.invuln = Math.max(p.invuln, 1.5);
      if (!p.alive && p.lives > 0) {
        p.alive = true;
        p.respawnTimer = 0;
      }
    });

    for (const e of this.stage.enemies) {
      this.spawnEnemy(e.type, e.x, e.y, e.dir, false);
    }

    // Authentic Boss encounters (including DUAL bosses on Stages 30, 40, 50!)
    if (this.stage.boss) {
      const b = this.stage.boss;
      const count = b.count || 1;

      if (b.id === 'mogera') {
        // Perched on elevated right-side solid platform (matches reference screenshots!)
        this.bosses.push(this._makeBossEntity(b, 0, ARENA_LEFT + 258, 146, -1));
        // Classic Stage 10 bonus sushi & blue potion laid on left ledges!
        this._placePropItem('sushi_ikura', 44, 92);
        this._placePropItem('sushi_salmon', 26, 160);
        this._placePropItem('potion_blue', 96, 92);
        this._placePropItem('sushi_tamago', 96, ARENA_BOTTOM);
      } else if (b.id === 'gamakichi') {
        this.bosses.push(this._makeBossEntity(b, 0, (ARENA_LEFT + ARENA_RIGHT) / 2, 92, -1));
      } else if (b.id === 'tochan_kachan') {
        this.bosses.push(this._makeBossEntity(b, 0, ARENA_LEFT + 72, 82, 1));
        this.bosses.push(this._makeBossEntity(b, 1, ARENA_RIGHT - 72, 108, -1));
      } else if (b.id === 'bignose') {
        this.bosses.push(this._makeBossEntity(b, 0, ARENA_LEFT + 54, 126, 1));
        this.bosses.push(this._makeBossEntity(b, 1, ARENA_RIGHT - 54, 126, -1));
      } else if (b.id === 'rock_bubbles') {
        // Stationary twin stone guardian statues on left & right ledges!
        this.bosses.push(this._makeBossEntity(b, 0, ARENA_LEFT + 34, 130, 1));
        this.bosses.push(this._makeBossEntity(b, 1, ARENA_RIGHT - 34, 130, -1));
      } else {
        for (let k = 0; k < count; k++) {
          this.bosses.push(this._makeBossEntity(b, k, 120 + k * 80, 92, k === 0 ? 1 : -1));
        }
      }
    }

    if (fullIntro) {
      this.phase = 'stage_intro';
      this.phaseTimer = PHYSICS.STAGE_INTRO_TIME;
    } else {
      this.phase = 'playing';
      this.phaseTimer = 0;
    }

    this.emit('stageStart', { stage: this.stageNum, boss: this.bosses.length > 0 });
  }

  get boss() {
    return this.bosses[0] || null;
  }

  set boss(val) {
    if (val === null) this.bosses = [];
    else this.bosses = [val];
  }

  _placePropItem(type, x, y) {
    this.items.push({
      id: this.nextId++,
      type,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 25,
      grounded: true,
      anim: this.rand() * 4,
    });
  }

  _makeBossEntity(spec, twinIdx, x, y, dir) {
    return {
      id: this.nextId++,
      bossId: spec.id,
      twinIdx,
      name: spec.name,
      x,
      y,
      homeX: x,
      homeY: y,
      vx: spec.id === 'rock_bubbles' ? 0 : dir * 42,
      vy: 0,
      w: spec.width,
      h: spec.height,
      dir,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      score: spec.score,
      minionType: spec.minionType,
      attackType: spec.attackType,
      stateTimer: 1.8 + twinIdx * 0.9,
      attackCd: spec.id === 'mogera' ? 3.2 : 2.3 + twinIdx * 1.1,
      minionCd: 5.2 + twinIdx * 2.2,
      hurtFlash: 0,
      snowHits: 0,
      grounded: true,
      anim: twinIdx * 2.5,
    };
  }

  spawnEnemy(type, x, y, dir = 1, enraged = false) {
    const spec = ENEMY_SPECS[type] || ENEMY_SPECS.goblin;
    this.enemies.push({
      id: this.nextId++,
      type,
      x,
      y,
      vx: dir * spec.speed * (enraged ? 1.38 : 1),
      vy: 0,
      w: spec.width,
      h: spec.height,
      dir,
      grounded: false,
      coat: 0,
      hpCoat: spec.hpCoat,
      thawTimer: 0,
      stunTimer: 0,
      actionCd: 1.4 + this.rand() * 2.0,
      anim: this.rand() * 10,
      score: spec.score,
      lastAttacker: -1,
      spawnPop: 0.35,
      enraged,
    });
  }

  setInput(slot, input) {
    const p = this.players[slot];
    if (!p) return;
    const jump = Boolean(input.jump);
    const attack = Boolean(input.attack);
    // Latch brief rising-edge taps so rapid touch/release packets arriving between
    // two server ticks are NEVER dropped/swallowed over high-latency connections!
    if (jump && !p.input.jump) p.latchedJump = true;
    if (attack && !p.input.attack) p.latchedAttack = true;
    p.input = {
      left: Boolean(input.left),
      right: Boolean(input.right),
      up: Boolean(input.up),
      down: Boolean(input.down),
      jump,
      attack,
    };
  }

  step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    dt = Math.min(0.05, dt);
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 18);

    // Update concentric orange kick shockwave rings
    for (let i = this.kickRings.length - 1; i >= 0; i--) {
      const kr = this.kickRings[i];
      kr.age += dt;
      if (kr.age >= kr.life) this.kickRings.splice(i, 1);
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.min(0.15, Math.max(0, this.hitstop - dt));
      return;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y += pop.vy * dt;
      pop.life -= dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }

    if (this.phase === 'stage_intro') {
      if (!Number.isFinite(this.phaseTimer)) this.phaseTimer = 0;
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.phase = 'playing';
      return;
    }

    if (this.phase === 'stage_clear') {
      if (!Number.isFinite(this.phaseTimer)) this.phaseTimer = 0;
      this.phaseTimer -= dt;
      this.players.forEach((p) => {
        if (p.alive) p.walkPhase += dt * 10;
      });
      if (this.phaseTimer <= 0) {
        if (this.stageNum >= TOTAL_STAGES) {
          this.phase = 'victory';
          this.emit('victory');
        } else {
          this.loadStage(this.stageNum + 1, true);
        }
      }
      return;
    }

    if (this.phase === 'gameover' || this.phase === 'victory') return;

    this.stageTime += dt;

    // Authentic Evil Pumpkin spawns on non-boss stages when taking too long!
    if (!this.stage.boss && !this.evilPumpkin && this.stageTime >= PHYSICS.EVIL_PUMPKIN_TIME) {
      this.evilPumpkin = {
        x: (ARENA_LEFT + ARENA_RIGHT) / 2,
        y: ARENA_TOP + 18,
        vx: 0,
        vy: 0,
        r: 10,
        stun: 0,
        anim: 0,
      };
      this.emit('pumpkinSpawn');
    }

    this.updatePlayers(dt);
    this.updateShots(dt);
    this.updateEnemies(dt);
    this.updateSnowballs(dt);
    this.updateBosses(dt);
    this.updateHazards(dt);
    this.updateItems(dt);
    this.updateEvilPumpkin(dt);

    for (const p of this.players) {
      if (p.score > this.highScore) this.highScore = p.score;
    }

    // Stage clear when all enemies, snowballs & bosses are gone!
    if (this.enemies.length === 0 && this.snowballs.length === 0 && this.bosses.length === 0) {
      this.phase = 'stage_clear';
      this.phaseTimer = PHYSICS.STAGE_CLEAR_DELAY;
      this.evilPumpkin = null;
      this.hazards = [];
      const speedBonus = Math.max(0, Math.round((60 - this.stageTime) * 50));
      const stageBonus = this.stageNum * 250 + speedBonus;
      this.players.forEach((p) => {
        if (p.lives > 0) this.addScore(p.id, stageBonus, p.x, p.y - 24, `CLEAR +${stageBonus}`);
      });
      this.emit('stageClear', { stage: this.stageNum, bonus: stageBonus });
      return;
    }

    const anyActive = this.players.some((p) => p.alive || p.lives > 0);
    if (!anyActive) {
      this.phase = 'gameover';
      this.emit('gameOver');
    }
  }

  addScore(playerId, amount, x, y, label = null, color = '#ffe66d') {
    const p = this.players[playerId] || this.players[0];
    if (p) p.score += amount;
    if (x != null && y != null) {
      this.popups.push({
        x: clamp(x, ARENA_LEFT + 22, ARENA_RIGHT - 22),
        y: clamp(y, ARENA_TOP + 14, ARENA_BOTTOM - 12),
        text: label || `${amount}`,
        color,
        life: label ? 1.15 : 0.78,
        vy: label ? -24 : -20,
        big: Boolean(label),
      });
    }
  }

  killPlayer(p) {
    if (!p.alive || p.invuln > 0 || p.greenTimer > 0) return;
    p.alive = false;
    p.lives -= 1;
    // Authentic arcade: persistent Red/Blue/Yellow potions are lost on death!
    p.hasRed = false;
    p.hasBlue = false;
    p.hasYellow = false;
    p.greenTimer = 0;
    p.trappedTimer = 0;
    p.respawnTimer = PHYSICS.RESPAWN_TIME;
    this.emit('hurt', { x: p.x, y: p.y - 9, player: p.id });
  }

  resolveHorizontalWalls(ent, prevX, halfW) {
    if (ent.x - halfW < ARENA_LEFT) {
      ent.x = ARENA_LEFT + halfW;
      return -1;
    }
    if (ent.x + halfW > ARENA_RIGHT) {
      ent.x = ARENA_RIGHT - halfW;
      return 1;
    }
    const entH = ent.h || (ent.r ? ent.r * 2 : 16);
    for (const w of this.stage.walls) {
      if (ent.y > w.y + 2 && ent.y - entH < w.y + w.h - 2) {
        if (ent.x + halfW > w.x && ent.x - halfW < w.x + w.w) {
          if (prevX <= w.x + w.w * 0.5) {
            ent.x = w.x - halfW;
            return 1;
          } else {
            ent.x = w.x + w.w + halfW;
            return -1;
          }
        }
      }
    }
    return 0;
  }

  resolveFloorLanding(ent, prevY, halfW, includeSnowballs = false) {
    ent.grounded = false;
    if (ent.y >= ARENA_BOTTOM) {
      ent.y = ARENA_BOTTOM;
      ent.vy = 0;
      ent.grounded = true;
      return true;
    }
    if (ent.vy >= 0) {
      for (const l of this.stage.ledges) {
        if (
          ent.x + halfW > l.x + 1 &&
          ent.x - halfW < l.x + l.w - 1 &&
          prevY <= l.y + 4 &&
          ent.y >= l.y
        ) {
          ent.y = l.y;
          ent.vy = 0;
          ent.grounded = true;
          return true;
        }
      }
      // Classic Snow Bros: players can stand & jump on top of stationary snowballs!
      if (includeSnowballs) {
        for (const sb of this.snowballs) {
          if (sb.rolling) continue;
          const topY = sb.y - sb.r * 2 + 2;
          if (
            Math.abs(ent.x - sb.x) < sb.r + halfW * 0.5 &&
            prevY <= topY + 6 &&
            ent.y >= topY
          ) {
            ent.y = topY;
            ent.vy = 0;
            ent.grounded = true;
            return true;
          }
        }
      }
    }
    return false;
  }

  updatePlayers(dt) {
    for (const p of this.players) {
      if (!p.alive) {
        if (p.lives > 0) {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            const sp = this.stage.spawns[p.id] || this.stage.spawns[0];
            p.x = sp.x;
            p.y = sp.y;
            p.vx = 0;
            p.vy = 0;
            p.dir = sp.dir;
            p.alive = true;
            p.trappedTimer = 0;
            p.invuln = PHYSICS.PLAYER_INVULN_TIME + 0.5;
            this.emit('spawn', { x: p.x, y: p.y - 9, player: p.id });
          }
        }
        continue;
      }

      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.greenTimer > 0) p.greenTimer = Math.max(0, p.greenTimer - dt);
      if (p.shootCd > 0) p.shootCd = Math.max(0, p.shootCd - dt);
      if (p.throwAnim > 0) p.throwAnim = Math.max(0, p.throwAnim - dt);
      if (p.pushAnim > 0) p.pushAnim = Math.max(0, p.pushAnim - dt);

      const inp = p.input;
      const effJump = inp.jump || p.latchedJump;
      const effAttack = inp.attack || p.latchedAttack;
      const justJump = effJump && (!p.prevJump || p.latchedJump);
      const justAttack = effAttack && (!p.prevAttack || p.latchedAttack);
      p.prevJump = inp.jump;
      p.prevAttack = inp.attack;
      p.latchedJump = false;
      p.latchedAttack = false;

      // Stage 50 Rock Bubbles trap state: float up toward ceiling spikes!
      if (p.trappedTimer > 0) {
        p.trappedTimer -= dt;
        p.y = Math.max(ARENA_TOP + p.h, p.y - 28 * dt);
        if (justJump || justAttack) {
          p.trappedShake += 1;
          p.y = Math.min(ARENA_BOTTOM, p.y + 4);
          if (p.trappedShake >= 4) {
            p.trappedTimer = 0;
            p.trappedShake = 0;
            p.vy = -120;
            this.emit('puff', { x: p.x, y: p.y - 10 });
          }
        }
        if (p.y - p.h <= ARENA_TOP + 8 && this.stage.spikedCeiling) {
          p.trappedTimer = 0;
          p.trappedShake = 0;
          p.vy = 40;
          this.killPlayer(p);
        } else if (p.trappedTimer <= 0) {
          p.trappedShake = 0;
          p.vy = 20;
        }
        continue;
      }

      if (justJump) p.jumpBuf = 0.11;
      else p.jumpBuf = Math.max(0, p.jumpBuf - dt);

      if (justAttack) p.attackBuf = 0.11;
      else p.attackBuf = Math.max(0, p.attackBuf - dt);

      const moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const speed = p.hasRed || p.greenTimer > 0 ? PHYSICS.PLAYER_FAST_SPEED : PHYSICS.PLAYER_SPEED;
      if (moveX !== 0) {
        p.dir = moveX;
        p.vx = moveX * speed;
        p.walkPhase += dt * (p.hasRed ? 15 : 11);
      } else {
        p.vx = 0;
        p.walkPhase = 0;
      }

      // === GREEN POTION: Giant Invincible Flying Snowman! ===
      if (p.greenTimer > 0) {
        const moveY = (inp.down ? 1 : 0) - ((inp.up || inp.jump) ? 1 : 0);
        p.vy = moveY !== 0 ? moveY * 112 : -6; // gentle buoyant hover
        const prevX = p.x;
        p.x += p.vx * dt;
        this.resolveHorizontalWalls(p, prevX, p.w * 0.56);
        p.y = clamp(p.y + p.vy * dt, ARENA_TOP + 22, ARENA_BOTTOM);
        p.grounded = p.y >= ARENA_BOTTOM;
        if ((effAttack || p.attackBuf > 0) && p.shootCd <= 0) {
          this.fireSnowShot(p);
          p.attackBuf = 0;
        }
        continue;
      }

      if (p.grounded) p.coyote = 0.08;
      else p.coyote = Math.max(0, p.coyote - dt);

      if (p.jumpBuf > 0 && p.coyote > 0) {
        p.vy = p.hasRed ? PHYSICS.PLAYER_FAST_JUMP_VEL : PHYSICS.PLAYER_JUMP_VEL;
        p.grounded = false;
        p.coyote = 0;
        p.jumpBuf = 0;
        this.emit('jump', { x: p.x, y: p.y, player: p.id });
      }

      if ((effAttack || p.attackBuf > 0) && p.shootCd <= 0) {
        const kicked = this.tryKickSnowball(p);
        if (kicked) {
          p.attackBuf = 0;
          p.shootCd = 0.18;
          p.pushAnim = 0.24;
        } else {
          this.fireSnowShot(p);
          p.attackBuf = 0;
        }
      }

      const prevX = p.x;
      const prevY = p.y;
      p.x += p.vx * dt;
      this.resolveHorizontalWalls(p, prevX, p.w * 0.46);

      p.vy = Math.min(PHYSICS.MAX_FALL, p.vy + PHYSICS.GRAVITY * dt);
      p.y += p.vy * dt;
      this.resolveFloorLanding(p, prevY, p.w * 0.42, true);
    }
  }

  tryKickSnowball(p) {
    for (const sb of this.snowballs) {
      if (sb.rolling) continue;
      const dx = sb.x - p.x;
      const dy = Math.abs((sb.y - sb.r) - (p.y - p.h * 0.5));
      if (dy < 17 && Math.abs(dx) < sb.r + p.w * 0.92) {
        const kickDir = Math.abs(dx) > 2 ? (dx > 0 ? 1 : -1) : p.dir;
        this.launchSnowball(sb, kickDir, p.id);
        return true;
      }
    }
    return false;
  }

  launchSnowball(sb, dir, kickerId) {
    sb.rolling = true;
    sb.dir = dir;
    sb.vx = dir * PHYSICS.SNOWBALL_ROLL_SPEED;
    sb.vy = -26;
    sb.kickerId = kickerId;
    sb.rollKills = 0;
    sb.wallBouncesBottom = 0;
    sb.wallBounces = 0;
    sb.age = 0;
    sb.pushHold = 0;
    // Zero hitstop so pushing/kicking snowballs feels buttery-smooth in both Solo & Online!
    // Iconic concentric orange shockwave impact ring (no stage shake!)
    this.kickRings.push({ x: sb.x - dir * 5, y: sb.y - sb.r, age: 0, life: 0.28 });
    this.emit('kick', { x: sb.x, y: sb.y - sb.r, dir });
  }

  fireSnowShot(p) {
    const isLong = p.hasYellow;  // Yellow Potion = Range Up!
    const isPower = p.hasBlue;   // Blue Potion = Power Up!
    const isGiant = p.greenTimer > 0;
    p.shootCd = isPower ? PHYSICS.SNOW_POWER_COOLDOWN : PHYSICS.SNOW_COOLDOWN;
    p.throwAnim = 0.18;

    const speed = isLong ? PHYSICS.SNOW_SHOT_LONG_SPEED : PHYSICS.SNOW_SHOT_SPEED;
    const life = isLong ? PHYSICS.SNOW_SHOT_LONG_LIFE : PHYSICS.SNOW_SHOT_LIFE;
    const power = isPower || isGiant ? 2 : 1;

    this.shots.push({
      id: this.nextId++,
      owner: p.id,
      x: p.x + p.dir * 8,
      y: p.y - 10,
      vx: p.dir * speed,
      vy: -22,
      r: isPower || isGiant ? 6.0 : 4.5,
      dir: p.dir,
      life,
      maxLife: life,
      power,
      isLong,
      isPower,
    });
    this.emit('throw', { x: p.x + p.dir * 8, y: p.y - 10, dir: p.dir, power, player: p.id });
  }

  updateShots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.vy += PHYSICS.SNOW_SHOT_GRAVITY * dt;
      s.y += s.vy * dt;

      let hit = false;

      if (s.x < ARENA_LEFT + 2 || s.x > ARENA_RIGHT - 2 || s.y > ARENA_BOTTOM) {
        hit = true;
      } else {
        for (const w of this.stage.walls) {
          if (s.x > w.x && s.x < w.x + w.w && s.y > w.y && s.y < w.y + w.h) {
            hit = true;
            break;
          }
        }
      }

      if (!hit && this.evilPumpkin) {
        const dx = s.x - this.evilPumpkin.x;
        const dy = s.y - this.evilPumpkin.y;
        if (dx * dx + dy * dy < (s.r + this.evilPumpkin.r) ** 2) {
          this.evilPumpkin.vx += Math.sign(s.vx) * 48;
          this.evilPumpkin.stun = 0.2;
          hit = true;
        }
      }

      // Hit bosses (small chip score & damage on sustained hits for Rock Bubbles/Big Nose)
      if (!hit && this.bosses.length > 0) {
        for (let bi = this.bosses.length - 1; bi >= 0; bi--) {
          const b = this.bosses[bi];
          if (rectsOverlap(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2, b.x - b.w / 2, b.y - b.h, b.w, b.h)) {
            b.snowHits += s.power;
            b.hurtFlash = 0.12;
            this.addScore(s.owner, 10, null, null);
            // Mogera & Gamakichi rely on minion snowballs (raw shots take 7 hits for 1HP),
            // Twin bosses allow brisker 4-hit chipping alongside minion snowballs!
            const threshold = b.bossId === 'mogera' || b.bossId === 'gamakichi' ? 7 : 4;
            if (b.snowHits >= threshold) {
              b.snowHits = 0;
              this.damageBoss(b, 1, s.owner, s.x, s.y);
            } else {
              this.emit('coat', { x: s.x, y: s.y, level: 1 });
            }
            hit = true;
            break;
          }
        }
      }

      if (!hit) {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (rectsOverlap(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2, e.x - e.w / 2, e.y - e.h, e.w, e.h)) {
            this.coatEnemy(e, j, s.power, s.owner, Math.sign(s.vx) || 1);
            hit = true;
            break;
          }
        }
      }

      if (!hit) {
        for (const sb of this.snowballs) {
          if (!sb.rolling) {
            const dx = s.x - sb.x;
            const dy = s.y - (sb.y - sb.r);
            if (dx * dx + dy * dy < (sb.r + s.r) ** 2) {
              sb.thawTimer = PHYSICS.SNOWBALL_THAW_TIME;
              sb.shake = 0.12;
              hit = true;
              break;
            }
          }
        }
      }

      if (hit || s.life <= 0) {
        if (hit) this.emit('puff', { x: s.x, y: s.y });
        this.shots.splice(i, 1);
      }
    }
  }

  coatEnemy(e, index, power, ownerId, pushDir) {
    e.coat = Math.min(e.hpCoat, e.coat + power);
    e.stunTimer = 0.55;
    e.thawTimer = PHYSICS.PARTIAL_THAW_TIME;
    e.lastAttacker = ownerId;
    e.x += pushDir * 2.2;
    this.resolveHorizontalWalls(e, e.x - pushDir * 2.2, e.w * 0.45);

    if (e.coat >= e.hpCoat) {
      this.enemies.splice(index, 1);
      const sb = {
        id: this.nextId++,
        x: e.x,
        y: e.y,
        vx: 0,
        vy: 0,
        r: PHYSICS.SNOWBALL_RADIUS,
        dir: pushDir,
        rolling: false,
        thawTimer: PHYSICS.SNOWBALL_THAW_TIME,
        enemyType: e.type,
        enemyScore: e.score,
        kickerId: ownerId,
        rollKills: 0,
        rollAngle: 0,
        wallBouncesBottom: 0,
        wallBounces: 0,
        age: 0,
        pushHold: 0,
        shake: 0.18,
      };
      this.snowballs.push(sb);
      this.addScore(ownerId, 100, e.x, e.y - 16);
      this.emit('freeze', { x: sb.x, y: sb.y - sb.r });
    } else {
      this.addScore(ownerId, 10, null, null);
      this.emit('coat', { x: e.x, y: e.y - 8, level: e.coat });
    }
  }

  updateEnemies(dt) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const spec = ENEMY_SPECS[e.type] || ENEMY_SPECS.goblin;
      e.anim += dt * (e.coat > 0 ? 3 : e.enraged ? 12 : 8);
      if (e.spawnPop > 0) e.spawnPop = Math.max(0, e.spawnPop - dt);

      if (e.coat > 0) {
        const thawRate = spec.thawMult || 1;
        e.thawTimer -= dt * thawRate;
        if (e.thawTimer <= 0) {
          e.coat = Math.max(0, e.coat - 1);
          e.thawTimer = e.coat > 0 ? PHYSICS.PARTIAL_THAW_TIME * 0.65 : 0;
        }
      }

      if (e.stunTimer > 0) e.stunTimer -= dt;

      let target = null;
      let bestDist = Infinity;
      for (const p of this.players) {
        if (!p.alive) continue;
        const d = Math.hypot(p.x - e.x, p.y - e.y);
        if (d < bestDist) {
          bestDist = d;
          target = p;
        }
      }

      const coatFactor = e.coat === 0 ? 1 : e.coat === 1 ? 0.55 : e.coat === 2 ? 0.28 : 0.08;
      const enrageMult = e.enraged ? 1.38 : 1;
      const moveSpeed = spec.speed * (1 + Math.min(0.28, (this.stageNum - 1) * 0.006)) * coatFactor * enrageMult;

      if (e.stunTimer <= 0 && e.coat < e.hpCoat - 1) {
        e.vx = e.dir * moveSpeed;

        if (e.grounded) {
          const jumpBoost = e.enraged ? 1.5 : 1;
          if (target && target.y < e.y - 20 && this.rand() < spec.jumpChance * 1.45 * jumpBoost) {
            e.vy = spec.jumpVel;
            e.grounded = false;
          } else if (this.rand() < spec.jumpChance * 0.65 * jumpBoost) {
            e.vy = spec.jumpVel * 0.92;
            e.grounded = false;
          } else if (target && target.y > e.y + 24 && e.y < ARENA_BOTTOM - 8 && this.rand() < spec.dropChance) {
            e.y += 4;
            e.vy = 20;
            e.grounded = false;
          }
        }

        if (e.coat === 0) {
          e.actionCd -= dt;
          if (e.actionCd <= 0) {
            if (e.type === 'drake') {
              if (target && Math.abs(target.y - e.y) < 36) e.dir = target.x >= e.x ? 1 : -1;
              this.hazards.push({
                id: this.nextId++,
                kind: 'fireball',
                x: e.x + e.dir * 8,
                y: e.y - 8,
                vx: e.dir * 102,
                vy: 0,
                r: 4,
                life: 1.9,
              });
              this.emit('fire', { x: e.x, y: e.y - 8 });
              e.actionCd = spec.fireInterval + this.rand() * 1.4;
            } else if (e.type === 'bomb') {
              const dir = target ? (target.x >= e.x ? 1 : -1) : e.dir;
              this.hazards.push({
                id: this.nextId++,
                kind: 'bomb',
                x: e.x,
                y: e.y - 12,
                vx: dir * 68,
                vy: -135,
                r: 4.5,
                life: 2.2,
              });
              this.emit('fire', { x: e.x, y: e.y - 12 });
              e.actionCd = spec.bombInterval + this.rand() * 1.4;
            } else {
              e.actionCd = 2.5;
            }
          }
        }
      } else {
        e.vx = 0;
      }

      const prevX = e.x;
      const prevY = e.y;
      e.x += e.vx * dt;
      const hitWall = this.resolveHorizontalWalls(e, prevX, e.w * 0.45);
      if (hitWall !== 0) {
        e.dir = -hitWall;
        if (e.grounded && this.rand() < 0.35 && e.coat === 0) {
          e.vy = spec.jumpVel * 0.85;
          e.grounded = false;
        }
      }

      const grav = spec.floaty ? PHYSICS.GRAVITY * 0.68 : PHYSICS.GRAVITY;
      e.vy = Math.min(PHYSICS.MAX_FALL, e.vy + grav * dt);
      e.y += e.vy * dt;
      this.resolveFloorLanding(e, prevY, e.w * 0.42);

      for (const p of this.players) {
        if (!p.alive) continue;
        if (rectsOverlap(
          p.x - p.w * 0.38, p.y - p.h * 0.85, p.w * 0.76, p.h * 0.8,
          e.x - e.w * 0.4, e.y - e.h * 0.85, e.w * 0.8, e.h * 0.8,
        )) {
          if (p.greenTimer > 0) {
            this.enemies.splice(i, 1);
            this.addScore(p.id, e.score * 2, e.x, e.y - 12, `${e.score * 2}`);
            this.spawnDrop(e.x, e.y - 6, 0.8);
            this.emit('crush', { x: e.x, y: e.y - 8, combo: 1 });
            break;
          } else if (e.coat === 0) {
            this.killPlayer(p);
          }
        }
      }
    }
  }

  updateSnowballs(dt) {
    for (let i = this.snowballs.length - 1; i >= 0; i--) {
      const sb = this.snowballs[i];
      sb.age += dt;
      if (sb.shake > 0) sb.shake = Math.max(0, sb.shake - dt);

      if (!sb.rolling) {
        sb.thawTimer -= dt;
        if (sb.thawTimer <= 0) {
          // Authentic breakout: enemy breaks free ENRAGED (red & faster)!
          this.snowballs.splice(i, 1);
          this.spawnEnemy(sb.enemyType, sb.x, sb.y, this.rand() < 0.5 ? -1 : 1, true);
          this.emit('enrage', { x: sb.x, y: sb.y - sb.r });
          continue;
        }

        // Save prevX/prevY BEFORE pushing so horizontal wall collisions never trap/snap the snowball!
        const prevX = sb.x;
        const prevY = sb.y;
        let pushed = false;
        for (const p of this.players) {
          if (!p.alive || p.greenTimer > 0) continue;
          const dx = sb.x - p.x;
          const dy = Math.abs((sb.y - sb.r) - (p.y - p.h * 0.5));
          if (dy < 16 && Math.abs(dx) < sb.r + p.w * 0.62) {
            const pushingToward = (p.input.right && dx >= -2) || (p.input.left && dx <= 2);
            if (pushingToward) {
              const dir = p.input.right ? 1 : -1;
              sb.x += dir * PHYSICS.SNOWBALL_PUSH_SPEED * dt;
              sb.dir = dir;
              sb.rollAngle += dir * dt * 8;
              sb.pushHold += dt;
              p.pushAnim = 0.14;
              pushed = true;
              if (sb.pushHold >= 0.09) {
                this.resolveHorizontalWalls(sb, prevX, sb.r);
                this.launchSnowball(sb, dir, p.id);
                break;
              }
            }
          }
        }
        if (!pushed) sb.pushHold = Math.max(0, sb.pushHold - dt * 2.5);

        if (!sb.rolling) {
          const hw = this.resolveHorizontalWalls(sb, prevX, sb.r);
          // If pushed flush against a wall, gently bounce-launch away only if not holding further into wall
          if (hw !== 0 && sb.pushHold >= 0.09) {
            this.launchSnowball(sb, -hw, 0);
          }
        }
        sb.vy = Math.min(PHYSICS.MAX_FALL, sb.vy + PHYSICS.GRAVITY * dt);
        sb.y += sb.vy * dt;
        this.resolveFloorLanding(sb, prevY, sb.r * 0.72);
        continue;
      }

      // === ROLLING SNOWBALL PHYSICS ===
      const prevX = sb.x;
      const prevY = sb.y;
      sb.vx = sb.dir * PHYSICS.SNOWBALL_ROLL_SPEED;
      sb.x += sb.vx * dt;
      sb.rollAngle += sb.dir * dt * 16;

      const hitWall = this.resolveHorizontalWalls(sb, prevX, sb.r);
      if (hitWall !== 0) {
        sb.dir = -hitWall;
        sb.wallBounces = (sb.wallBounces || 0) + 1;
        this.emit('bounce', { x: sb.x, y: sb.y - sb.r });

        if (sb.y >= ARENA_BOTTOM - 2) {
          sb.wallBouncesBottom += 1;
          if (sb.wallBouncesBottom >= 2 || sb.age > 4.2) {
            this.burstSnowball(sb);
            continue;
          }
        } else if (sb.wallBounces >= 5 || sb.age > 5.0) {
          // Guard against snowballs trapped bouncing forever between upper walls!
          this.burstSnowball(sb);
          continue;
        }
      } else if (sb.age > 6.5) {
        this.burstSnowball(sb);
        continue;
      }

      sb.vy = Math.min(PHYSICS.MAX_FALL, sb.vy + PHYSICS.GRAVITY * dt);
      sb.y += sb.vy * dt;
      this.resolveFloorLanding(sb, prevY, sb.r * 0.65);

      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        const dx = sb.x - e.x;
        const dy = (sb.y - sb.r) - (e.y - e.h * 0.5);
        if (dx * dx + dy * dy < (sb.r + e.w * 0.52) ** 2) {
          this.enemies.splice(j, 1);
          sb.rollKills += 1;
          const comboPts = COMBO_SCORES[Math.min(COMBO_SCORES.length - 1, sb.rollKills)] || 18000;
          const pts = e.score + comboPts;
          const label =
            sb.rollKills >= 5 ? `MONSTER! ${pts}` :
            sb.rollKills === 4 ? `SUPER! ${pts}` :
            sb.rollKills === 3 ? `TRIPLE! ${pts}` :
            sb.rollKills === 2 ? `DOUBLE! ${pts}` :
            `${pts}`;
          const col = sb.rollKills >= 3 ? '#ff9f1c' : sb.rollKills === 2 ? '#72efdd' : '#ffe66d';
          this.addScore(sb.kickerId, pts, e.x, e.y - 16, label, col);
          this.emit('crush', { x: e.x, y: e.y - 8, combo: sb.rollKills });
          this.spawnDrop(e.x, e.y - 6, 0.85, sb.rollKills);
          if (sb.rollKills > this.comboBestThisStage) this.comboBestThisStage = sb.rollKills;

          // Classic Clean Sweep Jackpot when a single rolling snowball clears the last enemy!
          if (!this.stage.boss && !this.cleanSweepTriggered && this.enemies.length === 0 && sb.rollKills >= 2) {
            this.cleanSweepTriggered = true;
            this.addScore(sb.kickerId, 10000, sb.x, sb.y - 26, 'JACKPOT! 10000', '#ffe66d');
            for (let m = 0; m < 4; m++) {
              this.spawnDrop(ARENA_LEFT + 55 + m * 64, ARENA_TOP + 38, 1.0, 7, true, 'money_bag');
            }
            this.emit('sweep', { x: sb.x, y: sb.y - sb.r });
          }
        }
      }

      // Chain-launch stationary snowballs!
      for (let k = 0; k < this.snowballs.length; k++) {
        if (k === i) continue;
        const other = this.snowballs[k];
        const dx = other.x - sb.x;
        const dy = other.y - sb.y;
        const dist = Math.hypot(dx, dy);
        const minDist = sb.r + other.r - 1;
        if (dist < minDist) {
          if (!other.rolling) {
            other.rolling = true;
            other.dir = sb.dir;
            other.vx = sb.dir * PHYSICS.SNOWBALL_ROLL_SPEED;
            other.vy = -48;
            other.kickerId = sb.kickerId;
            other.rollKills = sb.rollKills;
            other.wallBouncesBottom = 0;
            other.wallBounces = 0;
            other.age = 0;
            other.x = clamp(other.x + sb.dir * 3, ARENA_LEFT + other.r, ARENA_RIGHT - other.r);
            this.kickRings.push({ x: other.x, y: other.y - other.r, age: 0, life: 0.28 });
            this.emit('kick', { x: other.x, y: other.y - other.r, dir: sb.dir });
          } else if (k < i && other.dir !== sb.dir) {
            // Process each colliding pair ONCE and separate so they can never jitter/lock stuck!
            const sep = (minDist - dist) * 0.5 + 1;
            const pushSign = dx >= 0 ? 1 : -1;
            sb.x = clamp(sb.x - pushSign * sep, ARENA_LEFT + sb.r, ARENA_RIGHT - sb.r);
            other.x = clamp(other.x + pushSign * sep, ARENA_LEFT + other.r, ARENA_RIGHT - other.r);
            other.dir = -other.dir;
            sb.dir = -sb.dir;
            sb.wallBounces = (sb.wallBounces || 0) + 1;
            other.wallBounces = (other.wallBounces || 0) + 1;
          }
        }
      }

      // Hit Bosses for BIG damage!
      let hitBoss = false;
      for (let bi = this.bosses.length - 1; bi >= 0; bi--) {
        const b = this.bosses[bi];
        if (rectsOverlap(
          sb.x - sb.r, sb.y - sb.r * 2, sb.r * 2, sb.r * 2,
          b.x - b.w / 2, b.y - b.h, b.w, b.h,
        )) {
          this.kickRings.push({ x: sb.x, y: sb.y - sb.r, age: 0, life: 0.34 });
          this.damageBoss(b, 3, sb.kickerId, sb.x, sb.y - sb.r);
          // If damageBoss defeated the last boss, this.snowballs is already cleared.
          if (this.bosses.length > 0) {
            this.burstSnowball(sb);
          }
          hitBoss = true;
          break;
        }
      }
      if (hitBoss) continue;

      if (this.evilPumpkin) {
        const dx = sb.x - this.evilPumpkin.x;
        const dy = (sb.y - sb.r) - this.evilPumpkin.y;
        if (dx * dx + dy * dy < (sb.r + this.evilPumpkin.r) ** 2) {
          this.evilPumpkin.vx = sb.dir * 120;
          this.evilPumpkin.vy = -80;
          this.evilPumpkin.stun = 0.8;
        }
      }

      for (let h = this.hazards.length - 1; h >= 0; h--) {
        const hz = this.hazards[h];
        const dx = sb.x - hz.x;
        const dy = (sb.y - sb.r) - hz.y;
        if (dx * dx + dy * dy < (sb.r + hz.r) ** 2) {
          this.hazards.splice(h, 1);
        }
      }
    }
  }

  burstSnowball(sb, index = -1) {
    const actualIdx = index >= 0 && this.snowballs[index] === sb ? index : this.snowballs.indexOf(sb);
    if (actualIdx === -1) return;
    this.snowballs.splice(actualIdx, 1);
    const bonus = sb.rollKills >= 3 ? 2500 : sb.rollKills === 2 ? 1200 : sb.enemyScore;
    this.addScore(sb.kickerId, bonus, sb.x, sb.y - 16, sb.rollKills >= 2 ? `BONUS ${bonus}` : null, '#a8f9ff');
    this.spawnDrop(sb.x, sb.y - 10, 1.0, sb.rollKills + 1);
    if (sb.rollKills >= 2) {
      for (let c = 0; c < Math.min(4, sb.rollKills); c++) {
        this.spawnDrop(
          clamp(sb.x + (c - 1) * 18, ARENA_LEFT + 18, ARENA_RIGHT - 18),
          sb.y - 18 - c * 4,
          1.0,
          sb.rollKills,
          true,
        );
      }
    }
    this.emit('burst', { x: sb.x, y: sb.y - sb.r, kills: sb.rollKills });
  }

  spawnDrop(x, y, chance = 0.8, tier = 0, forceTreasure = false, forcedType = null) {
    if (!forceTreasure && !forcedType && this.rand() > chance) return;

    let type = forcedType;
    if (!type) {
      const r = this.rand();
      if (!forceTreasure && r < 0.16) {
        type = POTION_POOL[Math.floor(this.rand() * POTION_POOL.length)];
      } else if (!forceTreasure && r < 0.21) {
        const letter = LETTERS[Math.floor(this.rand() * LETTERS.length)];
        type = `letter_${letter}`;
      } else if (!forceTreasure && r < 0.23) {
        type = 'heart';
      } else {
        const idx = Math.min(SUSHI_POOL.length - 1, Math.floor(this.rand() * 3) + Math.min(5, tier));
        type = SUSHI_POOL[idx];
      }
    }

    this.items.push({
      id: this.nextId++,
      type,
      x: clamp(x, ARENA_LEFT + 14, ARENA_RIGHT - 14),
      y: clamp(y, ARENA_TOP + 20, ARENA_BOTTOM - 8),
      vx: (this.rand() - 0.5) * 65,
      vy: -135 - this.rand() * 45,
      life: 12.0,
      grounded: false,
      anim: 0,
    });
  }

  updateBosses(dt) {
    for (let bi = this.bosses.length - 1; bi >= 0; bi--) {
      const b = this.bosses[bi];
      b.anim += dt * 6;
      if (b.hurtFlash > 0) b.hurtFlash = Math.max(0, b.hurtFlash - dt);

      b.stateTimer -= dt;
      b.attackCd -= dt;
      b.minionCd -= dt;

      const alive = this.players.filter((p) => p.alive);
      const target = alive[0] || this.players[0];

      // === Unique authentic movement behavior per boss ===
      if (b.bossId === 'mogera') {
        // Classic Stage 10 Mogera perches on elevated right platform, hops up & down!
        if (b.stateTimer <= 0) {
          if (b.grounded && this.rand() < 0.72) {
            b.vy = -225;
            b.grounded = false;
          }
          b.stateTimer = 1.6 + this.rand() * 1.1;
        }
        b.vy = Math.min(PHYSICS.MAX_FALL, b.vy + PHYSICS.GRAVITY * 0.9 * dt);
        b.y += b.vy * dt;
        const ledgeY = 146;
        if (b.y >= ledgeY) {
          b.y = ledgeY;
          b.vy = 0;
          b.grounded = true;
        }
        b.dir = -1;
      } else if (b.bossId === 'gamakichi') {
        // Slides across upper perch & drops minions down!
        b.x += Math.sin(this.time * 0.95) * 58 * dt;
        b.x = clamp(b.x, ARENA_LEFT + 38, ARENA_RIGHT - 38);
        b.y = 92;
        b.dir = target && target.x >= b.x ? 1 : -1;
      } else if (b.bossId === 'tochan_kachan') {
        // Dual sweeping bird bosses fly in tandem!
        const phase = this.time * 1.45 + b.twinIdx * Math.PI;
        b.x = (ARENA_LEFT + ARENA_RIGHT) / 2 + Math.cos(phase) * 98;
        b.y = 96 + Math.sin(phase * 1.8) * 34;
        b.dir = Math.sin(phase) < 0 ? 1 : -1;
      } else if (b.bossId === 'bignose') {
        // Dual horned ogres patrol & jump between ledges
        if (b.stateTimer <= 0) {
          if (b.grounded && this.rand() < 0.65) {
            b.vy = -238;
            b.grounded = false;
          }
          b.dir = target && target.x >= b.x ? 1 : -1;
          b.vx = b.dir * 52;
          b.stateTimer = 1.5 + this.rand() * 1.2;
        }
        const prevX = b.x;
        const prevY = b.y;
        b.x += b.vx * dt;
        const hitWall = this.resolveHorizontalWalls(b, prevX, b.w * 0.44);
        if (hitWall !== 0) {
          b.dir = -hitWall;
          b.vx = b.dir * 52;
        }
        b.vy = Math.min(PHYSICS.MAX_FALL, b.vy + PHYSICS.GRAVITY * 0.88 * dt);
        b.y += b.vy * dt;
        this.resolveFloorLanding(b, prevY, b.w * 0.4);
      } else if (b.bossId === 'rock_bubbles') {
        // Stationary twin stone guardian heads spitting rising trap bubbles!
        b.x = b.homeX;
        b.y = b.homeY;
        b.dir = b.twinIdx === 0 ? 1 : -1;
      }

      // === Boss attacks ===
      if (b.attackCd <= 0 && target) {
        const dir = b.dir;
        if (b.attackType === 'minion_toss') {
          if (this.enemies.length < 4) {
            this.spawnEnemy('mini_mogera', b.x - 16, b.y - 12, -1, false);
            this.emit('fire', { x: b.x - 18, y: b.y - 26 });
          }
          b.attackCd = 2.6;
        } else if (b.attackType === 'drop_swarm') {
          if (this.enemies.length < 4) {
            this.spawnEnemy('goblin', b.x, b.y + 4, this.rand() < 0.5 ? -1 : 1, false);
            this.emit('fire', { x: b.x, y: b.y });
          }
          b.attackCd = 2.4;
        } else if (b.attackType === 'bird_swoop') {
          this.hazards.push({
            id: this.nextId++,
            kind: 'bolt',
            x: b.x,
            y: b.y - 4,
            vx: (target.x - b.x) * 0.72,
            vy: 96,
            r: 4.5,
            life: 2.3,
          });
          this.emit('fire', { x: b.x, y: b.y });
          b.attackCd = 2.6;
        } else if (b.attackType === 'bounce_fire') {
          this.hazards.push({
            id: this.nextId++,
            kind: 'boulder_fire',
            x: b.x + dir * 14,
            y: b.y - 14,
            vx: dir * 88,
            vy: -92,
            r: 5.5,
            life: 3.1,
          });
          this.emit('fire', { x: b.x + dir * 12, y: b.y - 16 });
          b.attackCd = 2.7;
        } else if (b.attackType === 'bubble_trap') {
          this.hazards.push({
            id: this.nextId++,
            kind: 'bubble',
            x: b.x + dir * 18,
            y: b.y - 18,
            vx: dir * (58 + this.rand() * 24),
            vy: -14 - this.rand() * 14,
            r: 7.5,
            life: 4.8,
          });
          this.emit('puff', { x: b.x + dir * 18, y: b.y - 18 });
          b.attackCd = 2.5;
        }
      }

      // Spawn helper minions for rolling snowballs into the boss!
      if (b.minionCd <= 0 && this.enemies.length < 3 && this.snowballs.length < 2) {
        const side = this.rand() < 0.5 ? ARENA_LEFT + 28 : ARENA_RIGHT - 28;
        const my = b.bossId === 'mogera' ? 92 : 126;
        this.spawnEnemy(b.minionType, side, my, side < 160 ? 1 : -1, false);
        b.minionCd = b.bossId === 'mogera' ? 4.4 : 6.0;
      }

      for (const p of this.players) {
        if (!p.alive) continue;
        if (rectsOverlap(
          p.x - p.w * 0.36, p.y - p.h * 0.85, p.w * 0.72, p.h * 0.8,
          b.x - b.w * 0.42, b.y - b.h * 0.9, b.w * 0.84, b.h * 0.85,
        )) {
          if (p.greenTimer > 0) {
            this.damageBoss(b, 1, p.id, b.x, b.y - b.h * 0.5);
            p.vy = -170;
            p.x += p.x < b.x ? -18 : 18;
          } else {
            this.killPlayer(p);
          }
        }
      }
    }
  }

  damageBoss(b, amount, attackerId, x, y) {
    if (!b) return;
    b.hp -= amount;
    b.hurtFlash = 0.25;
    this.emit('bossHit', { x, y, hp: b.hp, maxHp: b.maxHp });
    this.addScore(attackerId, 500 * amount, x, y - 16, `-${amount}`, '#ff5d8f');

    if (b.hp <= 0) {
      const idx = this.bosses.indexOf(b);
      if (idx !== -1) this.bosses.splice(idx, 1);
      const bx = b.x;
      const by = b.y - b.h * 0.5;
      const score = b.score;
      this.addScore(attackerId, score, bx, by, `BOSS KO! ${score}`, '#ffe66d');
      for (let t = 0; t < 4; t++) {
        this.spawnDrop(bx + (t - 1.5) * 18, by, 1.0, 6, true);
      }
      if (this.bosses.length === 0) {
        this.enemies = [];
        this.snowballs = [];
        this.hazards = [];
      }
      this.emit('bossDefeat', { x: bx, y: by });
    }
  }

  updateHazards(dt) {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life -= dt;
      if (h.kind === 'bomb' || h.kind === 'boulder_fire') {
        h.vy += PHYSICS.GRAVITY * 0.72 * dt;
      } else if (h.kind === 'bubble') {
        h.vx *= 0.992;
        h.vy -= 4 * dt;
      }
      h.x += h.vx * dt;
      h.y += h.vy * dt;

      if (h.kind === 'boulder_fire' && h.y >= ARENA_BOTTOM - h.r) {
        h.y = ARENA_BOTTOM - h.r;
        h.vy = -125;
      }

      if (
        h.life <= 0 ||
        h.x < ARENA_LEFT - 6 ||
        h.x > ARENA_RIGHT + 6 ||
        h.y < ARENA_TOP - 8 ||
        h.y > ARENA_BOTTOM + 6
      ) {
        this.hazards.splice(i, 1);
        continue;
      }

      for (const p of this.players) {
        if (!p.alive) continue;
        const dx = p.x - h.x;
        const dy = (p.y - p.h * 0.5) - h.y;
        if (dx * dx + dy * dy < (h.r + 5.5) ** 2) {
          if (h.kind === 'bubble') {
            if (p.invuln <= 0 && p.greenTimer <= 0 && p.trappedTimer <= 0) {
              p.trappedTimer = 3.5;
              p.trappedShake = 0;
              this.hazards.splice(i, 1);
              break;
            }
          } else {
            this.killPlayer(p);
            this.hazards.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  updateItems(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      it.anim += dt * 7;
      if (it.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }

      const prevX = it.x;
      const prevY = it.y;
      if (!it.grounded) {
        it.x += it.vx * dt;
        const hw = this.resolveHorizontalWalls(it, prevX, 6);
        if (hw !== 0) it.vx = -it.vx * 0.6;
        it.vy = Math.min(PHYSICS.MAX_FALL, it.vy + PHYSICS.GRAVITY * 0.78 * dt);
        it.y += it.vy * dt;
        if (this.resolveFloorLanding(it, prevY, 5)) it.vx = 0;
      }

      for (const p of this.players) {
        if (!p.alive) continue;
        if (Math.abs(p.x - it.x) < 14 && Math.abs((p.y - 9) - (it.y - 6)) < 15) {
          this.collectItem(p, it);
          this.items.splice(i, 1);
          break;
        }
      }
    }
  }

  collectItem(p, it) {
    const spec = ITEMS[it.type];
    if (!spec) return;
    let label = spec.label || `+${spec.score}`;
    let color = '#72efdd';

    if (it.type === 'potion_red') {
      p.hasRed = true; // SPEED UP (persistent until death!)
      color = '#ff595e';
    } else if (it.type === 'potion_blue') {
      p.hasBlue = true; // POWER UP (persistent until death!)
      color = '#4cc9f0';
    } else if (it.type === 'potion_yellow') {
      p.hasYellow = true; // RANGE UP (persistent until death!)
      color = '#ffca3a';
    } else if (it.type === 'potion_green') {
      p.greenTimer = spec.duration; // GIANT FLYING SNOWMAN!
      color = '#80ed99';
    } else if (it.type === 'heart') {
      p.lives = Math.min(9, p.lives + 1);
      color = '#ff5d8f';
      this.emit('1up', { x: it.x, y: it.y });
    } else if (spec.letter) {
      p.letters[spec.letter] = true;
      label = spec.letter;
      color = '#ffe66d';
      if (p.letters.S && p.letters.N && p.letters.O && p.letters.W) {
        p.letters = { S: false, N: false, O: false, W: false };
        p.lives = Math.min(9, p.lives + 1);
        this.addScore(p.id, 10000, p.x, p.y - 26, 'SNOW! 1UP', '#ffe66d');
        this.emit('1up', { x: p.x, y: p.y - 10 });
      }
    }

    this.addScore(p.id, spec.score, it.x, it.y - 10, label, color);
    this.emit('pickup', { x: it.x, y: it.y, type: it.type });
  }

  updateEvilPumpkin(dt) {
    const g = this.evilPumpkin;
    if (!g) return;
    g.anim += dt * 8;
    if (g.stun > 0) g.stun -= dt;

    const target = this.players.find((p) => p.alive);
    if (target && g.stun <= 0) {
      const dx = target.x - g.x;
      const dy = (target.y - 10) - g.y;
      const d = Math.hypot(dx, dy) || 1;
      g.vx += ((dx / d) * 38 - g.vx) * dt * 2.5;
      g.vy += ((dy / d) * 38 - g.vy) * dt * 2.5;
    } else {
      g.vx *= 0.94;
      g.vy *= 0.94;
    }

    g.x = clamp(g.x + g.vx * dt, ARENA_LEFT + 10, ARENA_RIGHT - 10);
    g.y = clamp(g.y + g.vy * dt, ARENA_TOP + 10, ARENA_BOTTOM - 10);

    for (const p of this.players) {
      if (!p.alive) continue;
      if (Math.hypot(p.x - g.x, (p.y - 9) - g.y) < g.r + 6) {
        this.killPlayer(p);
      }
    }
  }

  getSnapshot() {
    const r1 = (n) => Math.round(n * 10) / 10;
    const totalBossHp = this.bosses.reduce((s, b) => s + Math.max(0, b.hp), 0);
    const totalBossMaxHp = this.bosses.reduce((s, b) => s + b.maxHp, 0);

    return {
      phase: this.phase,
      stageNum: this.stageNum,
      stageTime: r1(this.stageTime),
      phaseTimer: r1(this.phaseTimer),
      highScore: this.highScore,
      credits: this.credits,
      shake: r1(this.shake),
      time: r1(this.time),
      spikedCeiling: Boolean(this.stage.spikedCeiling),
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        x: r1(p.x),
        y: r1(p.y),
        dir: p.dir,
        grounded: p.grounded,
        alive: p.alive,
        lives: p.lives,
        score: p.score,
        invuln: r1(p.invuln),
        throwAnim: r1(p.throwAnim),
        pushAnim: r1(p.pushAnim),
        walkPhase: r1(p.walkPhase),
        red: p.hasRed,
        blue: p.hasBlue,
        yellow: p.hasYellow,
        green: p.greenTimer > 0,
        trapped: p.trappedTimer > 0,
        letters: p.letters,
        disconnected: p.disconnected,
      })),
      enemies: this.enemies.map((e) => ({
        id: e.id,
        type: e.type,
        x: r1(e.x),
        y: r1(e.y),
        dir: e.dir,
        coat: e.coat,
        hpCoat: e.hpCoat,
        thawing: e.thawTimer > 0 && e.thawTimer < 1.6,
        enraged: Boolean(e.enraged),
        anim: r1(e.anim),
        spawnPop: r1(e.spawnPop),
      })),
      snowballs: this.snowballs.map((s) => ({
        id: s.id,
        x: r1(s.x),
        y: r1(s.y),
        r: s.r,
        dir: s.dir,
        rolling: s.rolling,
        rollAngle: r1(s.rollAngle),
        thawing: !s.rolling && s.thawTimer < 2.2,
        enemyType: s.enemyType,
        kills: s.rollKills,
        shake: r1(s.shake),
      })),
      shots: this.shots.map((s) => ({
        id: s.id,
        x: r1(s.x),
        y: r1(s.y),
        r: r1(s.r),
        dir: s.dir,
        isPower: s.isPower,
        isLong: s.isLong,
      })),
      hazards: this.hazards.map((h) => ({
        id: h.id,
        kind: h.kind,
        x: r1(h.x),
        y: r1(h.y),
        r: r1(h.r),
      })),
      items: this.items.map((it) => ({
        id: it.id,
        type: it.type,
        x: r1(it.x),
        y: r1(it.y),
        blinking: it.life < 3.0,
        anim: r1(it.anim),
      })),
      kickRings: this.kickRings.map((kr) => ({
        x: r1(kr.x),
        y: r1(kr.y),
        t: r1(kr.age / kr.life),
      })),
      popups: this.popups.map((p) => ({
        x: r1(p.x),
        y: r1(p.y),
        text: p.text,
        color: p.color,
        life: r1(p.life),
        big: p.big,
      })),
      bosses: this.bosses.map((b) => ({
        bossId: b.bossId,
        twinIdx: b.twinIdx,
        name: b.name,
        x: r1(b.x),
        y: r1(b.y),
        w: b.w,
        h: b.h,
        dir: b.dir,
        hp: b.hp,
        maxHp: b.maxHp,
        hurtFlash: r1(b.hurtFlash),
        anim: r1(b.anim),
      })),
      boss: this.bosses.length > 0
        ? {
            bossId: this.bosses[0].bossId,
            name: this.bosses[0].name,
            hp: totalBossHp,
            maxHp: totalBossMaxHp,
            x: r1(this.bosses[0].x),
            y: r1(this.bosses[0].y),
            w: this.bosses[0].w,
            h: this.bosses[0].h,
            dir: this.bosses[0].dir,
            hurtFlash: r1(this.bosses[0].hurtFlash),
            anim: r1(this.bosses[0].anim),
          }
        : null,
      evilPumpkin: this.evilPumpkin
        ? {
            x: r1(this.evilPumpkin.x),
            y: r1(this.evilPumpkin.y),
            stun: r1(this.evilPumpkin.stun),
            anim: r1(this.evilPumpkin.anim),
          }
        : null,
    };
  }
}
