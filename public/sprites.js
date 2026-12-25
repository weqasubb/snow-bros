// High-craft 2x HD original arcade sprite generator (cached offscreen canvases)
// Closely captures classic 1990 Snow Bros proportions, palettes, silhouettes & charm
// without extracting any copyrighted ROM assets.

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function flipH(src) {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d');
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return c;
}

function makePair(drawFn, w, h) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  return { r: c, l: flipH(c) };
}

function makePairLeft(drawFn, w, h) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  return { l: c, r: flipH(c) };
}

function tintEnraged(src) {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d');
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(255, 32, 32, 0.42)';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

// Helper: clean rounded ellipse with dark arcade outline & cel highlight
function blob(ctx, cx, cy, rx, ry, fill, stroke = '#1a1628', lw = 2) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

// === NICK & TOM (36x40 crisp HD sprites matching reference screenshots!) ===
function drawSnowBro(ctx, pal, pose) {
  const isJump = pose === 'jump';
  const isWalk1 = pose === 'walk1';
  const isWalk2 = pose === 'walk2';
  const isThrow = pose === 'throw';
  const isPush = pose === 'push';

  const lean = isPush ? 2 : isThrow ? 1 : 0;
  const bobY = isWalk1 || isWalk2 ? -1 : isJump ? -2 : 0;

  // Back foot
  const backFootX = isWalk1 ? 11 : isWalk2 ? 15 : isJump ? 11 : 13;
  const backFootY = isJump ? 33 : isWalk1 ? 35 : 34;
  blob(ctx, backFootX, backFootY, 5.2, 3.6, pal.shoeDark, '#181426', 1.8);

  // Back arm
  if (!isThrow && !isPush) {
    blob(ctx, 10 + lean, 23 + bobY, 4.5, 3.2, '#e4eff7', '#181426', 1.6);
  }

  // Front foot
  const frontFootX = isWalk1 ? 24 : isWalk2 ? 20 : isJump ? 25 : 22;
  const frontFootY = isJump ? 32 : isWalk2 ? 35 : 34;
  blob(ctx, frontFootX, frontFootY, 5.4, 3.8, pal.shoe, '#181426', 1.8);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(frontFootX - 2, frontFootY - 2, 4, 2);

  // Round torso overalls
  blob(ctx, 18 + lean, 26 + bobY, 9.5, 8.2, pal.suit, '#181426', 2);
  // Subtle shading on belly edge
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(18 + lean, 26 + bobY, 8.2, 6.9, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = pal.suitDark;
  ctx.fillRect(8 + lean, 28 + bobY, 22, 8);
  // Bib chest patch
  ctx.fillStyle = pal.suitLight;
  ctx.fillRect(14 + lean, 21 + bobY, 10, 8);
  // Pocket outline & brass button
  ctx.fillStyle = pal.suitDark;
  ctx.fillRect(17 + lean, 25 + bobY, 5, 1);
  ctx.fillStyle = '#ffe66d';
  ctx.fillRect(15 + lean, 21 + bobY, 2.2, 2.2);
  ctx.fillRect(22 + lean, 21 + bobY, 2.2, 2.2);
  ctx.restore();

  // Tilted beanie knob cap (classic Nick & Tom signature!)
  ctx.save();
  ctx.translate(14 + lean, 8 + bobY);
  ctx.rotate(-0.45);
  blob(ctx, 0, 0, 4.5, 3.4, pal.hat, '#181426', 1.8);
  ctx.fillStyle = pal.hatLight;
  ctx.fillRect(-2.5, -2, 3.5, 2);
  ctx.restore();

  // Iconic smooth oval egg-shaped snowman head
  blob(ctx, 18.5 + lean, 14.5 + bobY, 9.6, 8.8, '#ffffff', '#181426', 2);
  // Soft pale-blue roundness shading along bottom-left cheek
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(18.5 + lean, 14.5 + bobY, 8.3, 7.6, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#d8eaf6';
  ctx.beginPath();
  ctx.ellipse(14 + lean, 21 + bobY, 10, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Cute round cheek tint
  ctx.fillStyle = 'rgba(255, 145, 175, 0.42)';
  ctx.beginPath();
  ctx.ellipse(14.5 + lean, 16.5 + bobY, 2.2, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Classic tall vertical black oval eyes
  ctx.fillStyle = '#141222';
  ctx.beginPath();
  ctx.ellipse(18.5 + lean, 12.8 + bobY, 1.45, 2.6, 0, 0, Math.PI * 2);
  ctx.ellipse(22.8 + lean, 12.8 + bobY, 1.45, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tiny eye sparkle
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(18 + lean, 11 + bobY, 1.1, 1.1);
  ctx.fillRect(22.3 + lean, 11 + bobY, 1.1, 1.1);

  // Expressive smiling mouth/beak (orange for Nick, green-framed coral for Tom!)
  ctx.beginPath();
  ctx.ellipse(21.4 + lean, 17.6 + bobY, 3.8, 1.9, 0.05, 0, Math.PI * 2);
  ctx.fillStyle = pal.mouth;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#181426';
  ctx.stroke();

  // Front stubby rounded arm
  if (isThrow) {
    blob(ctx, 29, 21 + bobY, 5.5, 3.3, '#ffffff', '#181426', 1.8);
    // Tiny sparkle puff on throwing hand
    ctx.fillStyle = '#a8f0ff';
    ctx.fillRect(32, 17 + bobY, 3, 3);
  } else if (isPush) {
    blob(ctx, 28, 22 + bobY, 5.2, 3.4, '#ffffff', '#181426', 1.8);
  } else if (isJump) {
    blob(ctx, 27, 20 + bobY, 4.4, 3.2, '#ffffff', '#181426', 1.8);
  } else {
    blob(ctx, 13 + lean, 24 + bobY, 4.2, 3.0, '#ffffff', '#181426', 1.6);
    blob(ctx, 24 + lean, 24 + bobY, 4.2, 3.0, '#ffffff', '#181426', 1.6);
  }
}

function drawPortrait(ctx, pal) {
  // Circular white-ring arcade portrait icon matching Screenshot 1 HUD!
  blob(ctx, 14, 14, 12.5, 12.5, '#ffffff', '#181426', 2);
  blob(ctx, 14, 14, 10.5, 10.5, pal.suit, null, 0);
  // Mini tilted cap
  ctx.save();
  ctx.translate(18, 5);
  ctx.rotate(0.45);
  blob(ctx, 0, 0, 3.5, 2.3, pal.hat, '#181426', 1.2);
  ctx.restore();
  // Oval white face
  blob(ctx, 14, 13, 8, 7.6, '#ffffff', '#181426', 1.5);
  // Tall black oval eyes
  ctx.fillStyle = '#141222';
  ctx.beginPath();
  ctx.ellipse(11.6, 12, 1.3, 2.3, 0, 0, Math.PI * 2);
  ctx.ellipse(16.4, 12, 1.3, 2.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Smile
  ctx.beginPath();
  ctx.ellipse(14, 17, 3.2, 1.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = pal.mouth;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#181426';
  ctx.stroke();
}

const NICK_PAL = {
  hat: '#2ea8ff',
  hatLight: '#8ee0ff',
  suit: '#228be6',
  suitLight: '#5ab4ff',
  suitDark: '#1258a8',
  shoe: '#1e90ff',
  shoeDark: '#105ca8',
  mouth: '#ff922b',
};

const TOM_PAL = {
  hat: '#ff6b9d',
  hatLight: '#ffc2d6',
  suit: '#f7673b',
  suitLight: '#ffa07a',
  suitDark: '#c93a1a',
  shoe: '#ff7fa8',
  shoeDark: '#c44572',
  mouth: '#2ecc71',
};

// === ENEMIES (32x32 HD expressive 2-frame sprites!) ===
function drawGoblin(ctx, frame) {
  const bob = frame === 0 ? 0 : -1.5;
  // Curved yellow horns
  ctx.fillStyle = '#ffd166';
  ctx.strokeStyle = '#1a0c18';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(7, 10 + bob); ctx.lineTo(4, 3 + bob); ctx.lineTo(12, 7 + bob); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(25, 10 + bob); ctx.lineTo(28, 3 + bob); ctx.lineTo(20, 7 + bob); ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Legs
  const lx = frame === 0 ? 11 : 9;
  const rx = frame === 0 ? 21 : 23;
  blob(ctx, lx, 28, 4.2, 3.2, '#ffd166', '#1a0c18', 1.6);
  blob(ctx, rx, 28, 4.2, 3.2, '#ffd166', '#1a0c18', 1.6);

  // Round mischievous red demon body
  blob(ctx, 16, 17 + bob, 10.5, 9.8, '#e63946', '#1a0c18', 2);
  // Belly highlight
  blob(ctx, 17, 21 + bob, 6.2, 4.2, '#ff8fa3', null, 0);

  // Arms
  blob(ctx, 6, 18 + bob + frame * 2, 3.6, 2.8, '#d62839', '#1a0c18', 1.5);
  blob(ctx, 26, 18 + bob - frame * 2, 3.6, 2.8, '#d62839', '#1a0c18', 1.5);

  // Big round expressive eyes
  blob(ctx, 13, 13 + bob, 3.4, 3.6, '#ffffff', '#1a0c18', 1.3);
  blob(ctx, 20.5, 13 + bob, 3.4, 3.6, '#ffffff', '#1a0c18', 1.3);
  ctx.fillStyle = '#140c1c';
  ctx.fillRect(13.5, 12 + bob, 2.2, 2.6);
  ctx.fillRect(21, 12 + bob, 2.2, 2.6);

  // Toothy grin
  ctx.fillStyle = '#1a0c18';
  ctx.beginPath();
  ctx.ellipse(17, 19.5 + bob, 5.2, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(14, 18 + bob, 2, 1.8);
  ctx.fillRect(18, 18 + bob, 2, 1.8);
}

function drawDrake(ctx, frame) {
  const bob = frame === 0 ? 0 : -1.5;
  // Yellow spiky crest
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = '#ffd84d';
    ctx.strokeStyle = '#112218';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(9 + i * 5, 8 + bob);
    ctx.lineTo(11.5 + i * 5, 2 + bob);
    ctx.lineTo(14 + i * 5, 8 + bob);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  // Tail
  blob(ctx, 6, 22 + bob, 5, 3, '#1f8a5b', '#112218', 1.6);
  // Legs
  blob(ctx, frame === 0 ? 11 : 10, 28, 4.4, 3.2, '#f4a261', '#112218', 1.6);
  blob(ctx, frame === 0 ? 21 : 22, 28, 4.4, 3.2, '#f4a261', '#112218', 1.6);
  // Green scaly body
  blob(ctx, 16, 18 + bob, 10, 9, '#2a9d8f', '#112218', 2);
  // Cream belly
  blob(ctx, 18.5, 21 + bob, 5.5, 4.5, '#f6e8a4', null, 0);
  // Snout
  blob(ctx, 25, 16 + bob, 5.2, 4.2, '#2a9d8f', '#112218', 1.6);
  ctx.fillStyle = '#ff6b35';
  ctx.fillRect(26, 16.5 + bob, 3, 2);
  // Big eye
  blob(ctx, 19, 12 + bob, 3.6, 3.6, '#ffffff', '#112218', 1.3);
  ctx.fillStyle = '#141222';
  ctx.fillRect(20, 11 + bob, 2.2, 2.8);
}

// Mini-Mogera matching Screenshot 1 bottom-right!
function drawMiniMogera(ctx, frame) {
  const bob = frame === 0 ? 0 : -1.5;
  // Yellow head spikes
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = '#ffe03b';
    ctx.strokeStyle = '#1a1218';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(8 + i * 5, 9 + bob);
    ctx.lineTo(10.5 + i * 5, 3 + bob);
    ctx.lineTo(13 + i * 5, 9 + bob);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  // Red-purple rounded torso & legs (matches Screenshot 1!)
  blob(ctx, 11, 28, 3.6, 3, '#c81d4e', '#1a1218', 1.5);
  blob(ctx, 20, 28, 3.6, 3, '#c81d4e', '#1a1218', 1.5);
  blob(ctx, 14.5, 20 + bob, 8.2, 7.2, '#c81d4e', '#1a1218', 1.8);
  // Tail spike
  blob(ctx, 6, 22 + bob, 3.8, 2.2, '#22b573', '#1a1218', 1.4);
  // Big green lizard head
  blob(ctx, 19.5, 13.5 + bob, 8.6, 7.2, '#22b573', '#1a1218', 1.8);
  // Surprised round eye
  blob(ctx, 22.5, 11.8 + bob, 3.4, 3.4, '#ffffff', '#1a1218', 1.2);
  ctx.fillStyle = '#112218';
  ctx.fillRect(23.2, 11 + bob, 2, 2.3);
  // Tiny fierce grin
  ctx.fillStyle = '#1a1218';
  ctx.fillRect(21, 16.5 + bob, 6, 1.8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(22, 16.5 + bob, 1.5, 1.5);
  ctx.fillRect(24.5, 16.5 + bob, 1.5, 1.5);
}

function drawNinja(ctx, frame) {
  const bob = frame === 0 ? 0 : -2;
  // Flowing crimson headband tails
  ctx.strokeStyle = '#ff3366';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(8, 12 + bob);
  ctx.lineTo(2, frame === 0 ? 15 : 10);
  ctx.stroke();

  blob(ctx, frame === 0 ? 11 : 9, 28, 4, 3, '#ff3366', '#140822', 1.6);
  blob(ctx, frame === 0 ? 21 : 23, 28, 4, 3, '#ff3366', '#140822', 1.6);
  blob(ctx, 16, 18 + bob, 9.8, 9.4, '#5a189a', '#140822', 2);
  // Headband
  ctx.fillStyle = '#ff3366';
  ctx.fillRect(7, 10 + bob, 18, 4);
  // Eye slit
  ctx.fillStyle = '#140822';
  ctx.fillRect(9, 13.5 + bob, 14, 4.8);
  ctx.fillStyle = '#ffe66d';
  ctx.fillRect(11.5, 15 + bob, 3.2, 2.2);
  ctx.fillRect(18.5, 15 + bob, 3.2, 2.2);
}

function drawTornado(ctx, frame) {
  const shift = frame === 0 ? -1.5 : 1.5;
  for (let i = 0; i < 4; i++) {
    const rw = 12 - i * 2.1;
    const ry = 3.6;
    const cy = 11 + i * 5.2;
    const col = i % 2 === 0 ? '#00b4d8' : '#e0fbfc';
    blob(ctx, 16 + (i % 2 === 0 ? shift : -shift), cy, rw, ry, col, '#0b2538', 1.6);
  }
  blob(ctx, 16, 9, 10, 6.2, '#00c6e8', '#0b2538', 1.8);
  blob(ctx, 13.5, 8.5, 2.8, 2.8, '#ffffff', '#0b2538', 1.2);
  blob(ctx, 19.5, 8.5, 2.8, 2.8, '#ffffff', '#0b2538', 1.2);
  ctx.fillStyle = '#0b2538';
  ctx.fillRect(14, 8, 1.8, 1.8);
  ctx.fillRect(20, 8, 1.8, 1.8);
}

function drawBomb(ctx, frame) {
  const bob = frame === 0 ? 0 : -1.2;
  // Fuse & glowing spark
  ctx.strokeStyle = '#d4a373';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(16, 8 + bob);
  ctx.quadraticCurveTo(18, 3 + bob, 22, 5 + bob);
  ctx.stroke();
  blob(ctx, 22, 5 + bob, frame === 0 ? 3.5 : 2.6, frame === 0 ? 3.5 : 2.6, frame === 0 ? '#ffbe0b' : '#ff4d6d', '#fff8c4', 1);

  blob(ctx, 11, 28, 4.2, 3, '#ff9f1c', '#18141c', 1.6);
  blob(ctx, 21, 28, 4.2, 3, '#ff9f1c', '#18141c', 1.6);
  blob(ctx, 16, 18 + bob, 10.5, 10, '#3a3d5c', '#18141c', 2);
  // Metal gloss highlight
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(12, 13 + bob, 3.5, 2.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Angry eyes
  blob(ctx, 13, 17 + bob, 3, 2.8, '#ffd166', '#18141c', 1.2);
  blob(ctx, 20, 17 + bob, 3, 2.8, '#ffd166', '#18141c', 1.2);
  ctx.fillStyle = '#18141c';
  ctx.fillRect(13.5, 16.5 + bob, 2, 2);
  ctx.fillRect(20.5, 16.5 + bob, 2, 2);
}

function drawIceImp(ctx, frame) {
  const bob = frame === 0 ? 0 : -1.5;
  blob(ctx, 7, 9 + bob, 4, 3, '#90e0ef', '#0b182e', 1.5);
  blob(ctx, 25, 9 + bob, 4, 3, '#90e0ef', '#0b182e', 1.5);
  blob(ctx, 11, 28, 4.4, 3.2, '#4cc9f0', '#0b182e', 1.6);
  blob(ctx, 21, 28, 4.4, 3.2, '#4cc9f0', '#0b182e', 1.6);
  blob(ctx, 16, 18 + bob, 11, 10, '#2c74e6', '#0b182e', 2);
  blob(ctx, 16, 21 + bob, 6.2, 4.6, '#90e0ef', null, 0);
  blob(ctx, 13, 13 + bob, 3.2, 3.2, '#ffffff', '#0b182e', 1.2);
  blob(ctx, 20, 13 + bob, 3.2, 3.2, '#ffffff', '#0b182e', 1.2);
  ctx.fillStyle = '#0b182e';
  ctx.fillRect(13.5, 12.2 + bob, 2, 2.4);
  ctx.fillRect(20.5, 12.2 + bob, 2, 2.4);
}

// === ICONIC 1990 BOSSES (Large Detailed HD Pixel Art!) ===

// STAGE 10: MOGERA (Matches BOTH uploaded reference screenshots!)
// Giant green/dark-blue veined muscular reptile with yellow spiked horns,
// sharp white teeth, magenta-purple legs & clenched fists!
function drawMogera(ctx) {
  // Yellow dorsal back spikes (right side since facing left!)
  const spikes = [
    [66, 28, 86, 24, 72, 38],
    [72, 40, 92, 38, 76, 52],
    [72, 54, 90, 56, 74, 66],
    [68, 68, 84, 72, 68, 78],
  ];
  ctx.fillStyle = '#ffd92e';
  ctx.strokeStyle = '#181020';
  ctx.lineWidth = 2;
  for (const [x1, y1, x2, y2, x3, y3] of spikes) {
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // Muscular magenta-purple legs with yellow claws
  blob(ctx, 56, 84, 15, 10, '#8c2863', '#181020', 2.4);
  blob(ctx, 42, 92, 16, 7, '#a83474', '#181020', 2.4);
  blob(ctx, 64, 93, 15, 7, '#752052', '#181020', 2.2);
  ctx.fillStyle = '#ffd92e';
  ctx.fillRect(26, 93, 6, 4);
  ctx.fillRect(50, 95, 5, 4);

  // Dark-blue/green veined muscular hunched torso
  blob(ctx, 58, 56, 24, 27, '#0f3c7a', '#101828', 2.8);
  // Teal-green scale highlights
  for (const [vx, vy, vr] of [[52, 44, 6], [64, 48, 7], [56, 62, 7], [68, 64, 6], [46, 56, 5]]) {
    ctx.fillStyle = '#18a862';
    ctx.beginPath();
    ctx.ellipse(vx, vy, vr, vr * 0.72, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Giant reptilian green head facing left
  blob(ctx, 36, 34, 22, 17, '#1da863', '#101828', 2.8);
  blob(ctx, 22, 39, 13, 9, '#1da863', '#101828', 2.4); // snout

  // Yellow crown horn spikes on head
  const horns = [
    [22, 22, 14, 10, 29, 18],
    [32, 19, 28, 6, 40, 17],
    [43, 18, 44, 6, 52, 19],
    [51, 21, 58, 11, 59, 25],
  ];
  ctx.fillStyle = '#ffd92e';
  ctx.strokeStyle = '#181020';
  ctx.lineWidth = 2;
  for (const [x1, y1, x2, y2, x3, y3] of horns) {
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // Fierce wide toothy grin
  ctx.fillStyle = '#3b1528';
  ctx.beginPath();
  ctx.ellipse(29, 43, 15, 6.2, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#101828';
  ctx.lineWidth = 2;
  ctx.stroke();
  // White sharp teeth
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(18 + i * 6, 38.5);
    ctx.lineTo(21 + i * 6, 44);
    ctx.lineTo(24 + i * 6, 38.5);
    ctx.closePath();
    ctx.fill();
  }

  // Big bright expressive white eye with blue pupil
  blob(ctx, 30, 29, 6.5, 6.2, '#ffffff', '#101828', 2);
  blob(ctx, 28, 29.5, 3.2, 3.6, '#1a3c9e', null, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(26, 27, 2.2, 2.2);

  // Muscular clenched green boxing fists!
  blob(ctx, 42, 62, 12, 9, '#12508a', '#101828', 2.4); // forearm
  blob(ctx, 28, 60, 11, 10, '#22b56e', '#101828', 2.5); // front fist
  blob(ctx, 16, 56, 9, 8.5, '#1ca060', '#101828', 2.3); // back fist
  // Knuckle highlights
  ctx.fillStyle = '#6fe8a6';
  ctx.fillRect(22, 54, 6, 3);
  ctx.fillRect(11, 51, 5, 3);
}

// STAGE 20: GAMAKICHI (Giant pink clam/frog boss with side pods!)
function drawGamakichi(ctx) {
  // Side mechanical cannon pods
  blob(ctx, 14, 48, 11, 10, '#6c7a89', '#141222', 2.4);
  blob(ctx, 74, 48, 11, 10, '#6c7a89', '#141222', 2.4);
  blob(ctx, 12, 50, 5, 5, '#ffd166', '#141222', 1.6);
  blob(ctx, 76, 50, 5, 5, '#ffd166', '#141222', 1.6);

  // Giant rounded pink clam/frog body
  blob(ctx, 44, 46, 29, 28, '#e85d9e', '#1a0c18', 2.8);
  blob(ctx, 44, 54, 22, 16, '#ffb3d1', null, 0);

  // Horns
  ctx.fillStyle = '#ffe03b';
  ctx.strokeStyle = '#1a0c18';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(26, 22); ctx.lineTo(20, 8); ctx.lineTo(34, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(62, 22); ctx.lineTo(68, 8); ctx.lineTo(54, 18); ctx.closePath(); ctx.fill(); ctx.stroke();

  // Wide comical eyes
  blob(ctx, 32, 34, 8, 8, '#ffffff', '#1a0c18', 2);
  blob(ctx, 56, 34, 8, 8, '#ffffff', '#1a0c18', 2);
  blob(ctx, 32, 35, 3.8, 4.2, '#141222', null, 0);
  blob(ctx, 56, 35, 3.8, 4.2, '#141222', null, 0);

  // Gaping dark mouth that drops enemies!
  blob(ctx, 44, 56, 17, 9.5, '#3b0f26', '#1a0c18', 2.2);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(32 + i * 7, 48, 4, 4);
  }
}

// STAGE 30: TO-CHAN & KA-CHAN (Dual wing-flapping bird bosses!)
function drawBirdBoss(ctx, primary, accent) {
  // Flapping wings
  ctx.fillStyle = accent;
  ctx.strokeStyle = '#141222';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(16, 30); ctx.lineTo(2, 12); ctx.lineTo(26, 22); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(52, 30); ctx.lineTo(66, 12); ctx.lineTo(42, 22); ctx.closePath();
  ctx.fill(); ctx.stroke();

  blob(ctx, 34, 34, 20, 18, primary, '#141222', 2.4);
  blob(ctx, 34, 40, 13, 10, '#fff4cc', null, 0);
  // Crest
  blob(ctx, 34, 14, 7, 5, '#ff4d6d', '#141222', 1.8);
  // Eyes
  blob(ctx, 27, 29, 5.5, 5.5, '#ffffff', '#141222', 1.8);
  blob(ctx, 41, 29, 5.5, 5.5, '#ffffff', '#141222', 1.8);
  blob(ctx, 27, 29, 2.5, 3, '#141222', null, 0);
  blob(ctx, 41, 29, 2.5, 3, '#141222', null, 0);
  // Big beak
  ctx.fillStyle = '#ffbe0b';
  ctx.beginPath();
  ctx.moveTo(28, 36); ctx.lineTo(40, 36); ctx.lineTo(34, 46); ctx.closePath();
  ctx.fill(); ctx.stroke();
}

// STAGE 40: BIG NOSE (Dual horned red ogres!)
function drawBigNose(ctx) {
  // Curved horns
  ctx.fillStyle = '#ffe66d';
  ctx.strokeStyle = '#1a0c14';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(16, 18); ctx.lineTo(10, 4); ctx.lineTo(26, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(56, 18); ctx.lineTo(62, 4); ctx.lineTo(46, 14); ctx.closePath(); ctx.fill(); ctx.stroke();

  // Legs
  blob(ctx, 24, 68, 9, 6, '#7a1c1c', '#1a0c14', 2.2);
  blob(ctx, 48, 68, 9, 6, '#7a1c1c', '#1a0c14', 2.2);
  // Big body
  blob(ctx, 36, 40, 25, 24, '#d64545', '#1a0c14', 2.6);
  // Fierce eyes
  blob(ctx, 25, 29, 6.2, 5.8, '#ffffff', '#1a0c14', 1.8);
  blob(ctx, 47, 29, 6.2, 5.8, '#ffffff', '#1a0c14', 1.8);
  ctx.fillStyle = '#1a0c14';
  ctx.fillRect(25, 27, 4, 4);
  ctx.fillRect(45, 27, 4, 4);
  // MASSIVE OGRE NOSE (signature feature!)
  blob(ctx, 36, 40, 10, 8.5, '#ff8fa3', '#1a0c14', 2.2);
  ctx.fillStyle = '#a4133c';
  ctx.fillRect(31, 41, 3, 3);
  ctx.fillRect(38, 41, 3, 3);
  // Fanged mouth
  blob(ctx, 36, 54, 13, 4.5, '#2b0b12', '#1a0c14', 1.8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(28, 50, 4, 5);
  ctx.fillRect(40, 50, 4, 5);
}

// STAGE 50: ROCK BUBBLES (Ancient weathered stone guardian head!)
function drawRockBubble(ctx) {
  // Cracked stone block silhouette
  ctx.fillStyle = '#5c6b78';
  ctx.strokeStyle = '#151b24';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(10, 6, 52, 74, 10);
  ctx.fill(); ctx.stroke();

  // Inner carved face panel
  ctx.fillStyle = '#7c8d9e';
  ctx.fillRect(16, 12, 40, 62);
  ctx.fillStyle = '#9db0c4';
  ctx.fillRect(16, 12, 40, 5);

  // Heavy brow
  ctx.fillStyle = '#3e4a56';
  ctx.fillRect(14, 24, 44, 6);

  // Glowing cyan stone eyes
  blob(ctx, 27, 36, 6.2, 5.2, '#72efdd', '#151b24', 1.8);
  blob(ctx, 45, 36, 6.2, 5.2, '#72efdd', '#151b24', 1.8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(25, 34, 3, 2);
  ctx.fillRect(43, 34, 3, 2);

  // Open bubble-spitting circular mouth
  blob(ctx, 36, 58, 12, 10, '#1e2733', '#151b24', 2.4);
  blob(ctx, 36, 58, 7, 5.8, '#4cc9f0', null, 0);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(33.5, 55.5, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

// === EVIL PUMPKIN (Authentic anti-stall timer!) ===
function drawEvilPumpkin(ctx) {
  // Green stem
  ctx.fillStyle = '#2d6a4f';
  ctx.strokeStyle = '#140c06';
  ctx.lineWidth = 1.6;
  ctx.fillRect(16, 2, 6, 7);
  ctx.strokeRect(16, 2, 6, 7);
  // Ribbed orange pumpkin head
  blob(ctx, 19, 20, 14, 12, '#ff6d00', '#1e0c02', 2.2);
  blob(ctx, 12, 20, 6.5, 11, '#f48c06', '#1e0c02', 1.4);
  blob(ctx, 26, 20, 6.5, 11, '#f48c06', '#1e0c02', 1.4);
  blob(ctx, 19, 20, 6.8, 11.5, '#ff9100', '#1e0c02', 1.2);
  // Carved glowing evil yellow eyes
  ctx.fillStyle = '#fff176';
  ctx.beginPath(); ctx.moveTo(10, 17); ctx.lineTo(17, 15); ctx.lineTo(15, 21); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(28, 17); ctx.lineTo(21, 15); ctx.lineTo(23, 21); ctx.closePath(); ctx.fill();
  // Jagged cackling grin
  ctx.beginPath();
  ctx.moveTo(9, 24); ctx.lineTo(13, 28); ctx.lineTo(16, 25);
  ctx.lineTo(19, 28); ctx.lineTo(22, 25); ctx.lineTo(25, 28);
  ctx.lineTo(29, 24); ctx.lineTo(24, 26); ctx.lineTo(14, 26);
  ctx.closePath();
  ctx.fill();
}

// === DETAILED SUSHI, POTION & ARCADE PICKUPS (28x24 HD!) ===
function makeItem(drawFn, w = 28, h = 24) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  return c;
}

function drawPotionBottle(ctx, color, dark) {
  // Cork stopper
  ctx.fillStyle = '#b08968';
  ctx.strokeStyle = '#181426';
  ctx.lineWidth = 1.6;
  ctx.fillRect(10, 1, 8, 4);
  ctx.strokeRect(10, 1, 8, 4);
  // Clear glass bottle neck & body (matches Screenshot 1!)
  ctx.fillStyle = '#e8f6ff';
  ctx.beginPath();
  ctx.roundRect(7, 5, 14, 17, 3);
  ctx.fill(); ctx.stroke();
  // Colored liquid fill
  ctx.fillStyle = color;
  ctx.fillRect(9, 10, 10, 10);
  ctx.fillStyle = dark;
  ctx.fillRect(9, 16, 10, 4);
  // Vertical glass reflection
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(10, 7, 2.5, 11);
}

function drawSushiSalmon(ctx) {
  blob(ctx, 14, 17, 10, 5.2, '#ffffff', '#181426', 1.8);
  ctx.fillStyle = '#ff6b35';
  ctx.strokeStyle = '#181426';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(14, 12, 11.5, 5.2, -0.05, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  // White salmon fat stripes
  ctx.strokeStyle = '#ffe0d1';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(6 + i * 4.5, 15);
    ctx.lineTo(10 + i * 4.5, 8);
    ctx.stroke();
  }
}

function drawSushiShrimp(ctx) {
  blob(ctx, 14, 17, 9.5, 5, '#ffffff', '#181426', 1.8);
  blob(ctx, 13, 12, 10.5, 4.8, '#ff7f51', '#181426', 1.8);
  // Tail fan
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.moveTo(22, 12); ctx.lineTo(27, 8); ctx.lineTo(27, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#ffe5d9';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(8, 10); ctx.lineTo(9, 14); ctx.moveTo(13, 9); ctx.lineTo(14, 14); ctx.stroke();
}

function drawSushiTamago(ctx) {
  blob(ctx, 14, 17, 9.5, 5, '#ffffff', '#181426', 1.8);
  ctx.fillStyle = '#ffd166';
  ctx.strokeStyle = '#181426';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(5, 8, 18, 7, 2);
  ctx.fill(); ctx.stroke();
  // Black nori band
  ctx.fillStyle = '#1e2820';
  ctx.fillRect(11, 7.5, 6, 14);
}

function drawSushiIkura(ctx) {
  ctx.fillStyle = '#1c2b22';
  ctx.strokeStyle = '#12151a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(5, 7, 18, 14, 4);
  ctx.fill(); ctx.stroke();
  // Gleaming red-orange salmon roe pearls!
  for (let i = 0; i < 10; i++) {
    const rx = 8 + (i % 5) * 3.1;
    const ry = 8 + Math.floor(i / 5) * 3;
    ctx.fillStyle = '#ff4d24';
    ctx.beginPath(); ctx.arc(rx, ry, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffde8a';
    ctx.fillRect(rx - 0.8, ry - 0.8, 1, 1);
  }
}

function drawSushiMaki(ctx) {
  for (const [cx, cy] of [[8, 16], [19, 16], [13.5, 11]]) {
    blob(ctx, cx, cy, 5.5, 4.6, '#1c2b22', '#12151a', 1.5);
    blob(ctx, cx, cy, 3.8, 3.0, '#ffffff', null, 0);
    blob(ctx, cx, cy, 1.8, 1.4, cx === 8 ? '#e63946' : '#52b788', null, 0);
  }
}

function drawSushiTemaki(ctx) {
  ctx.fillStyle = '#1e2d24';
  ctx.strokeStyle = '#12151a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(4, 18); ctx.lineTo(18, 6); ctx.lineTo(24, 18); ctx.closePath();
  ctx.fill(); ctx.stroke();
  blob(ctx, 18, 9, 4.8, 3.6, '#ffffff', '#12151a', 1.2);
  ctx.fillStyle = '#ff6b35';
  ctx.fillRect(15, 7, 3, 3);
  ctx.fillStyle = '#52b788';
  ctx.fillRect(19, 8, 3, 3);
}

function drawOnigiri(ctx) {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#181426';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(14, 5); ctx.lineTo(24, 21); ctx.lineTo(4, 21); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1d2b24';
  ctx.fillRect(10, 14, 8, 7);
}

let cache = null;

export function getSprites() {
  if (cache) return cache;

  const makePlayer = (pal) => ({
    idle: makePair((ctx) => drawSnowBro(ctx, pal, 'idle'), 36, 40),
    walk1: makePair((ctx) => drawSnowBro(ctx, pal, 'walk1'), 36, 40),
    walk2: makePair((ctx) => drawSnowBro(ctx, pal, 'walk2'), 36, 40),
    jump: makePair((ctx) => drawSnowBro(ctx, pal, 'jump'), 36, 40),
    throw: makePair((ctx) => drawSnowBro(ctx, pal, 'throw'), 36, 40),
    push: makePair((ctx) => drawSnowBro(ctx, pal, 'push'), 36, 40),
    portrait: (() => {
      const c = makeCanvas(28, 28);
      drawPortrait(c.getContext('2d'), pal);
      return c;
    })(),
  });

  const makeEnemySet = (drawFn) => {
    const f1 = makePair((ctx) => drawFn(ctx, 0), 32, 32);
    const f2 = makePair((ctx) => drawFn(ctx, 1), 32, 32);
    return {
      f1,
      f2,
      e1: { r: tintEnraged(f1.r), l: tintEnraged(f1.l) },
      e2: { r: tintEnraged(f2.r), l: tintEnraged(f2.l) },
    };
  };

  const makeLetter = (letter) =>
    makeItem((ctx) => {
      ctx.fillStyle = '#ffbe0b';
      ctx.strokeStyle = '#141b33';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(3, 2, 22, 20, 4);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff5c2';
      ctx.fillRect(6, 4, 16, 3);
      ctx.fillStyle = '#141b33';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, 14, 13);
    });

  cache = {
    players: [makePlayer(NICK_PAL), makePlayer(TOM_PAL)],
    enemies: {
      goblin: makeEnemySet(drawGoblin),
      drake: makeEnemySet(drawDrake),
      mini_mogera: makeEnemySet(drawMiniMogera),
      ninja: makeEnemySet(drawNinja),
      tornado: makeEnemySet(drawTornado),
      bomb: makeEnemySet(drawBomb),
      iceimp: makeEnemySet(drawIceImp),
    },
    bosses: {
      mogera: makePairLeft(drawMogera, 96, 102),
      gamakichi: makePair(drawGamakichi, 88, 86),
      tochan: makePair((ctx) => drawBirdBoss(ctx, '#00b4d8', '#ffd166'), 68, 64),
      kachan: makePair((ctx) => drawBirdBoss(ctx, '#e85d9e', '#ffe03b'), 68, 64),
      bignose: makePair(drawBigNose, 72, 76),
      rock_bubbles: makePair(drawRockBubble, 72, 86),
    },
    evilPumpkin: makeItem(drawEvilPumpkin, 38, 36),
    items: {
      potion_red: makeItem((ctx) => drawPotionBottle(ctx, '#ff3355', '#b8112d')),
      potion_blue: makeItem((ctx) => drawPotionBottle(ctx, '#1ab6ff', '#0068b8')),
      potion_yellow: makeItem((ctx) => drawPotionBottle(ctx, '#ffd12e', '#d98a00')),
      potion_green: makeItem((ctx) => drawPotionBottle(ctx, '#38d375', '#15803d')),
      coin: makeItem((ctx) => {
        blob(ctx, 14, 12, 9, 9, '#ffd166', '#2b1b04', 2);
        blob(ctx, 14, 12, 5.5, 5.5, '#f59e0b', null, 0);
        ctx.fillStyle = '#fff9d6';
        ctx.fillRect(10, 6, 3, 4);
      }),
      onigiri: makeItem(drawOnigiri),
      sushi_salmon: makeItem(drawSushiSalmon),
      sushi_shrimp: makeItem(drawSushiShrimp),
      sushi_tamago: makeItem(drawSushiTamago),
      sushi_ikura: makeItem(drawSushiIkura),
      sushi_maki: makeItem(drawSushiMaki),
      sushi_temaki: makeItem(drawSushiTemaki),
      money_bag: makeItem((ctx) => {
        blob(ctx, 14, 14, 9.5, 8.5, '#ffd166', '#241705', 2);
        ctx.fillStyle = '#e63946';
        ctx.fillRect(9, 6, 10, 2.5);
        ctx.fillStyle = '#8a5200';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 14, 15);
      }),
      heart: makeItem((ctx) => {
        ctx.fillStyle = '#ff3366';
        ctx.strokeStyle = '#240814';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(14, 21);
        ctx.bezierCurveTo(3, 14, 3, 4, 10, 4);
        ctx.bezierCurveTo(13, 4, 14, 7, 14, 8);
        ctx.bezierCurveTo(14, 7, 15, 4, 18, 4);
        ctx.bezierCurveTo(25, 4, 25, 14, 14, 21);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffc2d1';
        ctx.fillRect(8, 7, 3, 3);
      }),
      letter_S: makeLetter('S'),
      letter_N: makeLetter('N'),
      letter_O: makeLetter('O'),
      letter_W: makeLetter('W'),
    },
  };

  return cache;
}
