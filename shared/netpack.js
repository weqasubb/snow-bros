// Compact wire-protocol packer/unpacker for low-latency Snow Bros online multiplayer
// Reduces snapshot JSON size by ~65-75% and input packets by ~85% vs verbose JSON objects.

export const INPUT_BITS = {
  LEFT: 1,
  RIGHT: 2,
  UP: 4,
  DOWN: 8,
  JUMP: 16,
  ATTACK: 32,
};

export function encodeInput(inp) {
  let m = 0;
  if (inp.left) m |= INPUT_BITS.LEFT;
  if (inp.right) m |= INPUT_BITS.RIGHT;
  if (inp.up) m |= INPUT_BITS.UP;
  if (inp.down) m |= INPUT_BITS.DOWN;
  if (inp.jump) m |= INPUT_BITS.JUMP;
  if (inp.attack) m |= INPUT_BITS.ATTACK;
  return m;
}

export function decodeInput(m) {
  const v = m | 0;
  return {
    left: Boolean(v & INPUT_BITS.LEFT),
    right: Boolean(v & INPUT_BITS.RIGHT),
    up: Boolean(v & INPUT_BITS.UP),
    down: Boolean(v & INPUT_BITS.DOWN),
    jump: Boolean(v & INPUT_BITS.JUMP),
    attack: Boolean(v & INPUT_BITS.ATTACK),
  };
}

const PHASE_LIST = ['playing', 'stage_intro', 'stage_clear', 'gameover', 'victory'];
const PHASE_MAP = { playing: 0, stage_intro: 1, stage_clear: 2, gameover: 3, victory: 4 };

// Player flags bitmask
const PF_GROUNDED = 1;
const PF_ALIVE = 2;
const PF_RED = 4;
const PF_BLUE = 8;
const PF_YELLOW = 16;
const PF_GREEN = 32;
const PF_TRAPPED = 64;
const PF_DISC = 128;
const PF_LET_S = 256;
const PF_LET_N = 512;
const PF_LET_O = 1024;
const PF_LET_W = 2048;

export function packSnapshot(snap) {
  const players = snap.players.map((p) => {
    let f = 0;
    if (p.grounded) f |= PF_GROUNDED;
    if (p.alive) f |= PF_ALIVE;
    if (p.red) f |= PF_RED;
    if (p.blue) f |= PF_BLUE;
    if (p.yellow) f |= PF_YELLOW;
    if (p.green) f |= PF_GREEN;
    if (p.trapped) f |= PF_TRAPPED;
    if (p.disconnected) f |= PF_DISC;
    if (p.letters) {
      if (p.letters.S) f |= PF_LET_S;
      if (p.letters.N) f |= PF_LET_N;
      if (p.letters.O) f |= PF_LET_O;
      if (p.letters.W) f |= PF_LET_W;
    }
    return [
      p.id,
      p.name,
      p.x,
      p.y,
      p.dir,
      p.lives,
      p.score,
      p.invuln,
      p.throwAnim,
      p.pushAnim,
      p.walkPhase,
      f,
    ];
  });

  const enemies = snap.enemies.map((e) => [
    e.id,
    e.type,
    e.x,
    e.y,
    e.dir,
    e.coat,
    e.hpCoat,
    (e.thawing ? 1 : 0) | (e.enraged ? 2 : 0),
    e.anim,
  ]);

  const snowballs = snap.snowballs.map((s) => [
    s.id,
    s.x,
    s.y,
    s.r,
    s.dir,
    (s.rolling ? 1 : 0) | (s.thawing ? 2 : 0),
    s.rollAngle,
    s.kills,
    s.shake,
  ]);

  const shots = snap.shots.map((s) => [
    s.id,
    s.x,
    s.y,
    s.r,
    s.dir,
    (s.isPower ? 1 : 0) | (s.isLong ? 2 : 0),
  ]);

  const hazards = snap.hazards.map((h) => [h.id, h.kind, h.x, h.y, h.r]);
  const items = snap.items.map((it) => [it.id, it.type, it.x, it.y, it.blinking ? 1 : 0, it.anim]);
  const kickRings = snap.kickRings.length ? snap.kickRings.map((kr) => [kr.x, kr.y, kr.t]) : 0;
  const popups = snap.popups.length
    ? snap.popups.map((p) => [p.x, p.y, p.text, p.color, p.life, p.big ? 1 : 0])
    : 0;
  const bosses = snap.bosses.length
    ? snap.bosses.map((b) => [b.bossId, b.twinIdx, b.name, b.x, b.y, b.w, b.h, b.dir, b.hp, b.maxHp, b.hurtFlash, b.anim])
    : 0;
  const pumpkin = snap.evilPumpkin
    ? [snap.evilPumpkin.x, snap.evilPumpkin.y, snap.evilPumpkin.stun, snap.evilPumpkin.anim]
    : 0;

  return [
    PHASE_MAP[snap.phase] ?? 0,
    snap.stageNum,
    snap.highScore,
    snap.credits ?? 5,
    snap.time,
    snap.spikedCeiling ? 1 : 0,
    players,
    enemies,
    snowballs,
    shots,
    hazards,
    items,
    kickRings,
    popups,
    bosses,
    pumpkin,
  ];
}

export function unpackSnapshot(d) {
  const players = d[6].map((p) => {
    const f = p[11];
    return {
      id: p[0],
      name: p[1],
      x: p[2],
      y: p[3],
      dir: p[4],
      lives: p[5],
      score: p[6],
      invuln: p[7],
      throwAnim: p[8],
      pushAnim: p[9],
      walkPhase: p[10],
      grounded: Boolean(f & PF_GROUNDED),
      alive: Boolean(f & PF_ALIVE),
      red: Boolean(f & PF_RED),
      blue: Boolean(f & PF_BLUE),
      yellow: Boolean(f & PF_YELLOW),
      green: Boolean(f & PF_GREEN),
      trapped: Boolean(f & PF_TRAPPED),
      disconnected: Boolean(f & PF_DISC),
      letters: {
        S: Boolean(f & PF_LET_S),
        N: Boolean(f & PF_LET_N),
        O: Boolean(f & PF_LET_O),
        W: Boolean(f & PF_LET_W),
      },
    };
  });

  const enemies = d[7].map((e) => ({
    id: e[0],
    type: e[1],
    x: e[2],
    y: e[3],
    dir: e[4],
    coat: e[5],
    hpCoat: e[6],
    thawing: Boolean(e[7] & 1),
    enraged: Boolean(e[7] & 2),
    anim: e[8],
  }));

  const snowballs = d[8].map((s) => ({
    id: s[0],
    x: s[1],
    y: s[2],
    r: s[3],
    dir: s[4],
    rolling: Boolean(s[5] & 1),
    thawing: Boolean(s[5] & 2),
    rollAngle: s[6],
    kills: s[7],
    shake: s[8],
  }));

  const shots = d[9].map((s) => ({
    id: s[0],
    x: s[1],
    y: s[2],
    r: s[3],
    dir: s[4],
    isPower: Boolean(s[5] & 1),
    isLong: Boolean(s[5] & 2),
  }));

  const hazards = d[10].map((h) => ({ id: h[0], kind: h[1], x: h[2], y: h[3], r: h[4] }));
  const items = d[11].map((it) => ({
    id: it[0],
    type: it[1],
    x: it[2],
    y: it[3],
    blinking: Boolean(it[4]),
    anim: it[5],
  }));
  const kickRings = d[12] ? d[12].map((kr) => ({ x: kr[0], y: kr[1], t: kr[2] })) : [];
  const popups = d[13]
    ? d[13].map((p) => ({ x: p[0], y: p[1], text: p[2], color: p[3], life: p[4], big: Boolean(p[5]) }))
    : [];
  const bosses = d[14]
    ? d[14].map((b) => ({
        bossId: b[0],
        twinIdx: b[1],
        name: b[2],
        x: b[3],
        y: b[4],
        w: b[5],
        h: b[6],
        dir: b[7],
        hp: b[8],
        maxHp: b[9],
        hurtFlash: b[10],
        anim: b[11],
      }))
    : [];

  let boss = null;
  if (bosses.length > 0) {
    let hp = 0;
    let maxHp = 0;
    for (let i = 0; i < bosses.length; i++) {
      hp += Math.max(0, bosses[i].hp);
      maxHp += bosses[i].maxHp;
    }
    const b0 = bosses[0];
    boss = {
      bossId: b0.bossId,
      name: b0.name,
      hp,
      maxHp,
      x: b0.x,
      y: b0.y,
      w: b0.w,
      h: b0.h,
      dir: b0.dir,
      hurtFlash: b0.hurtFlash,
      anim: b0.anim,
    };
  }

  const ep = d[15];
  const evilPumpkin = ep ? { x: ep[0], y: ep[1], stun: ep[2], anim: ep[3] } : null;

  return {
    phase: PHASE_LIST[d[0]] || 'playing',
    stageNum: d[1],
    highScore: d[2],
    credits: d[3],
    shake: 0,
    time: d[4],
    spikedCeiling: Boolean(d[5]),
    players,
    enemies,
    snowballs,
    shots,
    hazards,
    items,
    kickRings,
    popups,
    bosses,
    boss,
    evilPumpkin,
  };
}
