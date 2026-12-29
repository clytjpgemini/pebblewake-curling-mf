// Shared geometry, palette, physics constants, calibrated weight zones,
// and official competition defaults for PEBBLEWAKE (Loch Cairn Pavilion).

export const SHEET_W = 1280;
export const SHEET_H = 554;

// Playable pebbled ice interior inside the cedar sideboards.
export const ICE_LEFT = 76;
export const ICE_RIGHT = 1212;
export const ICE_TOP = 34;
export const ICE_BOTTOM = 520;
export const ICE_W = ICE_RIGHT - ICE_LEFT;
export const ICE_H = ICE_BOTTOM - ICE_TOP;
export const CENTER_Y = (ICE_TOP + ICE_BOTTOM) * 0.5;

// Key curling sheet lines (left-to-right horizontal layout).
export const HACK_X = 114;
export const RELEASE_X = 152;
export const HOG_X = 330;
export const TEE_X = 904;
export const TEE_Y = CENTER_Y;

// Large, unmistakable 4-ring house (~69% of ice height).
export const HOUSE_R_12 = 168;
export const HOUSE_R_8 = 114;
export const HOUSE_R_4 = 62;
export const HOUSE_R_BUTTON = 20;
export const BACK_X = TEE_X + HOUSE_R_12;
export const FGZ_START_X = HOG_X;
export const FGZ_END_X = TEE_X - HOUSE_R_12;

// Real-world conversion: 12-ft ring radius (168 px) equals 6 ft (182.88 cm).
export const CM_PER_PX = 182.88 / HOUSE_R_12;
export const FT_PER_PX = 6 / HOUSE_R_12;

// Granite stone dimensions (bold for crisp desktop overhead readability).
export const STONE_R = 20.5;
export const STONES_PER_TEAM = 8;
export const FGZ_PROTECTED_SHOTS = 5;

// Fixed-timestep curling physics constants.
export const FIXED_DT = 1 / 120;
export const MAX_ACCUM_DT = 0.05;
export const STOP_SPEED = 4.2;

// Pebble friction model: firm slow-down near the end ("dying gently").
export const MU_BASE = 62;
export const MU_SLOW = 26;
export const V_REF = 120;

// Late-breaking asymmetric curl (grows stronger as stone decelerates).
export const CURL_BASE = 18;
export const CURL_LATE_BOOST = 28;
export const CURL_V_REF = 135;
export const SPIN_RATE_DRAW = 5.4;

// Granite-on-granite collision parameters.
export const RESTITUTION = 0.88;
export const FRICTION_CONTACT = 0.14;

// Sweeping & Persistent Ice Memory ("Pebble Wake") physics factors.
export const SWEEP_DRAG_REDUCTION = 0.21;
export const SWEEP_CURL_REDUCTION = 0.54;
export const WAKE_DRAG_REDUCTION = 0.14;
export const WAKE_CURL_REDUCTION = 0.38;
export const MIN_DRAG_FACTOR = 0.66;
export const MIN_CURL_FACTOR = 0.30;

// Shot weight range mapped continuously onto calibrated launch speeds (px/s).
export const SPEED_MIN = 212;
export const SPEED_MAX = 605;

// Named shot zones aligned with calibrated landing distances along the sheet.
export const WEIGHT_ZONES = [
  { id: 'guard', label: 'GUARD', min: 0, max: 0.24, defaultWeight: 0.14, key: '1' },
  { id: 'top12', label: 'TOP 12', min: 0.24, max: 0.40, defaultWeight: 0.32, key: '2' },
  { id: 'tee', label: 'DRAW (TEE)', min: 0.40, max: 0.56, defaultWeight: 0.48, key: '3' },
  { id: 'back8', label: 'BACK 8', min: 0.56, max: 0.70, defaultWeight: 0.63, key: '4' },
  { id: 'hit', label: 'HIT & ROLL', min: 0.70, max: 0.82, defaultWeight: 0.76, key: '5' },
  { id: 'takeout', label: 'TAKE-OUT', min: 0.82, max: 0.92, defaultWeight: 0.87, key: '6' },
  { id: 'peel', label: 'PEEL', min: 0.92, max: 1.0, defaultWeight: 0.97, key: '7' },
];

export const TEAMS = {
  crimson: {
    id: 'crimson',
    name: 'CRIMSON',
    ring: '#e03232',
    ringHighlight: '#ff7770',
    ringShadow: '#851319',
    handle: '#f34942',
    sweater: '#9f2027',
    trim: '#f7e6c4',
    cap: '#3d0e11',
  },
  amber: {
    id: 'amber',
    name: 'AMBER',
    ring: '#f2b705',
    ringHighlight: '#ffe57a',
    ringShadow: '#9e6900',
    handle: '#ffcb24',
    sweater: '#c78c08',
    trim: '#241c13',
    cap: '#2d2316',
  },
};

export const HOUSE_COLORS = {
  ring12: '#1b4f7c',
  ring8: '#f2f7fb',
  ring4: '#b92d38',
  button: '#fafcfe',
  brassPin: '#d8b058',
};

export function opposingTeam(teamId) {
  return teamId === 'crimson' ? 'amber' : 'crimson';
}

export function zoneForWeight(weight) {
  const w = Math.max(0, Math.min(1, weight));
  for (const zone of WEIGHT_ZONES) {
    if (w >= zone.min && w <= zone.max) return zone;
  }
  return WEIGHT_ZONES[WEIGHT_ZONES.length - 1];
}

export function speedForWeight(weight) {
  const w = Math.max(0, Math.min(1, weight));
  // Calibrated curve: 0..0.70 spans delicate guard/draw/back-8 finesse;
  // 0.70..1.00 ramps smoothly into firm hit-and-roll, take-out, and peel speed.
  if (w <= 0.7) {
    const t = w / 0.7;
    return 228 + t * 139;
  }
  const t = (w - 0.7) / 0.3;
  return 367 + (0.65 * t + 0.35 * t * t) * (SPEED_MAX - 367);
}

export function weightForSpeed(speed) {
  const target = Math.max(SPEED_MIN, Math.min(SPEED_MAX, speed));
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) * 0.5;
    if (speedForWeight(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

export function distanceCm(px) {
  return px * CM_PER_PX;
}
