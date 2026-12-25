// Crisp 640x480 (2x HD) Classic 1990 Snow Bros Arcade Renderer
// Renders the 320x240 logical world with detailed original arcade sprites,
// zigzag/ornate/timber platforms, curved crescent snow shots, textured rolling
// snowballs with concentric orange kick rings, and authentic arcade HUD!

import {
  GAME_WIDTH,
  GAME_HEIGHT,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  ARENA_BOTTOM,
  WORLD_THEMES,
} from '../shared/constants.js';
import { getStage } from '../shared/stages.js';
import { getSprites } from './sprites.js';

const SCALE = 2;

export class ArcadeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = GAME_WIDTH * SCALE;
    this.canvas.height = GAME_HEIGHT * SCALE;
    this.ctx =
      canvas.getContext('2d', { alpha: false, desynchronized: true }) ||
      canvas.getContext('2d', { alpha: false }) ||
      canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    this.sprites = getSprites();
    this.cachedStageNum = -1;
    this.stageLayer = document.createElement('canvas');
    this.stageLayer.width = GAME_WIDTH * SCALE;
    this.stageLayer.height = GAME_HEIGHT * SCALE;

    this.snowballSprite = this._buildSnowballSprite(10);
    this.flashAlpha = 0;
    this.flashColor = '#ff4d6d';
    this._lastFont = '';

    this.particles = [];
    this.snowTrail = [];
    this.flakes = Array.from({ length: 18 }, (_, i) => ({
      x: (i * 53) % GAME_WIDTH,
      y: (i * 37) % GAME_HEIGHT,
      speed: 9 + (i % 4) * 5,
      drift: (i % 2 === 0 ? 1 : -1) * (3 + (i % 3) * 2.5),
      size: i % 3 === 0 ? 1.8 : 1.1,
    }));
  }

  _buildSnowballSprite(r) {
    // Pre-render the detailed textured snowball sphere at 2x resolution for fast drawImage blits
    const pad = 3;
    const size = (r + pad) * 2;
    const c = document.createElement('canvas');
    c.width = size * SCALE;
    c.height = size * SCALE;
    const ctx = c.getContext('2d');
    ctx.scale(SCALE, SCALE);
    const cx = size / 2;
    const cy = size / 2;

    // Crisp outer outline
    ctx.fillStyle = '#d0eaf7';
    ctx.strokeStyle = '#203b54';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner bright textured snow sphere
    ctx.fillStyle = '#f8fdff';
    ctx.beginPath();
    ctx.arc(cx - 0.8, cy - 1.1, r - 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Stippled fluffy snow bumps
    for (let k = 0; k < 5; k++) {
      const ang = (k * Math.PI * 2) / 5;
      const nx = cx + Math.cos(ang) * (r * 0.48);
      const ny = cy + Math.sin(ang) * (r * 0.48);
      ctx.fillStyle = k % 2 === 0 ? '#cce4f2' : '#e0f0fa';
      ctx.beginPath();
      ctx.arc(nx, ny, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gloss highlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx - 3.6, cy - 4.4, 2.8, 1.8, -0.5, 0, Math.PI * 2);
    ctx.fill();

    return { canvas: c, size, half: size / 2 };
  }

  _setFont(ctx, font) {
    if (this._lastFont !== font) {
      ctx.font = font;
      this._lastFont = font;
    }
  }

  _drawOutlinedText(ctx, text, x, y, fill, outline = '#181426', off = 1) {
    ctx.fillStyle = outline;
    ctx.fillText(text, x - off, y);
    ctx.fillText(text, x + off, y);
    ctx.fillText(text, x, y - off);
    ctx.fillText(text, x, y + off);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  handleEvent(ev) {
    const push = (n, x, y, color, speed = 55, life = 0.45, size = 2) => {
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n + Math.random() * 0.5;
        const spd = speed * (0.45 + Math.random() * 0.85);
        const pt = {
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 16,
          color,
          life: life * (0.7 + Math.random() * 0.5),
          maxLife: life,
          size,
        };
        if (this.particles.length < 140) this.particles.push(pt);
        else this.particles[Math.floor(Math.random() * 140)] = pt;
      }
    };

    switch (ev.type) {
      case 'puff':
      case 'coat':
        push(5, ev.x, ev.y, '#eefaff', 42, 0.28, 2);
        break;
      case 'freeze':
        push(10, ev.x, ev.y, '#9ef7ff', 68, 0.45, 2.2);
        push(6, ev.x, ev.y, '#ffffff', 46, 0.35, 3);
        break;
      case 'kick':
        push(10, ev.x, ev.y, '#ffe0b3', 82, 0.34, 2.2);
        push(6, ev.x, ev.y, '#ffffff', 60, 0.26, 2.6);
        break;
      case 'bounce':
        push(5, ev.x, ev.y, '#d6f3ff', 50, 0.25, 2);
        break;
      case 'crush':
        push(10 + Math.min(10, (ev.combo || 1) * 2), ev.x, ev.y, '#ffe66d', 98, 0.55, 2.4);
        push(6, ev.x, ev.y, '#ffffff', 72, 0.4, 2.8);
        break;
      case 'sweep':
        push(24, ev.x, ev.y, '#ffe66d', 120, 0.8, 3);
        push(12, ev.x, ev.y, '#ff5d8f', 95, 0.65, 2.6);
        break;
      case 'enrage':
        push(10, ev.x, ev.y, '#ff3344', 65, 0.42, 2.4);
        break;
      case 'burst':
        push(14, ev.x, ev.y, '#f4fbff', 92, 0.55, 2.8);
        push(6, ev.x, ev.y, '#72efdd', 75, 0.48, 2.2);
        break;
      case 'pickup':
        push(8, ev.x, ev.y, '#ffe66d', 52, 0.36, 2.2);
        break;
      case '1up':
        push(14, ev.x, ev.y, '#ff5d8f', 82, 0.65, 2.4);
        break;
      case 'hurt':
        push(10, ev.x, ev.y, '#ff4d6d', 78, 0.48, 2.2);
        this.flashColor = '#ff4d6d';
        this.flashAlpha = 0.22;
        break;
      case 'bossHit':
        push(12, ev.x, ev.y, '#ff9f1c', 110, 0.45, 2.8);
        break;
      case 'bossDefeat':
        push(24, ev.x, ev.y, '#ffe66d', 135, 0.85, 3.2);
        push(14, ev.x, ev.y, '#ff5d8f', 110, 0.75, 2.6);
        this.flashColor = '#ffe66d';
        this.flashAlpha = 0.28;
        break;
      default:
        break;
    }
  }

  buildStageCache(stageNum) {
    this.cachedStageNum = stageNum;
    const stage = getStage(stageNum);
    const theme = WORLD_THEMES[stage.theme] || WORLD_THEMES[0];
    const ctx = this.stageLayer.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.stageLayer.width, this.stageLayer.height);
    ctx.scale(SCALE, SCALE);

    // 1. Rich sky gradient backdrop
    const grad = ctx.createLinearGradient(0, ARENA_TOP, 0, GAME_HEIGHT);
    if (stage.theme === 0 && stage.boss) {
      // Sunset peach-pink tower backdrop matching Screenshots 1 & 2!
      grad.addColorStop(0, '#f4c0d0');
      grad.addColorStop(0.38, '#f7d6c4');
      grad.addColorStop(0.75, '#e8c49b');
      grad.addColorStop(1, '#c9a072');
    } else if (stage.theme === 0) {
      grad.addColorStop(0, '#1e355e');
      grad.addColorStop(0.55, '#3b5990');
      grad.addColorStop(1, '#5878a8');
    } else {
      grad.addColorStop(0, theme.bgTop);
      grad.addColorStop(0.55, theme.bgMid);
      grad.addColorStop(1, theme.bgBot);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // 2. Iconic architectural backdrop per World
    if (stage.theme === 0 && stage.boss) {
      this._drawLatticeTowerBackdrop(ctx);
    } else if (stage.theme === 1) {
      this._drawGirderWallBackdrop(ctx);
    } else if (stage.theme === 2) {
      this._drawDungeonChainBackdrop(ctx);
    } else if (stage.theme === 3) {
      this._drawCrystalBackdrop(ctx, stageNum);
    } else if (stage.theme === 4) {
      this._drawCastleBackdrop(ctx, stageNum, 'rgba(18, 8, 32, 0.48)', '#ff5d8f');
    } else {
      this._drawCastleBackdrop(ctx, stageNum, 'rgba(14, 24, 52, 0.34)', '#ffe66d');
    }

    // 3. Side frame pillars (classic steel/stone borders!)
    this._drawSideFrame(ctx, theme, stage.theme === 0 && Boolean(stage.boss));

    // 4. Solid bottom floor (matches world's platform style!)
    this._drawPlatform(ctx, 0, ARENA_BOTTOM, GAME_WIDTH, GAME_HEIGHT - ARENA_BOTTOM, theme, true);

    // 5. Platforms & internal walls
    for (const p of stage.platforms) {
      if (p.isWall) {
        this._drawBrickWall(ctx, p.x, p.y, p.w, p.h, theme);
      } else {
        this._drawPlatform(ctx, p.x, p.y, p.w, p.h, theme, false);
      }
    }

    // 6. Spiked Ceiling Hazard (Stage 50: Rock Bubbles!)
    if (stage.spikedCeiling) {
      ctx.fillStyle = '#3d4859';
      ctx.fillRect(ARENA_LEFT, ARENA_TOP, ARENA_RIGHT - ARENA_LEFT, 4);
      for (let x = ARENA_LEFT; x < ARENA_RIGHT - 4; x += 10) {
        ctx.fillStyle = '#dce6f0';
        ctx.strokeStyle = '#181c28';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x, ARENA_TOP + 3);
        ctx.lineTo(x + 5, ARENA_TOP + 13);
        ctx.lineTo(x + 10, ARENA_TOP + 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  _drawLatticeTowerBackdrop(ctx) {
    // Warm tan steel latticework girders & central tower matching Screenshots 1 & 2!
    const xLine = 'rgba(148, 108, 66, 0.45)';
    const darkBeam = 'rgba(122, 86, 48, 0.55)';

    // Subtle horizontal bridge deck lines
    ctx.fillStyle = 'rgba(176, 134, 88, 0.25)';
    ctx.fillRect(ARENA_LEFT, 118, ARENA_RIGHT - ARENA_LEFT, 12);
    ctx.fillRect(ARENA_LEFT, 180, ARENA_RIGHT - ARENA_LEFT, 10);

    // Tall central tower structure
    ctx.fillStyle = 'rgba(186, 140, 88, 0.65)';
    ctx.fillRect(166, 86, 44, 144);
    ctx.fillStyle = 'rgba(146, 102, 58, 0.72)';
    ctx.fillRect(172, 62, 32, 24);
    ctx.fillRect(166, 86, 6, 144);
    ctx.fillRect(204, 86, 6, 144);
    // Arch window cutouts inside tower
    ctx.fillStyle = 'rgba(247, 214, 196, 0.55)';
    for (let r = 0; r < 3; r++) {
      ctx.fillRect(178, 96 + r * 38, 8, 22);
      ctx.fillRect(190, 96 + r * 38, 8, 22);
    }

    // Cross-braced truss walls on left & right
    ctx.strokeStyle = xLine;
    ctx.lineWidth = 2;
    for (let bx = 26; bx < 292; bx += 38) {
      if (bx > 152 && bx < 208) continue;
      for (let by = 52; by < 220; by += 28) {
        ctx.strokeRect(bx, by, 30, 28);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + 30, by + 28);
        ctx.moveTo(bx + 30, by);
        ctx.lineTo(bx, by + 28);
        ctx.stroke();
      }
    }
    // Side vertical olive-tan girder columns
    ctx.fillStyle = darkBeam;
    ctx.fillRect(16, ARENA_TOP, 8, ARENA_BOTTOM - ARENA_TOP);
    ctx.fillRect(ARENA_RIGHT - 16, ARENA_TOP, 8, ARENA_BOTTOM - ARENA_TOP);
  }

  _drawGirderWallBackdrop(ctx) {
    // Riveted steel/olive cross-brace girders matching Screenshot 2 top-right!
    ctx.fillStyle = '#334c54';
    ctx.fillRect(ARENA_LEFT, ARENA_TOP, ARENA_RIGHT - ARENA_LEFT, ARENA_BOTTOM - ARENA_TOP);
    ctx.strokeStyle = 'rgba(138, 170, 128, 0.25)';
    ctx.lineWidth = 3;
    for (let x = 24; x < 300; x += 48) {
      ctx.strokeRect(x, ARENA_TOP + 6, 36, ARENA_BOTTOM - ARENA_TOP - 12);
      for (let y = ARENA_TOP + 12; y < ARENA_BOTTOM - 20; y += 36) {
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x + 36, y + 36);
        ctx.moveTo(x + 36, y); ctx.lineTo(x, y + 36);
        ctx.stroke();
      }
    }
    // Warm sunlit arched windows
    ctx.fillStyle = 'rgba(255, 224, 138, 0.14)';
    for (let x = 52; x < 280; x += 72) {
      ctx.beginPath();
      ctx.arc(x, 96, 18, Math.PI, 0);
      ctx.lineTo(x + 18, 160);
      ctx.lineTo(x - 18, 160);
      ctx.closePath();
      ctx.fill();
    }
  }

  _drawDungeonChainBackdrop(ctx) {
    // Dungeon wall with vertical hanging chains matching Screenshot 2 bottom-right!
    ctx.fillStyle = 'rgba(28, 38, 28, 0.42)';
    for (let y = ARENA_TOP; y < ARENA_BOTTOM; y += 16) {
      const off = ((y / 16) % 2) * 14;
      for (let x = ARENA_LEFT - off; x < ARENA_RIGHT; x += 28) {
        ctx.strokeStyle = 'rgba(20, 26, 18, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, 28, 16);
      }
    }
    // Hanging iron chains
    for (const cx of [58, 126, 194, 262]) {
      for (let cy = ARENA_TOP + 4; cy < ARENA_BOTTOM - 16; cy += 8) {
        ctx.strokeStyle = '#9aa8a0';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 2, 3.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  _drawCrystalBackdrop(ctx, stageNum) {
    for (let i = 0; i < 8; i++) {
      const cx = 24 + ((i * 41 + stageNum * 17) % 272);
      const ch = 46 + (i % 3) * 28;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(114, 239, 221, 0.14)' : 'rgba(72, 202, 228, 0.12)';
      ctx.beginPath();
      ctx.moveTo(cx - 12, ARENA_BOTTOM);
      ctx.lineTo(cx, ARENA_BOTTOM - ch);
      ctx.lineTo(cx + 14, ARENA_BOTTOM);
      ctx.closePath();
      ctx.fill();
    }
  }

  _drawCastleBackdrop(ctx, stageNum, silColor, starColor) {
    for (let i = 0; i < 30; i++) {
      const sx = (i * 53 + stageNum * 17) % (ARENA_RIGHT - ARENA_LEFT) + ARENA_LEFT;
      const sy = ARENA_TOP + 8 + ((i * 29 + stageNum * 11) % 86);
      ctx.fillStyle = i % 4 === 0 ? starColor : 'rgba(255,255,255,0.65)';
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(stageNum % 2 === 0 ? 248 : 74, 62, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = silColor;
    for (let x = 22; x < 298; x += 48) {
      const bh = 42 + ((x + stageNum * 13) % 30);
      ctx.fillRect(x, ARENA_BOTTOM - bh, 24, bh);
      ctx.fillRect(x - 2, ARENA_BOTTOM - bh - 5, 6, 5);
      ctx.fillRect(x + 9, ARENA_BOTTOM - bh - 5, 6, 5);
      ctx.fillRect(x + 20, ARENA_BOTTOM - bh - 5, 6, 5);
    }
  }

  _drawSideFrame(ctx, theme, isStage10) {
    if (isStage10) {
      // Crisp cool-blue/silver arcade pillar framing from Screenshot 1!
      ctx.fillStyle = '#9bb6cf';
      ctx.fillRect(0, 0, ARENA_LEFT, GAME_HEIGHT);
      ctx.fillStyle = '#dcebf7';
      ctx.fillRect(1, 0, 2, GAME_HEIGHT);
      ctx.fillStyle = '#5e7894';
      ctx.fillRect(ARENA_LEFT - 2, 0, 2, GAME_HEIGHT);

      ctx.fillStyle = '#e8eef5';
      ctx.fillRect(ARENA_RIGHT, 0, GAME_WIDTH - ARENA_RIGHT, GAME_HEIGHT);
      ctx.fillStyle = '#8aa0b8';
      ctx.fillRect(ARENA_RIGHT, 0, 2, GAME_HEIGHT);
    } else {
      this._drawBrickWall(ctx, 0, 0, ARENA_LEFT, GAME_HEIGHT, theme);
      this._drawBrickWall(ctx, ARENA_RIGHT, 0, GAME_WIDTH - ARENA_RIGHT, GAME_HEIGHT, theme);
    }
  }

  _drawBrickWall(ctx, x, y, w, h, theme) {
    ctx.fillStyle = theme.brickDark;
    ctx.fillRect(x, y, w, h);
    for (let by = y; by < y + h; by += 8) {
      const off = ((Math.floor(by / 8)) % 2) * 4;
      for (let bx = x - off; bx < x + w; bx += 8) {
        const cx = Math.max(x, bx + 0.8);
        const cw = Math.min(x + w, bx + 7.2) - cx;
        if (cw > 0) {
          ctx.fillStyle = theme.brick;
          ctx.fillRect(cx, by + 0.8, cw, 6.4);
          ctx.fillStyle = theme.brickLight;
          ctx.fillRect(cx, by + 0.8, cw, 1);
        }
      }
    }
  }

  _drawPlatform(ctx, x, y, w, h, theme, isFloor) {
    // Ground shadow
    if (!isFloor) {
      ctx.fillStyle = 'rgba(20, 10, 30, 0.32)';
      ctx.fillRect(x + 1, y + h, w - 2, 2.5);
    }

    // Main platform body (World 1 uses iconic magenta/purple zigzag stripe!)
    ctx.fillStyle = theme.platformDark;
    ctx.fillRect(x, y + 2, w, h - 1);
    ctx.fillStyle = theme.platformMain;
    ctx.fillRect(x + 0.6, y + 2.5, w - 1.2, h - 3);

    if (theme.style === 'zigzag') {
      // Iconic bold red-coral zigzag wave stripe along purple ledge (Screenshots 1 & 2!)
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y + 2, w, h - 2);
      ctx.clip();
      ctx.strokeStyle = theme.platformStripe;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      const midY = y + 3.5 + (h - 4) * 0.55;
      ctx.moveTo(x - 4, midY);
      for (let zx = x; zx <= x + w + 10; zx += 6) {
        const dy = ((Math.floor((zx - x) / 6)) % 2 === 0) ? -2.2 : 2.2;
        ctx.lineTo(zx, midY + dy);
      }
      ctx.stroke();
      ctx.restore();
    } else if (theme.style === 'ornate') {
      // Ornate gold & cyan arched diamonds (Screenshot 2 top-right!)
      for (let bx = x + 2; bx < x + w - 4; bx += 12) {
        ctx.fillStyle = theme.platformStripe;
        ctx.beginPath();
        ctx.moveTo(bx + 4, y + 3.5);
        ctx.lineTo(bx + 8, y + h - 1.5);
        ctx.lineTo(bx, y + h - 1.5);
        ctx.closePath();
        ctx.fill();
      }
    } else if (theme.style === 'timber') {
      // Wood plank seams & iron rivets (Screenshot 2 bottom-right!)
      ctx.fillStyle = theme.platformDark;
      for (let bx = x + 10; bx < x + w - 2; bx += 16) {
        ctx.fillRect(bx, y + 2.5, 1.2, h - 3);
      }
      ctx.fillStyle = '#d4d8e0';
      for (let bx = x + 3; bx < x + w - 3; bx += 16) {
        ctx.fillRect(bx, y + 5, 1.5, 1.5);
      }
    } else {
      // Crystal / Obsidian bevels
      ctx.fillStyle = theme.platformHighlight;
      for (let bx = x + 2; bx < x + w - 4; bx += 10) {
        ctx.fillRect(bx, y + 3, 6, 1.6);
      }
    }

    // Thick sculpted glossy white snow cap across top of every ledge!
    ctx.fillStyle = theme.snowShadow;
    ctx.beginPath();
    ctx.roundRect(x - 1, y - 0.5, w + 2, 4.4, 2);
    ctx.fill();
    ctx.fillStyle = theme.snow;
    ctx.beginPath();
    ctx.roundRect(x - 1, y - 0.5, w + 2, 3.1, 1.6);
    ctx.fill();
    // Subtle scalloped snow puffs along bottom edge of cap
    for (let sx = x + 3; sx < x + w - 4; sx += 9) {
      ctx.fillStyle = theme.snow;
      ctx.beginPath();
      ctx.ellipse(sx, y + 3.2, 3.2, 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  render(snap, dt = 1 / 60) {
    if (!snap) return;
    if (snap.stageNum !== this.cachedStageNum) {
      this.buildStageCache(snap.stageNum);
    }

    const ctx = this.ctx;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;
    this._lastFont = '';

    // 1. Cached HD stage background & platforms (never shakes — rock-solid stage!)
    ctx.drawImage(this.stageLayer, 0, 0, GAME_WIDTH, GAME_HEIGHT);

    // 2. Gentle ambient falling snowflakes
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      f.y += f.speed * dt;
      f.x += f.drift * dt;
      if (f.y > ARENA_BOTTOM) {
        f.y = ARENA_TOP + 2;
        f.x = ARENA_LEFT + Math.random() * (ARENA_RIGHT - ARENA_LEFT);
      }
      if (f.x < ARENA_LEFT) f.x = ARENA_RIGHT - 2;
      if (f.x > ARENA_RIGHT) f.x = ARENA_LEFT + 2;
      ctx.fillRect(f.x, f.y, f.size, f.size);
    }

    // 3. Sushi, Potions & Arcade Pickups
    for (let i = 0; i < snap.items.length; i++) {
      const it = snap.items[i];
      if (it.blinking && Math.floor(snap.time * 14) % 2 === 0) continue;
      const spr = this.sprites.items[it.type];
      if (spr) {
        const bob = Math.sin(it.anim) * 1.0;
        ctx.drawImage(spr, it.x - spr.width / 4, it.y - spr.height / 2 + 1 + bob, spr.width / 2, spr.height / 2);
      }
    }

    // 4. Rolling Snowball Afterimage Trail (swap-pop pooled)
    for (let i = 0; i < snap.snowballs.length; i++) {
      const sb = snap.snowballs[i];
      if (sb.rolling && this.snowTrail.length < 36) {
        this.snowTrail.push({ x: sb.x, y: sb.y - sb.r, r: sb.r, life: 0.14, maxLife: 0.14, golden: sb.kills >= 2 });
      }
    }
    for (let i = this.snowTrail.length - 1; i >= 0; i--) {
      const tr = this.snowTrail[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        const last = this.snowTrail.pop();
        if (i < this.snowTrail.length) this.snowTrail[i] = last;
        continue;
      }
      const ratio = Math.max(0, tr.life / tr.maxLife);
      ctx.fillStyle = tr.golden
        ? `rgba(255, 224, 96, ${(ratio * 0.25).toFixed(2)})`
        : `rgba(255, 255, 255, ${(ratio * 0.24).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, Math.max(0.5, tr.r * (0.78 + ratio * 0.2)), 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Enemies + Progressive Bumpy Snow Coating
    for (const e of snap.enemies) {
      const set = this.sprites.enemies[e.type] || this.sprites.enemies.goblin;
      const isF2 = Math.floor(e.anim) % 2 === 1;
      const frame = e.enraged ? (isF2 ? set.e2 : set.e1) : (isF2 ? set.f2 : set.f1);
      const img = e.dir >= 0 ? frame.r : frame.l;
      const wobble = e.thawing ? Math.sin(snap.time * 42) * 1.4 : 0;
      const drawW = img.width / 2;
      const drawH = img.height / 2;
      ctx.drawImage(img, e.x - drawW / 2 + wobble, e.y - drawH + 1, drawW, drawH);

      if (e.coat > 0) {
        this._drawSnowCoat(ctx, e.x + wobble, e.y, e.coat, e.hpCoat);
      }
    }

    // 6. Bosses (Supports Single & Dual Twin Bosses!)
    const bossList = snap.bosses && snap.bosses.length ? snap.bosses : (snap.boss ? [snap.boss] : []);
    for (const b of bossList) {
      let pair;
      if (b.bossId === 'tochan_kachan') {
        pair = b.twinIdx === 1 ? this.sprites.bosses.kachan : this.sprites.bosses.tochan;
      } else {
        pair = this.sprites.bosses[b.bossId] || this.sprites.bosses.mogera;
      }
      const img = b.dir >= 0 ? pair.r : pair.l;
      const bounce = b.bossId === 'rock_bubbles' ? 0 : Math.abs(Math.sin(b.anim)) * 1.8;
      const drawW = img.width / 2;
      const drawH = img.height / 2;
      ctx.save();
      if (b.hurtFlash > 0 && Math.floor(snap.time * 30) % 2 === 0) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.drawImage(img, b.x - drawW / 2, b.y - drawH + 1 - bounce, drawW, drawH);
      ctx.restore();
    }

    // 7. Textured Fluffy Snowballs
    for (const sb of snap.snowballs) {
      this._drawSnowball(ctx, sb, snap.time);
    }

    // 8. Players (Nick & Tom)
    for (const p of snap.players) {
      if (!p.alive) continue;
      if (p.invuln > 0 && Math.floor(snap.time * 18) % 2 === 0) continue;
      const set = this.sprites.players[p.id] || this.sprites.players[0];
      let pose = set.idle;
      if (p.pushAnim > 0) pose = set.push;
      else if (p.throwAnim > 0) pose = set.throw;
      else if (!p.grounded) pose = set.jump;
      else if (p.walkPhase > 0) pose = Math.floor(p.walkPhase) % 2 === 0 ? set.walk1 : set.walk2;
      const img = p.dir >= 0 ? pose.r : pose.l;
      const drawW = p.green ? 26 : img.width / 2;
      const drawH = p.green ? 28 : img.height / 2;

      // Subtle power-up aura glow
      if (p.green || p.red || p.blue || p.yellow) {
        ctx.save();
        ctx.globalAlpha = p.green ? 0.36 + Math.sin(snap.time * 16) * 0.14 : 0.22;
        ctx.fillStyle = p.green ? '#52b788' : p.blue ? '#4cc9f0' : p.red ? '#ff4d6d' : '#ffd166';
        ctx.beginPath();
        ctx.arc(p.x, p.y - (p.green ? 13 : 9), p.green ? 16 : 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.drawImage(img, p.x - drawW / 2, p.y - drawH + 1, drawW, drawH);

      // Trap bubble around player on Stage 50!
      if (p.trapped) {
        ctx.save();
        ctx.fillStyle = 'rgba(114, 239, 255, 0.36)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y - 10, 12.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.arc(p.x - 4, p.y - 15, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Small P1/P2 marker in Co-op
      if (snap.players.length > 1) {
        ctx.fillStyle = p.id === 0 ? '#2ea8ff' : '#ff6b9d';
        ctx.strokeStyle = '#141222';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(p.x - 2.6, p.y - (p.green ? 30 : 23));
        ctx.lineTo(p.x + 2.6, p.y - (p.green ? 30 : 23));
        ctx.lineTo(p.x, p.y - (p.green ? 26.5 : 19.5));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // 9. Curved Crescent Snow Shots (matching Screenshot 1!)
    for (const s of snap.shots) {
      this._drawCrescentShot(ctx, s);
    }

    // 10. Iconic Orange Concentric Kick Shockwave Rings (guarded against negative radius!)
    if (snap.kickRings) {
      for (let ki = 0; ki < snap.kickRings.length; ki++) {
        const kr = snap.kickRings[ki];
        const kt = Math.max(0, Math.min(1, kr.t || 0));
        const alpha = 1 - kt;
        if (alpha <= 0.01) continue;
        const baseR = 4 + kt * 11;
        ctx.globalAlpha = alpha;
        for (let rIdx = 0; rIdx < 3; rIdx++) {
          const ringR = baseR - rIdx * 2.6;
          if (ringR <= 0.2) continue;
          ctx.strokeStyle = rIdx === 0 ? '#fff0c2' : rIdx === 1 ? '#ff7b1a' : '#ff3c14';
          ctx.lineWidth = 1.6 - rIdx * 0.35;
          ctx.beginPath();
          ctx.arc(kr.x, kr.y, ringR, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    // 11. Hazards (Fire, Bombs, Boulders, Bolts, Rising Bubbles!)
    for (const h of snap.hazards) {
      if (h.kind === 'bubble') {
        ctx.fillStyle = 'rgba(130, 232, 255, 0.42)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(h.x - h.r * 0.35, h.y - h.r * 0.35, h.r * 0.25, 0, Math.PI * 2);
        ctx.fill();
      } else if (h.kind === 'fireball' || h.kind === 'boulder_fire') {
        ctx.fillStyle = '#ff4d24';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r + 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe03b';
        ctx.beginPath();
        ctx.arc(h.x, h.y, Math.max(0.5, h.r - 1.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (h.kind === 'bomb') {
        ctx.fillStyle = '#1b1d2e';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = Math.floor(snap.time * 24) % 2 === 0 ? '#ffd166' : '#ff4d6d';
        ctx.fillRect(h.x - 1, h.y - h.r - 3, 2, 3);
      } else {
        ctx.fillStyle = '#ffe66d';
        ctx.fillRect(h.x - 1.8, h.y - 4.5, 3.6, 9);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(h.x - 0.8, h.y - 3.5, 1.6, 7);
      }
    }

    // 12. Authentic Evil Pumpkin (anti-stall timer)
    if (snap.evilPumpkin) {
      const g = snap.evilPumpkin;
      const spr = this.sprites.evilPumpkin;
      const bob = Math.sin(g.anim) * 1.5;
      ctx.save();
      if (g.stun > 0) ctx.globalAlpha = 0.7;
      ctx.drawImage(spr, g.x - spr.width / 4, g.y - spr.height / 4 + bob, spr.width / 2, spr.height / 2);
      ctx.restore();
    }

    // 13. Particles (swap-pop pooled)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      if (!pt) {
        const last = this.particles.pop();
        if (i < this.particles.length) this.particles[i] = last;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 120 * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        const last = this.particles.pop();
        if (i < this.particles.length) this.particles[i] = last;
        continue;
      }
      ctx.globalAlpha = pt.life / pt.maxLife;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 14. Floating Score & Combo Popups (fast dual-fill outline!)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < snap.popups.length; i++) {
      const pop = snap.popups[i];
      this._setFont(ctx, pop.big ? 'bold 8px monospace' : 'bold 7px monospace');
      this._drawOutlinedText(ctx, pop.text, pop.x, pop.y, pop.color, '#141222', 0.9);
    }

    // 15. Authentic Arcade HUD (top & bottom!)
    this._drawHUD(ctx, snap, bossList);

    // 16. Subtle localized edge flash on hurt / boss KO (never shakes stage!)
    if (this.flashAlpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.strokeStyle = this.flashColor;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, GAME_WIDTH - 6, GAME_HEIGHT - 6);
      ctx.restore();
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
    }

    // 17. Stage Intro / Clear Banners
    if (snap.phase === 'stage_intro') {
      const stage = getStage(snap.stageNum);
      this._drawBanner(ctx, `FLOOR ${snap.stageNum}`, stage.boss ? `BOSS: ${stage.boss.name}` : stage.name, '#ffe66d');
    } else if (snap.phase === 'stage_clear') {
      this._drawBanner(ctx, 'STAGE CLEAR!', `NEXT: FLOOR ${Math.min(50, snap.stageNum + 1)}`, '#72efdd');
    }
  }

  _drawCrescentShot(ctx, s) {
    // Authentic curved arcade crescent/wave snow attack (Screenshot 1!)
    const dir = s.dir || 1;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(dir, 1);
    const outer = s.isPower ? '#00a8ff' : '#ffcf2e';
    const mid = s.isPower ? '#7ce8ff' : '#fff08a';
    ctx.fillStyle = outer;
    ctx.strokeStyle = '#18304a';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(-1.8, 0, s.r + 1.1, -Math.PI * 0.48, Math.PI * 0.48, false);
    ctx.quadraticCurveTo(2.4, 0, -1.8, -(s.r + 1.1));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.arc(-2.2, 0, Math.max(0.5, s.r - 0.8), -Math.PI * 0.42, Math.PI * 0.42, false);
    ctx.quadraticCurveTo(1.2, 0, -2.2, -(s.r - 0.8));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawSnowCoat(ctx, x, y, coat, hpCoat) {
    const ratio = coat / hpCoat;
    const h = 6 + ratio * 12;
    const w = 13 + ratio * 7;
    // Bumpy fluffy snow mound covering the enemy!
    const lobes = ratio < 0.4 ? 2 : 3;
    ctx.fillStyle = '#c4e6f5';
    ctx.strokeStyle = '#1b3550';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h, w, h, 4.5);
    ctx.fill();
    ctx.stroke();
    // Fluffy white snow puffs on top
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < lobes; i++) {
      const lx = x - w * 0.28 + (lobes > 1 ? (i * w * 0.56) / (lobes - 1) : 0);
      ctx.beginPath();
      ctx.arc(lx, y - h + 2.2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(x - w * 0.34, y - h + 3, w * 0.68, Math.max(2, h - 5));
  }

  _drawSnowball(ctx, sb, time) {
    const r = sb.r;
    const wobble = sb.thawing ? Math.sin(time * 48) * 1.4 : sb.shake > 0 ? Math.sin(time * 60) * 1.0 : 0;
    const cx = sb.x + wobble;
    const cy = sb.y - r + 0.5;

    if (sb.rolling) {
      ctx.fillStyle = sb.kills >= 2 ? 'rgba(255, 224, 59, 0.24)' : 'rgba(168, 240, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Blit pre-rendered snowball sphere rotated smoothly!
    const spr = this.snowballSprite;
    if (spr && r === 10) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(sb.rollAngle || 0);
      ctx.drawImage(spr.canvas, -spr.half, -spr.half, spr.size, spr.size);
      ctx.restore();
    } else {
      ctx.fillStyle = '#f8fdff';
      ctx.strokeStyle = '#203b54';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Cute peeking red enemy eyes when thawing so player knows it's about to break out!
    if (sb.thawing && Math.floor(time * 12) % 2 === 0) {
      ctx.fillStyle = '#e63946';
      ctx.fillRect(cx - 3.2, cy - 1.8, 2, 2);
      ctx.fillRect(cx + 1.2, cy - 1.8, 2, 2);
    }
  }

  _drawHUD(ctx, snap, bossList) {
    // Classic golden-orange dark-outlined arcade score font (fast dual-fill outline!)
    const drawArcadeText = (txt, x, y, fill, align = 'left', size = 10) => {
      this._setFont(ctx, `900 ${size}px monospace`);
      ctx.textAlign = align;
      ctx.textBaseline = 'top';
      this._drawOutlinedText(ctx, txt, x, y, fill, '#181426', 1);
    };

    const p1 = snap.players[0];
    const p2 = snap.players[1];

    // Top row: 1P Score | HI High Score | 2P Score
    if (p1) {
      drawArcadeText(String(p1.score).padStart(6, '0'), 36, 3, '#ffd93d', 'left', 10);
      // Nick circular portrait + magenta lives digit right beneath!
      ctx.drawImage(this.sprites.players[0].portrait, 16, 13, 14, 14);
      drawArcadeText(String(p1.lives), 34, 15, '#ff73b3', 'left', 9);
    }

    // Center HI label + high score
    drawArcadeText('HI', 124, 3, '#9ef066', 'right', 9);
    drawArcadeText(String(snap.highScore).padStart(6, '0'), 194, 3, '#ffd93d', 'right', 10);

    // Center mini stage target icon (boss/enemy preview matching Screenshot 1!)
    if (bossList.length > 0) {
      const b = bossList[0];
      const iconSpr = b.bossId === 'tochan_kachan' ? this.sprites.bosses.tochan.l : (this.sprites.bosses[b.bossId]?.l || this.sprites.bosses.mogera.l);
      ctx.drawImage(iconSpr, 151, 12, 18, 18);
    }

    // Right side 2P Tom score & portrait
    if (p2) {
      drawArcadeText(String(p2.score).padStart(6, '0'), GAME_WIDTH - 16, 3, '#ffd93d', 'right', 10);
      ctx.drawImage(this.sprites.players[1].portrait, GAME_WIDTH - 52, 13, 14, 14);
      drawArcadeText(String(p2.lives), GAME_WIDTH - 34, 15, '#ff73b3', 'left', 9);
      if (p2.disconnected) {
        drawArcadeText('WAIT', GAME_WIDTH - 78, 16, '#ffd166', 'right', 7);
      }
    } else {
      drawArcadeText('FLOOR ' + String(snap.stageNum).padStart(2, '0'), GAME_WIDTH - 14, 4, '#ffffff', 'right', 8);
    }

    // Boss HP Bar (shown subtly right below top HUD when fighting bosses)
    if (snap.boss) {
      const b = snap.boss;
      const bw = 110;
      const bx = (GAME_WIDTH - bw) / 2;
      const by = ARENA_TOP + (snap.spikedCeiling ? 14 : 3);
      ctx.fillStyle = 'rgba(18, 14, 32, 0.72)';
      ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, 6.5);
      ctx.fillStyle = '#3d152a';
      ctx.fillRect(bx, by, bw, 3.5);
      const frac = Math.max(0, b.hp / b.maxHp);
      ctx.fillStyle = frac > 0.38 ? '#ff4d6d' : '#ffd166';
      ctx.fillRect(bx, by, bw * frac, 3.5);
    }

    // Bottom HUD strip with crisp dark backing ribbon for unmistakable arcade readability!
    ctx.fillStyle = 'rgba(14, 10, 26, 0.72)';
    ctx.fillRect(ARENA_LEFT, GAME_HEIGHT - 10, ARENA_RIGHT - ARENA_LEFT, 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(ARENA_LEFT, GAME_HEIGHT - 10, ARENA_RIGHT - ARENA_LEFT, 0.8);
    const byBot = GAME_HEIGHT - 8.5;
    drawArcadeText(`CREDIT ${snap.credits ?? 5}`, 160, byBot - 0.5, '#ffe66d', 'center', 7.5);
    drawArcadeText(`FLR ${snap.stageNum}/50`, 16, byBot - 0.5, '#ffffff', 'left', 7);

    // Active persistent potion badges (S = Red Speed, P = Blue Power, R = Yellow Range)
    if (p1) {
      const badges = [
        { k: 'S', on: p1.red, col: '#ff3355' },
        { k: 'P', on: p1.blue, col: '#1ab6ff' },
        { k: 'R', on: p1.yellow, col: '#ffd12e' },
      ];
      badges.forEach((bd, idx) => {
        const x = 236 + idx * 11;
        ctx.fillStyle = bd.on ? bd.col : 'rgba(20, 18, 36, 0.55)';
        ctx.strokeStyle = bd.on ? '#ffffff' : 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 0.8;
        ctx.fillRect(x, byBot - 0.5, 8.5, 7.5);
        ctx.strokeRect(x, byBot - 0.5, 8.5, 7.5);
        ctx.fillStyle = bd.on ? '#141222' : 'rgba(255,255,255,0.45)';
        ctx.font = 'bold 6.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bd.k, x + 4.3, byBot + 3.4);
      });
      // S-N-O-W letter slots
      ['S', 'N', 'O', 'W'].forEach((ch, idx) => {
        const x = 276 + idx * 9;
        ctx.fillStyle = p1.letters[ch] ? '#ffe03b' : 'rgba(255,255,255,0.35)';
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch, x, byBot + 3.2);
      });
    }
  }

  _drawBanner(ctx, title, sub, accent) {
    ctx.fillStyle = 'rgba(14, 18, 38, 0.82)';
    ctx.beginPath();
    ctx.roundRect(54, 92, GAME_WIDTH - 108, 52, 8);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this._setFont(ctx, '900 14px monospace');
    this._drawOutlinedText(ctx, title, GAME_WIDTH / 2, 111, accent, '#141222', 1.2);

    this._setFont(ctx, 'bold 8px monospace');
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sub, GAME_WIDTH / 2, 130);
  }
}
