// Shared game constants for Classic 1990 Snow Bros Arcade (client & server)
// Logical arena coordinates stay 320x240 (authentic arcade resolution) while
// the client renders at crisp 2x (640x480) for expressive, detailed pixel art.

export const GAME_WIDTH = 320;
export const GAME_HEIGHT = 240;
export const HUD_HEIGHT = 28;
export const ARENA_TOP = HUD_HEIGHT;
export const ARENA_BOTTOM = GAME_HEIGHT - 10;
export const ARENA_LEFT = 8;
export const ARENA_RIGHT = GAME_WIDTH - 8;
export const TILE_SIZE = 16;
export const GRID_COLS = 19; // x: 8..312 (19 * 16 = 304)
export const GRID_ROWS = 12.625;

export const FIXED_DT = 1 / 60;
export const MAX_PLAYERS = 2;
export const TOTAL_STAGES = 50;

export const PHYSICS = {
  GRAVITY: 590,
  MAX_FALL: 280,
  PLAYER_SPEED: 88,
  PLAYER_FAST_SPEED: 126, // Red Potion (Speed Up!)
  PLAYER_JUMP_VEL: -234,
  PLAYER_FAST_JUMP_VEL: -252,
  PLAYER_WIDTH: 14,
  PLAYER_HEIGHT: 18,
  PLAYER_INVULN_TIME: 2.2,
  PLAYER_START_LIVES: 3,

  SNOW_SHOT_SPEED: 175,
  SNOW_SHOT_LONG_SPEED: 242, // Yellow Potion (Range Up!)
  SNOW_SHOT_GRAVITY: 270,
  SNOW_SHOT_LIFE: 0.34,
  SNOW_SHOT_LONG_LIFE: 0.48,
  SNOW_COOLDOWN: 0.19,
  SNOW_POWER_COOLDOWN: 0.15, // Blue Potion (Power Up!)

  SNOWBALL_RADIUS: 10,
  SNOWBALL_ROLL_SPEED: 188,
  SNOWBALL_PUSH_SPEED: 92,
  SNOWBALL_THAW_TIME: 6.4,
  PARTIAL_THAW_TIME: 4.6,

  RESPAWN_TIME: 1.4,
  STAGE_CLEAR_DELAY: 2.5,
  STAGE_INTRO_TIME: 1.35,
  EVIL_PUMPKIN_TIME: 78, // Classic anti-stall Evil Pumpkin (disabled on boss stages!)
};

export const ENEMY_SPECS = {
  goblin: {
    name: 'Red Demon',
    hpCoat: 4,
    speed: 44,
    jumpVel: -216,
    jumpChance: 0.011,
    dropChance: 0.008,
    score: 200,
    width: 14,
    height: 16,
    color: '#e63946',
  },
  drake: {
    name: 'Fire Lizard',
    hpCoat: 4,
    speed: 38,
    jumpVel: -198,
    jumpChance: 0.008,
    dropChance: 0.007,
    fireInterval: 3.0,
    score: 350,
    width: 15,
    height: 16,
    color: '#2a9d8f',
  },
  mini_mogera: {
    name: 'Mini Mogera',
    hpCoat: 3,
    speed: 46,
    jumpVel: -210,
    jumpChance: 0.012,
    dropChance: 0.009,
    score: 300,
    width: 14,
    height: 15,
    color: '#28a745',
  },
  ninja: {
    name: 'Acrobat Troll',
    hpCoat: 4,
    speed: 62,
    jumpVel: -244,
    jumpChance: 0.019,
    dropChance: 0.013,
    score: 400,
    width: 14,
    height: 16,
    color: '#7b2cbf',
  },
  tornado: {
    name: 'Tornado',
    hpCoat: 4,
    speed: 66,
    jumpVel: -212,
    jumpChance: 0.014,
    dropChance: 0.011,
    floaty: true,
    score: 450,
    width: 14,
    height: 17,
    color: '#00b4d8',
  },
  bomb: {
    name: 'Bomber',
    hpCoat: 4,
    speed: 42,
    jumpVel: -202,
    jumpChance: 0.009,
    dropChance: 0.009,
    bombInterval: 3.2,
    score: 500,
    width: 14,
    height: 16,
    color: '#f4a261',
  },
  iceimp: {
    name: 'Blue Troll',
    hpCoat: 5,
    speed: 48,
    jumpVel: -218,
    jumpChance: 0.012,
    dropChance: 0.009,
    thawMult: 1.35,
    score: 550,
    width: 15,
    height: 17,
    color: '#3a86ff',
  },
};

// Authentic 1990 Toaplan Snow Bros bosses at Floors 10, 20, 30, 40, 50
export const BOSS_SPECS = {
  10: {
    id: 'mogera',
    name: 'MOGERA',
    theme: 0,
    maxHp: 12,
    width: 48,
    height: 52,
    score: 10000,
    minionType: 'mini_mogera',
    attackType: 'minion_toss',
    perchedRight: true,
    color: '#1b9c5e',
    count: 1,
  },
  20: {
    id: 'gamakichi',
    name: 'GAMAKICHI',
    theme: 1,
    maxHp: 15,
    width: 44,
    height: 44,
    score: 20000,
    minionType: 'goblin',
    attackType: 'drop_swarm',
    color: '#e85d9e',
    count: 1,
  },
  30: {
    id: 'tochan_kachan',
    name: 'TO-CHAN & KA-CHAN',
    theme: 2,
    maxHp: 10, // per twin (2 bosses = 20 total!)
    width: 34,
    height: 32,
    score: 15000, // per twin
    minionType: 'tornado',
    attackType: 'bird_swoop',
    color: '#00a896',
    count: 2,
  },
  40: {
    id: 'bignose',
    name: 'BIG NOSE',
    theme: 3,
    maxHp: 12, // per twin (2 bosses = 24 total!)
    width: 36,
    height: 38,
    score: 20000, // per twin
    minionType: 'drake',
    attackType: 'bounce_fire',
    color: '#d64545',
    count: 2,
  },
  50: {
    id: 'rock_bubbles',
    name: 'ROCK BUBBLES',
    theme: 4,
    maxHp: 14, // per statue (2 bosses = 28 total!)
    width: 36,
    height: 44,
    score: 50000, // per statue
    minionType: 'ninja',
    attackType: 'bubble_trap',
    spikedCeiling: true,
    color: '#6d7a89',
    count: 2,
  },
};

export const COMBO_SCORES = [0, 500, 1500, 3000, 5000, 8000, 12000, 18000];

// Authentic 1990 arcade potion roles:
// - Red:    SPEED UP (persistent until losing a life!)
// - Blue:   POWER UP / bigger snow stream (persistent until losing a life!)
// - Yellow: RANGE UP / longer shot arc (persistent until losing a life!)
// - Green:  GIANT INVINCIBLE FLYING SNOWMAN (temporary!)
export const ITEMS = {
  potion_red: { type: 'potion_red', label: 'SPEED!', badge: 'S', score: 300, persistent: true },
  potion_blue: { type: 'potion_blue', label: 'POWER!', badge: 'P', score: 300, persistent: true },
  potion_yellow: { type: 'potion_yellow', label: 'RANGE!', badge: 'R', score: 300, persistent: true },
  potion_green: { type: 'potion_green', label: 'GIANT!', badge: 'G', score: 500, duration: 9 },

  coin: { type: 'coin', score: 100 },
  onigiri: { type: 'onigiri', score: 200 },
  sushi_tamago: { type: 'sushi_tamago', score: 300 },
  sushi_maki: { type: 'sushi_maki', score: 400 },
  sushi_salmon: { type: 'sushi_salmon', score: 500 },
  sushi_shrimp: { type: 'sushi_shrimp', score: 700 },
  sushi_temaki: { type: 'sushi_temaki', score: 900 },
  sushi_ikura: { type: 'sushi_ikura', score: 1200 },
  money_bag: { type: 'money_bag', score: 5000 },
  heart: { type: 'heart', label: '1UP!', score: 500 },
  letter_S: { type: 'letter_S', letter: 'S', score: 400 },
  letter_N: { type: 'letter_N', letter: 'N', score: 400 },
  letter_O: { type: 'letter_O', letter: 'O', score: 400 },
  letter_W: { type: 'letter_W', letter: 'W', score: 400 },
};

// Visual world themes modeled after the original Snow Bros arcade & supplied screenshots
export const WORLD_THEMES = [
  {
    name: 'FROST CASTLE',
    style: 'zigzag', // Iconic magenta/purple zigzag platforms with thick white snow caps!
    bgTop: '#f5cfd6',
    bgMid: '#f1d4b8',
    bgBot: '#d3b289',
    bossBgTop: '#f7c5d2',
    bossBgMid: '#f4d9be',
    bossBgBot: '#c9a67d',
    accent: '#ffd84d',
    platformMain: '#c028c8',
    platformDark: '#7a1180',
    platformStripe: '#ff332a',
    platformHighlight: '#ee6bf2',
    brick: '#7a8a63',
    brickLight: '#a9b88a',
    brickDark: '#4d593e',
    snow: '#ffffff',
    snowShadow: '#b8ddf2',
  },
  {
    name: 'SKY CITADEL',
    style: 'ornate', // Cyan/gold arched ornate platforms with riveted olive girders!
    bgTop: '#243a4d',
    bgMid: '#3f5f6d',
    bgBot: '#2d454c',
    accent: '#ffd166',
    platformMain: '#e8a923',
    platformDark: '#9e670b',
    platformStripe: '#29b6c7',
    platformHighlight: '#ffe184',
    brick: '#6c7c58',
    brickLight: '#97aa7e',
    brickDark: '#3f4b32',
    snow: '#ffffff',
    snowShadow: '#b5dced',
  },
  {
    name: 'DUNGEON KEEP',
    style: 'timber', // Warm brown/ochre castle ledges with hanging chains!
    bgTop: '#324234',
    bgMid: '#4f5d42',
    bgBot: '#2f3829',
    accent: '#f4c563',
    platformMain: '#b87638',
    platformDark: '#6e3f16',
    platformStripe: '#df9c55',
    platformHighlight: '#f0c080',
    brick: '#7a5c3d',
    brickLight: '#a8845c',
    brickDark: '#4a3521',
    snow: '#fffaf0',
    snowShadow: '#d4c3aa',
  },
  {
    name: 'CRYSTAL CAVERN',
    style: 'crystal', // Faceted cyan/sapphire ice ledges!
    bgTop: '#0d263e',
    bgMid: '#184b6e',
    bgBot: '#0f334a',
    accent: '#72efdd',
    platformMain: '#2889b8',
    platformDark: '#124b6e',
    platformStripe: '#6be3ff',
    platformHighlight: '#b3f2ff',
    brick: '#2e6b8e',
    brickLight: '#5fa4c7',
    brickDark: '#183e56',
    snow: '#f2fdff',
    snowShadow: '#9cd8ea',
  },
  {
    name: 'SHADOW KEEP',
    style: 'obsidian', // Dark crimson/purple fortress with spiked ceiling on Floor 50!
    bgTop: '#1d102c',
    bgMid: '#371d52',
    bgBot: '#221036',
    accent: '#ff5d8f',
    platformMain: '#6e458c',
    platformDark: '#381e4d',
    platformStripe: '#ff4d6d',
    platformHighlight: '#b584d6',
    brick: '#5a4373',
    brickLight: '#8b71a8',
    brickDark: '#2f2042',
    snow: '#f8f0ff',
    snowShadow: '#c7b0e0',
  },
];
