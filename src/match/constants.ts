/** Dimensions et réglages physiques du terrain d'arène (unités ≈ mètres). */
export const PITCH = {
  length: 96,
  width: 58,
  goalWidth: 13,
  goalHeight: 3.4,
  goalDepth: 3,
  boxDepth: 15,
  boxWidth: 30,
  centerRadius: 8,
} as const;

export const HALF_L = PITCH.length / 2;
export const HALF_W = PITCH.width / 2;
export const GOAL_HALF = PITCH.goalWidth / 2;

export const PHYS = {
  dt: 1 / 60,
  gravity: 26,
  airDrag: 0.12,
  groundFriction: 0.9,
  wallBounce: 0.62,
  groundBounce: 0.5,
  playerRadius: 1.1,
  ballRadius: 0.34,
  controlRadius: 1.9,
  dribbleOffset: 1.25,
  /** Vitesse de course de base (m/s) pour une stat de 50. */
  baseRun: 7.4,
  sprintBonus: 1.32,
  accel: 30,
  keeperReach: 2.9,
  keeperReachHigh: 2.7,
  kickCooldown: 0.32,
  tackleDuration: 0.5,
  tackleSpeed: 15,
  stunAfterMissedTackle: 0.55,
  stunAfterTackled: 0.7,
  maxCharge: 0.9,
  staminaDrainSprint: 0.2,
  staminaRegen: 0.08,
} as const;

/** Nombre de joueurs par équipe sur le terrain (gardien inclus). */
export const TEAM_SIZE = 5;

export const ECLAIR = {
  perPass: 0.07,
  perTackle: 0.14,
  perSave: 0.2,
  perShotOnTarget: 0.05,
  shotSpeed: 46,
} as const;
