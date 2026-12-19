export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;
export const NEAR_CLIP_Z = 1.6;
export const MAX_RENDER_DIST = 4600;
export const FOG_START_DIST = 1150;
export const FOG_END_DIST = 4300;
export const WORLD_RADIUS = 2900;

export const KNOTS_TO_MPS = 0.66;
export const MPS_TO_KNOTS = 1 / KNOTS_TO_MPS;
export const METERS_TO_FEET = 3.28084;

export const FLIGHT_LIMITS = {
  minSpeedKt: 34,
  stallSpeedKt: 49,
  flapsStallKt: 41,
  cruiseSpeedKt: 106,
  overspeedKt: 146,
  maxSpeedKt: 168,
  maxPitchRad: 0.92,
  maxRollRad: 1.28,
  gravityMps2: 14.5,
  fuelBurnIdle: 0.16,
  fuelBurnMax: 0.92,
};

export const PALETTE = {
  skyZenith: [29, 44, 79],
  skyMid: [112, 71, 110],
  skyHorizon: [244, 152, 86],
  sunCore: [255, 241, 184],
  sunHalo: [255, 179, 92],
  haze: [240, 155, 98],
  seaDeep: [13, 86, 102],
  seaNear: [23, 125, 140],
  seaGlint: [255, 212, 134],
  foam: [219, 244, 240],
  sand: [235, 206, 150],
  grassLight: [82, 158, 86],
  grassMid: [61, 128, 70],
  grassDark: [44, 98, 56],
  rock: [118, 107, 102],
  pineDark: [29, 80, 48],
  pineBright: [44, 108, 61],
  trunk: [98, 66, 46],
  tarmac: [42, 49, 59],
  tarmacStripe: [242, 244, 247],
  runwayEdge: [255, 198, 74],
  houseWalls: ['#f4ead6', '#f2cf8d', '#d7e6ec', '#efc2b0'],
  houseRoofs: ['#c75438', '#9e473a', '#355c7d', '#c47d38'],
  cloudTop: [255, 232, 204],
  cloudBase: [212, 149, 130],
  mountain: [72, 61, 88],
  goldRing: [255, 204, 58],
  greenRing: [68, 212, 128],
  hudPanel: 'rgba(14, 22, 34, 0.86)',
  hudPanelStrong: '#0e1622',
  hudBorder: 'rgba(246, 185, 78, 0.55)',
  hudBorderSubtle: 'rgba(170, 196, 224, 0.28)',
  hudAmber: '#f6b94e',
  hudGold: '#ffd365',
  hudWhite: '#f4f7fb',
  hudMuted: '#9db1c9',
  hudGreen: '#4ce08a',
  hudRed: '#ff5247',
};

export const DEFAULT_SEED = 2026;
export const FONT_FAMILY = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const MONO_FAMILY = 'ui-monospace, "Cascadia Mono", "Consolas", monospace';
