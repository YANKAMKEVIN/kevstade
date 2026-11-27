import { clamp, lerp } from '../core/vec';
import { HALF_L, HALF_W } from '../match/constants';

/** Vue de trois quarts orthographique : l'axe y du terrain est écrasé, la hauteur z remonte à l'écran. */
export const TILT = 0.6;
export const ZK = 0.9;

export interface Camera {
  x: number;
  y: number;
  /** Pixels par mètre. */
  s: number;
  w: number;
  h: number;
  shake: number;
  zoom: number;
}

export function createCamera(): Camera {
  return { x: 0, y: 0, s: 20, w: 800, h: 450, shake: 0, zoom: 1 };
}

/** Échelle : on montre environ 44 m de large, et toute la largeur du terrain en hauteur si possible. */
export function fitCamera(c: Camera, w: number, h: number): void {
  c.w = w;
  c.h = h;
  // Environ 50 m de large et 46 m de profondeur visibles, quel que soit le format d'écran.
  const byW = w / 50;
  const byH = h / (46 * TILT);
  c.s = Math.max(9, Math.min(byW, byH)) * c.zoom;
}

export function followCamera(c: Camera, tx: number, ty: number, dt: number): void {
  const k = 1 - Math.pow(0.02, dt);
  c.x = lerp(c.x, tx, k);
  c.y = lerp(c.y, ty, k);
  const halfVisX = c.w / 2 / c.s;
  const halfVisY = c.h / 2 / (c.s * TILT);
  const maxX = Math.max(0, HALF_L + 6 - halfVisX);
  const maxY = Math.max(0, HALF_W + 3 - halfVisY);
  c.x = clamp(c.x, -maxX, maxX);
  c.y = clamp(c.y, -maxY - 2, maxY);
  c.shake = Math.max(0, c.shake - dt * 2.5);
}

export function sx(c: Camera, x: number): number {
  return (x - c.x) * c.s + c.w / 2;
}
export function sy(c: Camera, y: number, z = 0): number {
  return (y - c.y) * c.s * TILT + c.h / 2 - z * c.s * ZK;
}
