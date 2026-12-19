/**
 * Shared Config — constants used by both client and server.
 */

import { tx } from './text.ts';
import gameData from './game-data.ts';
export const C = Object.freeze({
  GRASS: 0x5a8a34, DIRT: 0x8c5a2e, SAND: 0xd9a85a, PLAZA_GRASS: 0xa9cf74,
  WOOD: 0x8a5530, WOOD_D: 0x6b3f22, METAL: 0x9aa3ab,
  STONE: 0x938c7c, STONE2: 0x817a6b,
  LEAF: 0x5fa836, LEAF2: 0x478f2b, TRUNK: 0x7a4b28, BUSH: 0x4a9a31, TUFT: 0x4f9a2a, ROCK: 0xa29d92,
  SHOP: 0x3fa34d, SHOP_D: 0x2f8a3c, ROOF: 0xc8322f, ROOF_D: 0xa82724,
  WATER: 0x4fa9df, TROUGH_WATER: 0x4fb0e6, POND_RIM: 0xa79c86, TROUGH: 0x9ea8b0,
  BIN_LID: 0x23262b, EYE: 0x1d1d1d,
  // Snow and ice are picked by how they look in full sun: by day a top facing the sun gets about 1.57×
  // its colour, so a channel paler than ~0xa3 turns plain white there and the details on it vanish
  SNOW: 0x9ea6b3, SNOW_D: 0x8f99a8, SNOW_SH: 0x7f8b9c, SNOW_FLECK: 0x8396ad,
  ICE: 0x6b8fa8, ICE_2: 0x6286a3, ICE_D: 0x4d7799, ICE_DD: 0x2f5b85, ICE_HI: 0xeaf8fd
});

export const GRID = Object.freeze({ W: 148, H: 132, CELL: 1.2, ORIGIN_X: -148 * 1.2 / 2, ORIGIN_Z: -132 * 1.2 / 2 });

// Offline maps and the editor keep the smaller size they were designed around
export const EDITOR_GRID = Object.freeze({ W: 64, H: 48 });

export interface PathKind {
  name: string;
  c3: number;
  c2: string;
}

export const PATH_KINDS: Readonly<Record<string, PathKind>> = Object.freeze({
  stone:    { get name() { return tx('pathStone'); }, c3: 0x938c7c, c2: '#b9b2a0' },
  brick:    { get name() { return tx('pathBrick'); }, c3: 0xb86b4b, c2: '#b86b4b' },
  concrete: { get name() { return tx('pathConcrete'); }, c3: 0x9aa3ab, c2: '#9aa3ab' }
});

export const LEGACY_PATH_KINDS: Readonly<Record<string, null>> = Object.freeze({ grass: null });

export const SHIRTS = [0xf0b23b, 0xd8483c, 0x6f8fd8, 0x58b05a, 0xe86e8f, 0x8e6bd1, 0xf2f2ee, 0x2fa3a6, 0xff8a3d] as const;
export const PANTS = [0x2f5ea8, 0x3f6d4a, 0x444444, 0x7aa3d6, 0x6b4a2f, 0x2b2b33] as const;
export const HAIR = [0x4a2a12, 0x5a3416, 0x1f1a16, 0x3a2213, 0xb5833f, 0x7a4a26] as const;
// Hair colours a player can pick (game-data `hair.colours` names the same ids and prices them); warm and earthy, a few soft ones,
// a few wild ones (duo / rainbow are painted in stripes: client hair-styles.js STREAKS)
const HAIR_COLOURS_BASE: Readonly<Record<string, number>> = {
  espresso: 0x3a2213, black: 0x1f1a16, chestnut: 0x5a3416, walnut: 0x7a4a26, honey: 0xb5833f,
  ginger: 0xc4622d, blond: 0xe3c069, rose: 0xd9809a, sky: 0x6fa8c9, lavender: 0x9a86c4,
  lime: 0x8fc23a, orange: 0xe8862e, tomato: 0xc8322f, teal: 0x2f9a94, violet: 0x7d4fb0, silver: 0xc9c4bc, duo: 0x231d18, rainbow: 0xd9534f,
};
// Xa Xỉ colours (game-data hair.colours with `gate`): bought from a Chuồng Quý level up; random people never wear them
export const HAIR_COLOURS: Readonly<Record<string, number>> = { ...HAIR_COLOURS_BASE, gold: 0xf0b820, platinum: 0xe9eff4, emerald: 0x1fae6a };
// Random people (visitors, bots) pick from the natural colours, a few of them from the soft ones
export const HAIR_RANDOM: readonly number[] = [...HAIR, ...Object.values(HAIR_COLOURS_BASE)];
export const CAPS = [0xd8483c, 0x2f5ea8, 0xf0b23b] as const;
export const SKINS = [0xf1c49b, 0xe0ac7e, 0xc68a5c, 0xf5d0ae, 0xd99a6c, 0xa86b42, 0x8a5634, 0x6e4128] as const;

export const NAME_POOLS: Readonly<Record<string, readonly string[]>> = {
  male: ['Minh', 'Hùng', 'Tuấn', 'Nam', 'Khoa', 'Phúc', 'Long', 'Quân', 'Đức', 'Bảo', 'Huy', 'Sơn', 'Tài', 'Vinh', 'Hải', 'Thắng', 'Dũng', 'Khánh', 'Toàn', 'Xu'],
  female: ['Lan', 'Mai', 'Hoa', 'Thảo', 'Linh', 'Ngọc', 'Hương', 'Trang', 'Vy', 'Hà', 'Yến', 'My', 'Nhi', 'Quỳnh', 'Thu', 'Hạnh', 'Châu', 'Diệp', 'Uyên', 'Trâm'],
  kid: ['Bin', 'Bông', 'Na', 'Tí', 'Su', 'Bơ', 'Mít', 'Cún', 'Bi', 'Kem', 'Sóc', 'Tôm', 'Nấm', 'Bắp']
};

// the numbers come from game-data `limits` / `sim` (rules.json): a balance change is a server deploy, never a client build
export const PLAYER_NAME_MAX: number = gameData.limits.playerNameMax;
export const NAME_TAG_RANGE = 4;
export const NAME_TAG_MAX = 5;
export const BUBBLE_RANGE = 12;
export const CHAT_MAX: number = gameData.limits.chatMax;
export const STICKER_MAX: number = gameData.limits.stickerMax;

export interface Look {
  shirt: number;
  pants: number;
  hair: number;
  skin?: number;
  longHair?: boolean;
  backpack?: boolean;
  cap?: number | null;
  scale?: number;
  map?: boolean;
}

export const VENDOR_LOOK: Look = { shirt: 0xffffff, pants: 0x333333, hair: 0x3d2614, cap: 0xd8483c };

export const SIGN_LABELS = ['VOI →', 'HƯƠU →', 'HÀ MÃ →', 'NGỰA →', 'SƯ TỬ →', 'SNACK →', 'LỐI VÀO →', 'ZOO →'] as const;
export const MAP_FORMAT = 'voxel-zoo-map';
export const MAP_VERSION = 1;
export const WARMUP_STEPS = 120;
// Game speed. The client simulation runs SIM_SPEED game seconds per real second (×4 is the chosen
// feel, not a debug setting): walk and animal speeds, AI timers and animations are per game second.
// The server, races and wall-clock timers use real seconds and convert with SIM_SPEED.
export const SIM_SPEED: number = gameData.sim.speed;
// Longest simulation step in game seconds: a longer frame is split into equal steps (app.js frame)
export const SIM_MAX_STEP = 0.1;

// Server-specific constants
export const ROOM_CAPACITY = 400;
export const SERVER_TICK_RATE = 10;
export const SERVER_TICK_MS = 1000 / SERVER_TICK_RATE;
export const RECONNECT_GRACE_SEC = 60;
export const ROOM_DRAIN_SEC = 60;
