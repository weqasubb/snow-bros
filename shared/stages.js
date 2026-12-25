// 50 hand-crafted Snow Bros arcade floors across 5 worlds
// Arena coordinate grid:
//   cols: 0..19 (x = 8 + col * 16, width up to 19 cols = 304px)
//   y: ARENA_TOP (28) .. ARENA_BOTTOM (230)
// Normal jump reach is ~46px, so climbable vertical steps are 32..36px.
// Floor 10 boss arena directly reproduces the iconic right-side elevated Mogera
// ledge and 3 staggered left-side zigzag snow ledges from the reference screenshots!

import { ARENA_LEFT, ARENA_RIGHT, ARENA_TOP, ARENA_BOTTOM, TILE_SIZE, BOSS_SPECS, TOTAL_STAGES } from './constants.js';

function plat(colStart, colEnd, row, solid = false) {
  return {
    x: ARENA_LEFT + colStart * TILE_SIZE,
    y: ARENA_TOP + row * TILE_SIZE,
    w: (colEnd - colStart) * TILE_SIZE,
    h: 10,
    oneWay: !solid,
    row,
  };
}

function platY(colStart, colEnd, yPx, h = 10, solid = false) {
  return {
    x: ARENA_LEFT + colStart * TILE_SIZE,
    y: yPx,
    w: (colEnd - colStart) * TILE_SIZE,
    h,
    oneWay: !solid,
    row: Math.round((yPx - ARENA_TOP) / TILE_SIZE),
  };
}

function wall(col, rowStart, rowEnd) {
  return {
    x: ARENA_LEFT + col * TILE_SIZE + 2,
    y: ARENA_TOP + rowStart * TILE_SIZE,
    w: TILE_SIZE - 4,
    h: (rowEnd - rowStart) * TILE_SIZE,
    isWall: true,
  };
}

function enemy(type, col, yOrRow, dir = 1, rawY = false) {
  return {
    type,
    x: ARENA_LEFT + (col + 0.5) * TILE_SIZE,
    y: rawY ? yOrRow - 1 : ARENA_TOP + yOrRow * TILE_SIZE - 1,
    dir,
  };
}

function buildStagePlatforms(stageNum) {
  // === ICONIC STAGE 10: MOGERA BOSS ARENA (Matches Reference Screenshots!) ===
  // 3 staggered zigzag ledges descending from top-left toward bottom,
  // plus elevated right-side solid platform where Mogera stands and jumps!
  if (stageNum === 10) {
    return [
      platY(0, 7.5, 92, 11),     // Upper-left ledge
      platY(3.5, 11, 126, 11),   // Upper-mid ledge (Nick kicks snowballs here!)
      platY(0, 8.5, 160, 11),    // Lower-left ledge (Tom / sushi ledge)
      platY(3.5, 10.5, 194, 11), // Bottom stepping ledge
      platY(13.2, 19, 146, 14, true), // Elevated right-side boss ledge for Mogera!
    ];
  }

  // === STAGE 20: GAMAKICHI BOSS ARENA ===
  if (stageNum === 20) {
    return [
      platY(5, 14, 92, 11),
      platY(0, 5.5, 126, 11), platY(13.5, 19, 126, 11),
      platY(3.5, 15.5, 160, 11),
      platY(0, 4.5, 194, 11), platY(14.5, 19, 194, 11),
    ];
  }

  // === STAGE 30: TO-CHAN & KA-CHAN DUAL BIRD ARENA ===
  if (stageNum === 30) {
    return [
      platY(1.5, 6.5, 92, 11), platY(12.5, 17.5, 92, 11),
      platY(5.5, 13.5, 126, 11),
      platY(0, 5.5, 160, 11), platY(13.5, 19, 160, 11),
      platY(3, 8, 194, 11), platY(11, 16, 194, 11),
    ];
  }

  // === STAGE 40: BIG NOSE DUAL OGRE ARENA ===
  if (stageNum === 40) {
    return [
      platY(6, 13, 92, 11),
      platY(0, 6.5, 126, 11), platY(12.5, 19, 126, 11),
      platY(3, 9, 160, 11), platY(10, 16, 160, 11),
      platY(0, 5, 194, 11), platY(14, 19, 194, 11),
    ];
  }

  // === STAGE 50: ROCK BUBBLES FINAL ARENA (Spiked ceiling!) ===
  if (stageNum === 50) {
    return [
      platY(0, 4.2, 130, 12, true),    // Left statue perch
      platY(14.8, 19, 130, 12, true),  // Right statue perch
      platY(5.5, 13.5, 124, 10),       // Center aerial ledge
      platY(3.5, 15.5, 160, 10),       // Wide lower-center ledge
      platY(0, 5, 194, 10), platY(14, 19, 194, 10),
    ];
  }

  const layouts = {
    // === WORLD 1: FROST CASTLE (1..9) ===
    1: () => [
      plat(2, 17, 10.6),
      plat(0, 7, 8.5), plat(12, 19, 8.5),
      plat(4, 15, 6.4),
      plat(0, 6, 4.3), plat(13, 19, 4.3),
      plat(5, 14, 2.3),
    ],
    2: () => [
      plat(0, 6, 10.6), plat(13, 19, 10.6),
      plat(3, 16, 8.5),
      plat(0, 5, 6.4), plat(7, 12, 6.4), plat(14, 19, 6.4),
      plat(2, 8, 4.3), plat(11, 17, 4.3),
      plat(5, 14, 2.3),
    ],
    3: () => [
      plat(3, 16, 10.6),
      plat(0, 5, 8.5), plat(7, 12, 8.5), plat(14, 19, 8.5),
      plat(2, 17, 6.4),
      plat(0, 7, 4.3), plat(12, 19, 4.3),
      plat(4, 8, 2.3), plat(11, 15, 2.3),
    ],
    4: () => [
      plat(0, 5, 10.6), plat(7, 12, 10.6), plat(14, 19, 10.6),
      plat(2, 9, 8.5), plat(10, 17, 8.5),
      plat(0, 6, 6.4), plat(13, 19, 6.4),
      plat(3, 16, 4.3),
      plat(0, 4, 2.3), plat(7, 12, 2.3), plat(15, 19, 2.3),
    ],
    5: () => [
      plat(1, 8, 10.6), plat(11, 18, 10.6),
      plat(4, 15, 8.5),
      plat(0, 4, 6.4), plat(6, 13, 6.4), plat(15, 19, 6.4),
      plat(2, 7, 4.3), plat(12, 17, 4.3),
      plat(5, 14, 2.3),
      wall(9, 6.4, 8.5),
    ],
    6: () => [
      plat(0, 4, 10.6), plat(6, 13, 10.6), plat(15, 19, 10.6),
      plat(2, 7, 8.5), plat(12, 17, 8.5),
      plat(0, 9, 6.4), plat(10, 19, 6.4),
      plat(4, 15, 4.3),
      plat(1, 6, 2.3), plat(13, 18, 2.3),
    ],
    7: () => [
      plat(2, 10, 10.6), plat(12, 19, 10.6),
      plat(0, 7, 8.5), plat(9, 17, 8.5),
      plat(3, 15, 6.4),
      plat(0, 5, 4.3), plat(7, 12, 4.3), plat(14, 19, 4.3),
      plat(2, 9, 2.3), plat(10, 17, 2.3),
    ],
    8: () => [
      plat(0, 5, 10.6), plat(14, 19, 10.6),
      plat(4, 15, 8.5),
      plat(0, 5, 6.4), plat(14, 19, 6.4),
      plat(4, 15, 4.3),
      plat(0, 5, 2.3), plat(7, 12, 2.3), plat(14, 19, 2.3),
      wall(9, 4.3, 6.4),
    ],
    9: () => [
      plat(2, 6, 10.6), plat(13, 17, 10.6),
      plat(0, 8, 8.5), plat(11, 19, 8.5),
      plat(3, 16, 6.4),
      plat(0, 5, 4.3), plat(14, 19, 4.3),
      plat(2, 9, 2.3), plat(10, 17, 2.3),
      wall(6, 6.4, 8.5), wall(12, 6.4, 8.5),
    ],

    // === WORLD 2: SKY CITADEL (11..19) ===
    11: () => [
      plat(0, 8, 10.6), plat(11, 19, 10.6),
      plat(3, 7, 8.5), plat(12, 16, 8.5),
      plat(0, 5, 6.4), plat(7, 12, 6.4), plat(14, 19, 6.4),
      plat(2, 9, 4.3), plat(10, 17, 4.3),
      plat(5, 14, 2.3),
    ],
    12: () => [
      plat(2, 17, 10.6),
      plat(0, 6, 8.5), plat(8, 11, 8.5), plat(13, 19, 8.5),
      plat(2, 7, 6.4), plat(12, 17, 6.4),
      plat(0, 5, 4.3), plat(7, 12, 4.3), plat(14, 19, 4.3),
      plat(3, 16, 2.3),
    ],
    13: () => [
      plat(0, 4, 10.6), plat(6, 13, 10.6), plat(15, 19, 10.6),
      plat(0, 8, 8.5), plat(11, 19, 8.5),
      plat(3, 16, 6.4),
      plat(0, 4, 4.3), plat(6, 13, 4.3), plat(15, 19, 4.3),
      plat(2, 7, 2.3), plat(12, 17, 2.3),
    ],
    14: () => [
      plat(1, 5, 10.6), plat(7, 12, 10.6), plat(14, 18, 10.6),
      plat(3, 8, 8.5), plat(11, 16, 8.5),
      plat(0, 6, 6.4), plat(13, 19, 6.4),
      plat(4, 15, 4.3),
      plat(0, 5, 2.3), plat(14, 19, 2.3),
      wall(4, 4.3, 6.4), wall(14, 4.3, 6.4),
    ],
    15: () => [
      plat(0, 7, 10.6), plat(12, 19, 10.6),
      plat(5, 14, 8.5),
      plat(0, 4, 6.4), plat(6, 13, 6.4), plat(15, 19, 6.4),
      plat(3, 8, 4.3), plat(11, 16, 4.3),
      plat(0, 6, 2.3), plat(13, 19, 2.3),
    ],
    16: () => [
      plat(3, 9, 10.6), plat(10, 16, 10.6),
      plat(0, 5, 8.5), plat(7, 12, 8.5), plat(14, 19, 8.5),
      plat(2, 6, 6.4), plat(13, 17, 6.4),
      plat(0, 9, 4.3), plat(10, 19, 4.3),
      plat(4, 15, 2.3),
    ],
    17: () => [
      plat(0, 5, 10.6), plat(7, 12, 10.6), plat(14, 19, 10.6),
      plat(1, 6, 8.5), plat(13, 18, 8.5),
      plat(4, 15, 6.4),
      plat(0, 4, 4.3), plat(7, 12, 4.3), plat(15, 19, 4.3),
      plat(3, 8, 2.3), plat(11, 16, 2.3),
      wall(9, 6.4, 8.5),
    ],
    18: () => [
      plat(2, 17, 10.6),
      plat(0, 4, 8.5), plat(6, 13, 8.5), plat(15, 19, 8.5),
      plat(0, 5, 6.4), plat(7, 12, 6.4), plat(14, 19, 6.4),
      plat(2, 8, 4.3), plat(11, 17, 4.3),
      plat(5, 14, 2.3),
    ],
    19: () => [
      plat(0, 6, 10.6), plat(13, 19, 10.6),
      plat(2, 8, 8.5), plat(11, 17, 8.5),
      plat(5, 14, 6.4),
      plat(0, 6, 4.3), plat(13, 19, 4.3),
      plat(3, 16, 2.3),
      wall(6, 8.5, 10.6), wall(12, 8.5, 10.6),
    ],

    // === WORLD 3: DUNGEON KEEP (21..29) ===
    21: () => [
      plat(0, 4, 10.6), plat(7, 12, 10.6), plat(15, 19, 10.6),
      plat(2, 6, 8.5), plat(13, 17, 8.5),
      plat(5, 14, 6.4),
      plat(0, 4, 4.3), plat(15, 19, 4.3),
      plat(3, 8, 2.3), plat(11, 16, 2.3),
    ],
    22: () => [
      plat(3, 16, 10.6),
      plat(0, 5, 8.5), plat(14, 19, 8.5),
      plat(3, 7, 6.4), plat(12, 16, 6.4),
      plat(0, 5, 4.3), plat(7, 12, 4.3), plat(14, 19, 4.3),
      plat(2, 6, 2.3), plat(13, 17, 2.3),
    ],
    23: () => [
      plat(0, 6, 10.6), plat(13, 19, 10.6),
      plat(5, 14, 8.5),
      plat(0, 6, 6.4), plat(13, 19, 6.4),
      plat(5, 14, 4.3),
      plat(0, 6, 2.3), plat(13, 19, 2.3),
    ],
    24: () => [
      plat(1, 7, 10.6), plat(12, 18, 10.6),
      plat(4, 9, 8.5), plat(10, 15, 8.5),
      plat(0, 4, 6.4), plat(7, 12, 6.4), plat(15, 19, 6.4),
      plat(3, 7, 4.3), plat(12, 16, 4.3),
      plat(6, 13, 2.3),
    ],
    25: () => [
      plat(0, 5, 10.6), plat(8, 11, 10.6), plat(14, 19, 10.6),
      plat(2, 7, 8.5), plat(12, 17, 8.5),
      plat(0, 4, 6.4), plat(6, 13, 6.4), plat(15, 19, 6.4),
      plat(2, 6, 4.3), plat(13, 17, 4.3),
      plat(0, 4, 2.3), plat(6, 13, 2.3), plat(15, 19, 2.3),
      wall(9, 2.3, 4.3),
    ],
    26: () => [
      plat(2, 10, 10.6), plat(11, 17, 10.6),
      plat(0, 5, 8.5), plat(7, 12, 8.5), plat(14, 19, 8.5),
      plat(2, 9, 6.4), plat(10, 17, 6.4),
      plat(0, 5, 4.3), plat(7, 12, 4.3), plat(14, 19, 4.3),
      plat(4, 15, 2.3),
    ],
    27: () => [
      plat(0, 4, 10.6), plat(15, 19, 10.6),
      plat(3, 16, 8.5),
      plat(0, 5, 6.4), plat(14, 19, 6.4),
      plat(2, 7, 4.3), plat(12, 17, 4.3),
      plat(5, 14, 2.3),
      wall(9, 8.5, 10.6),
    ],
    28: () => [
      plat(1, 5, 10.6), plat(8, 11, 10.6), plat(14, 18, 10.6),
      plat(0, 4, 8.5), plat(6, 13, 8.5), plat(15, 19, 8.5),
      plat(2, 7, 6.4), plat(12, 17, 6.4),
      plat(0, 6, 4.3), plat(8, 11, 4.3), plat(13, 19, 4.3),
      plat(3, 16, 2.3),
    ],
    29: () => [
      plat(0, 7, 10.6), plat(12, 19, 10.6),
      plat(3, 8, 8.5), plat(11, 16, 8.5),
      plat(0, 4, 6.4), plat(6, 13, 6.4), plat(15, 19, 6.4),
      plat(3, 8, 4.3), plat(11, 16, 4.3),
      plat(0, 5, 2.3), plat(7, 12, 2.3), plat(14, 19, 2.3),
    ],

    // === WORLD 4: CRYSTAL CAVERN (31..39) ===
    31: () => [
      plat(2, 17, 10.6),
      plat(0, 5, 8.5), plat(14, 19, 8.5),
      plat(2, 7, 6.4), plat(12, 17, 6.4),
      plat(5, 14, 4.3),
      plat(0, 6, 2.3), plat(13, 19, 2.3),
      wall(4, 6.4, 8.5), wall(14, 6.4, 8.5),
    ],
    32: () => [
      plat(0, 6, 10.6), plat(13, 19, 10.6),
      plat(3, 16, 8.5),
      plat(0, 4, 6.4), plat(7, 12, 6.4), plat(15, 19, 6.4),
      plat(2, 8, 4.3), plat(11, 17, 4.3),
      plat(5, 14, 2.3),
      wall(9, 6.4, 8.5),
    ],
    33: () => [
      plat(0, 5, 10.6), plat(7, 12, 10.6), plat(14, 19, 10.6),
      plat(2, 6, 8.5), plat(13, 17, 8.5),
      plat(0, 9, 6.4), plat(10, 19, 6.4),
      plat(4, 15, 4.3),
      plat(0, 4, 2.3), plat(7, 12, 2.3), plat(15, 19, 2.3),
    ],
    34: () => [
      plat(3, 8, 10.6), plat(11, 16, 10.6),
      plat(0, 5, 8.5), plat(7, 12, 8.5), plat(14, 19, 8.5),
      plat(3, 16, 6.4),
      plat(0, 5, 4.3), plat(14, 19, 4.3),
      plat(2, 9, 2.3), plat(10, 17, 2.3),
    ],
    35: () => [
      plat(0, 8, 10.6), plat(11, 19, 10.6),
      plat(4, 15, 8.5),
      plat(0, 4, 6.4), plat(7, 12, 6.4), plat(15, 19, 6.4),
      plat(1, 6, 4.3), plat(13, 18, 4.3),
      plat(4, 15, 2.3),
      wall(7, 8.5, 10.6), wall(11, 8.5, 10.6),
    ],
    36: () => [
      plat(1, 6, 10.6), plat(13, 18, 10.6),
      plat(0, 4, 8.5), plat(6, 13, 8.5), plat(15, 19, 8.5),
      plat(2, 8, 6.4), plat(11, 17, 6.4),
      plat(5, 14, 4.3),
      plat(0, 6, 2.3), plat(13, 19, 2.3),
    ],
    37: () => [
      plat(0, 5, 10.6), plat(14, 19, 10.6),
      plat(2, 9, 8.5), plat(10, 17, 8.5),
      plat(0, 5, 6.4), plat(7, 12, 6.4), plat(14, 19, 6.4),
      plat(3, 8, 4.3), plat(11, 16, 4.3),
      plat(0, 5, 2.3), plat(7, 12, 2.3), plat(14, 19, 2.3),
    ],
    38: () => [
      plat(3, 16, 10.6),
      plat(0, 6, 8.5), plat(13, 19, 8.5),
      plat(4, 9, 6.4), plat(10, 15, 6.4),
      plat(0, 5, 4.3), plat(7, 12, 4.3), plat(14, 19, 4.3),
      plat(2, 8, 2.3), plat(11, 17, 2.3),
      wall(9, 4.3, 6.4),
    ],
    39: () => [
      plat(0, 4, 10.6), plat(7, 12, 10.6), plat(15, 19, 10.6),
      plat(2, 7, 8.5), plat(12, 17, 8.5),
      plat(0, 5, 6.4), plat(14, 19, 6.4),
      plat(2, 9, 4.3), plat(10, 17, 4.3),
      plat(5, 14, 2.3),
      wall(5, 4.3, 6.4), wall(13, 4.3, 6.4),
    ],

    // === WORLD 5: SHADOW KEEP (41..49) ===
    41: () => [
      plat(0, 6, 10.6), plat(13, 19, 10.6),
      plat(4, 15, 8.5),
      plat(0, 5, 6.4), plat(7, 12, 6.4), plat(14, 19, 6.4),
      plat(2, 8, 4.3), plat(11, 17, 4.3),
      plat(5, 14, 2.3),
      wall(9, 6.4, 8.5),
    ],
    42: () => [
      plat(2, 8, 10.6), plat(11, 17, 10.6),
      plat(0, 5, 8.5), plat(7, 12, 8.5), plat(14, 19, 8.5),
      plat(2, 7, 6.4), plat(12, 17, 6.4),
      plat(0, 4, 4.3), plat(6, 13, 4.3), plat(15, 19, 4.3),
      plat(2, 6, 2.3), plat(13, 17, 2.3),
    ],
    43: () => [
      plat(0, 4, 10.6), plat(6, 13, 10.6), plat(15, 19, 10.6),
      plat(0, 5, 8.5), plat(14, 19, 8.5),
      plat(3, 16, 6.4),
      plat(0, 5, 4.3), plat(14, 19, 4.3),
      plat(3, 8, 2.3), plat(11, 16, 2.3),
      wall(5, 6.4, 8.5), wall(13, 6.4, 8.5),
    ],
    44: () => [
      plat(2, 17, 10.6),
      plat(0, 4, 8.5), plat(6, 13, 8.5), plat(15, 19, 8.5),
      plat(2, 7, 6.4), plat(12, 17, 6.4),
      plat(0, 5, 4.3), plat(8, 11, 4.3), plat(14, 19, 4.3),
      plat(3, 16, 2.3),
    ],
    45: () => [
      plat(0, 5, 10.6), plat(8, 11, 10.6), plat(14, 19, 10.6),
      plat(3, 16, 8.5),
      plat(0, 6, 6.4), plat(13, 19, 6.4),
      plat(3, 7, 4.3), plat(12, 16, 4.3),
      plat(0, 4, 2.3), plat(7, 12, 2.3), plat(15, 19, 2.3),
      wall(9, 8.5, 10.6),
    ],
    46: () => [
      plat(1, 6, 10.6), plat(13, 18, 10.6),
      plat(3, 9, 8.5), plat(10, 16, 8.5),
      plat(0, 5, 6.4), plat(7, 12, 6.4), plat(14, 19, 6.4),
      plat(2, 6, 4.3), plat(13, 17, 4.3),
      plat(5, 14, 2.3),
    ],
    47: () => [
      plat(0, 4, 10.6), plat(15, 19, 10.6),
      plat(2, 7, 8.5), plat(12, 17, 8.5),
      plat(5, 14, 6.4),
      plat(0, 5, 4.3), plat(14, 19, 4.3),
      plat(2, 8, 2.3), plat(11, 17, 2.3),
      wall(6, 8.5, 10.6), wall(12, 8.5, 10.6),
    ],
    48: () => [
      plat(0, 7, 10.6), plat(12, 19, 10.6),
      plat(2, 6, 8.5), plat(8, 11, 8.5), plat(13, 17, 8.5),
      plat(0, 5, 6.4), plat(14, 19, 6.4),
      plat(3, 16, 4.3),
      plat(0, 5, 2.3), plat(7, 12, 2.3), plat(14, 19, 2.3),
    ],
    49: () => [
      plat(0, 5, 10.6), plat(7, 12, 10.6), plat(14, 19, 10.6),
      plat(2, 8, 8.5), plat(11, 17, 8.5),
      plat(0, 4, 6.4), plat(6, 13, 6.4), plat(15, 19, 6.4),
      plat(2, 7, 4.3), plat(12, 17, 4.3),
      plat(5, 14, 2.3),
      wall(9, 6.4, 8.5),
    ],
  };

  return layouts[stageNum] ? layouts[stageNum]() : [];
}

function buildStageEnemies(stageNum, platforms) {
  if (BOSS_SPECS[stageNum]) {
    const spec = BOSS_SPECS[stageNum];
    if (stageNum === 10) {
      // Iconic Mogera floor starts with 2 mini-mogera minions ready to snowball!
      return [
        enemy('mini_mogera', 7, 126, 1, true),
        enemy('mini_mogera', 16, ARENA_BOTTOM, -1, true),
      ];
    }
    return [
      enemy(spec.minionType, 2, 126, 1, true),
      enemy(spec.minionType, 16, 126, -1, true),
    ];
  }

  const world = Math.floor((stageNum - 1) / 10);
  const local = ((stageNum - 1) % 10) + 1;

  const pools = [
    ['goblin', 'goblin', 'goblin', 'drake'],
    ['goblin', 'drake', 'drake', 'ninja'],
    ['drake', 'ninja', 'tornado', 'bomb'],
    ['ninja', 'tornado', 'bomb', 'iceimp'],
    ['goblin', 'drake', 'ninja', 'tornado', 'bomb', 'iceimp'],
  ];

  const count = Math.min(9, 4 + Math.floor((stageNum - 1) / 5) + (local >= 7 ? 1 : 0));
  const pool = pools[world];

  const walkable = platforms
    .filter((pl) => !pl.isWall && pl.y < ARENA_BOTTOM - 24 && pl.w >= TILE_SIZE * 2)
    .sort((a, b) => a.y - b.y);

  const spawns = [];
  for (let i = 0; i < count; i++) {
    const pl = walkable[(i * 2 + (stageNum % 3)) % walkable.length];
    const minCol = Math.round((pl.x - ARENA_LEFT) / TILE_SIZE);
    const colSpan = Math.max(1, Math.round(pl.w / TILE_SIZE) - 1);
    const col = Math.min(18, Math.max(0, minCol + ((i * 3 + stageNum) % colSpan)));

    let type = pool[(i + stageNum) % pool.length];
    if (stageNum === 1) type = 'goblin';
    else if (stageNum === 2) type = i < 3 ? 'goblin' : 'drake';
    else if (stageNum === 3) type = i % 2 === 0 ? 'goblin' : 'drake';
    else if (stageNum === 4 && i === count - 1) type = 'ninja';
    else if (stageNum === 5 && i === 0) type = 'tornado';
    else if (stageNum === 6 && i === count - 1) type = 'bomb';
    else if (stageNum === 11 && i === 0) type = 'iceimp';

    spawns.push(enemy(type, col, pl.y, col > 9 ? -1 : 1, true));
  }
  return spawns;
}

const STAGE_NAMES = [
  'SNOWY COURTYARD', 'FROST GATE', 'ICICLE STEPS', 'TWIN LEDGES', 'SNOW PILLAR',
  'BRIDGE RUN', 'WINTER TERRACE', 'CASTLE TOWER', 'HALL OF FLURRY', 'MOGERA LAIR',
  'CITADEL ENTRY', 'ARCHWAY HALL', 'GIRDER PASS', 'GOLDEN STEPS', 'AZURE BRIDGE',
  'TURRET WALK', 'CRESTED KEEP', 'IRON GALLERY', 'SKY TERRACE', 'GAMAKICHI DEN',
  'DUNGEON DOCK', 'CHAIN HALL', 'TIMBER WALK', 'MOSS COURT', 'IRON ARCH',
  'LANTERN LEDGE', 'STONE SPIRE', 'VAULT HALL', 'CELLAR GATE', 'TWIN BIRD NEST',
  'GLACIER MOUTH', 'SHARD PASS', 'PRISM STEPS', 'AURORA HALL', 'DIAMOND VAULT',
  'FROST CHASM', 'SAPPHIRE ARCH', 'CRYO CITADEL', 'MIRROR KEEP', 'BIG NOSE HALL',
  'SHADOW GATE', 'DUSK PARAPET', 'UMBRA HALL', 'OBSIDIAN WALK', 'VOID CHAMBER',
  'NIGHT SPIRE', 'PHANTOM BRIDGE', 'ECLIPSE COURT', 'FINAL ASCENT', 'ROCK BUBBLES',
];

export const STAGES = Array.from({ length: TOTAL_STAGES }, (_, idx) => {
  const num = idx + 1;
  const theme = Math.floor(idx / 10);
  const platforms = buildStagePlatforms(num);
  const enemies = buildStageEnemies(num, platforms);
  const boss = BOSS_SPECS[num] ? { ...BOSS_SPECS[num] } : null;

  return {
    num,
    name: STAGE_NAMES[idx] || `FLOOR ${num}`,
    theme,
    platforms,
    walls: platforms.filter((p) => p.isWall),
    ledges: platforms.filter((p) => !p.isWall),
    enemies,
    boss,
    spikedCeiling: Boolean(boss?.spikedCeiling),
    spawns: [
      { x: ARENA_LEFT + 34, y: ARENA_BOTTOM, dir: 1 },  // Nick (P1)
      { x: ARENA_RIGHT - 34, y: ARENA_BOTTOM, dir: -1 }, // Tom (P2)
    ],
  };
});

export function getStage(num) {
  const clamped = Math.max(1, Math.min(TOTAL_STAGES, num));
  return STAGES[clamped - 1];
}
