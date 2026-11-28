import { createRng } from '../core/rng';
import { clamp, dist, norm } from '../core/vec';
import { HALF_L, HALF_W, PHYS } from './constants';
import { carryBall, owner, rand, resolveTackle, tryPickup } from './actions';
import { aiThink } from './ai';
import { stepBall } from './ball';
import { FORMATIONS, attackDir, other, spotToWorld } from './geometry';
import { humanControl } from './human';
import { keeperSave, keeperThink } from './keeper';
import {
  NO_INPUT,
  type MatchConfig,
  type MatchPlayer,
  type MatchState,
  type PadInput,
  type Side,
  type TeamSetup,
  type TeamStats,
} from './types';

const emptyStats = (): TeamStats => ({ shots: 0, onTarget: 0, passes: 0, tackles: 0, possessionTime: 0, saves: 0 });

export function createMatch(home: TeamSetup, away: TeamSetup, config: MatchConfig): MatchState {
  if (home.players.length !== 5 || away.players.length !== 5) throw new Error('5 joueurs par équipe');
  const teams: [TeamSetup, TeamSetup] = [home, away];
  const players: MatchPlayer[] = [];
  teams.forEach((t, side) => {
    t.players.forEach((setup, i) => {
      players.push({
        idx: players.length,
        side: side as Side,
        setup: { ...setup, role: FORMATIONS[t.formation].roles[i] ?? setup.role },
        pos: { x: 0, y: 0 },
        vel: { x: 0, y: 0 },
        facing: side === 0 ? 0 : Math.PI,
        action: 'none',
        actionTime: 0,
        actionDir: { x: 0, y: 0 },
        kickCooldown: 0,
        energy: 1,
        charge: 0,
        charging: false,
        runPhase: 0,
        target: { x: 0, y: 0 },
      });
    });
  });
  const s: MatchState = {
    config,
    teams,
    players,
    ball: {
      pos: { x: 0, y: 0 },
      z: 0,
      vel: { x: 0, y: 0 },
      vz: 0,
      spin: 0,
      ownerId: -1,
      lastTouch: -1,
      lastTouchSide: 0,
      eclair: false,
      shotOnTarget: false,
    },
    phase: 'kickoff',
    phaseTime: 0,
    half: 1,
    clock: 0,
    score: [0, 0],
    goals: [],
    stats: [emptyStats(), emptyStats()],
    eclair: [0, 0],
    kickoffSide: firstKickoff(config.seed),
    controlled: config.humanSide === 1 ? 9 : 4,
    events: [],
    rngState: createRng(config.seed ^ 0x5bd1e995).state(),
    tick: 0,
    shootout: null,
    prevInput: { ...NO_INPUT },
    keeperTried: [false, false],
    aiTimer: players.map(() => 0),
  };
  resetKickoff(s);
  s.events.push({ type: 'whistle', kind: 'start' });
  return s;
}

/** Camp qui donne le coup d'envoi du match (tirage au sort déterministe). */
export function firstKickoff(seed: number): Side {
  return createRng(seed).chance(0.5) ? 0 : 1;
}

/** Replace tout le monde pour un coup d'envoi. */
export function resetKickoff(s: MatchState): void {
  for (const p of s.players) {
    const spot = FORMATIONS[s.teams[p.side].formation].spots[p.idx % 5]!;
    const w = spotToWorld({ x: Math.min(spot.x, -0.1), y: spot.y }, p.side);
    p.pos = w;
    p.vel = { x: 0, y: 0 };
    p.facing = p.side === 0 ? 0 : Math.PI;
    p.action = 'none';
    p.actionTime = 0;
    p.kickCooldown = 0;
    p.charge = 0;
    p.charging = false;
  }
  const kicker = s.players.find((p) => p.side === s.kickoffSide && p.idx % 5 === 4)!;
  kicker.pos = { x: -attackDir(kicker.side) * 1.4, y: 0 };
  const b = s.ball;
  b.pos = { x: 0, y: 0 };
  b.vel = { x: 0, y: 0 };
  b.z = 0;
  b.vz = 0;
  b.spin = 0;
  b.eclair = false;
  b.shotOnTarget = false;
  b.ownerId = kicker.idx;
  b.lastTouch = kicker.idx;
  b.lastTouchSide = kicker.side;
  s.aiTimer = s.players.map(() => 0.3);
  if (s.config.humanSide !== null) {
    const hs = s.config.humanSide;
    s.controlled = s.kickoffSide === hs ? kicker.idx : s.players.find((p) => p.side === hs && p.idx % 5 === 3)!.idx;
  }
  s.phase = 'kickoff';
  s.phaseTime = 0;
}

/** Minute affichée (0–90, puis prolongation jusqu'à 120). */
export function matchMinute(s: MatchState): number {
  const frac = clamp(s.clock / s.config.halfSeconds, 0, 1);
  if (s.half === 1) return Math.floor(frac * 45);
  if (s.half === 2) return 45 + Math.floor(frac * 45);
  return 90 + Math.floor(clamp(s.clock / (s.config.halfSeconds * 0.5), 0, 1) * 30);
}

/** Avance le match d'un pas fixe. Les événements de l'image sont dans s.events. */
export function stepMatch(s: MatchState, input: PadInput | null, dt = PHYS.dt): void {
  s.events = [];
  s.tick++;
  s.phaseTime += dt;
  const pad = input ?? NO_INPUT;

  switch (s.phase) {
    case 'goal':
      movePlayers(s, dt, true);
      stepBall(s, dt);
      if (s.phaseTime > 2.6) afterGoal(s);
      break;
    case 'halftime':
      if (s.phaseTime > 1.5) {
        s.half = 2;
        s.clock = 0;
        // Seconde période : coup d'envoi pour le camp qui ne l'a pas donné en première,
        // quels que soient les buts marqués entre-temps.
        s.kickoffSide = other(firstKickoff(s.config.seed));
        resetKickoff(s);
        s.events.push({ type: 'whistle', kind: 'start' });
      }
      break;
    case 'fulltime':
      break;
    case 'kickoff':
      if (s.phaseTime > 0.9) {
        s.phase = 'play';
        s.phaseTime = 0;
      }
      think(s, pad, dt, true, input !== null);
      movePlayers(s, dt, false);
      carryBall(s);
      break;
    case 'play':
      s.clock += dt;
      think(s, pad, dt, false, input !== null);
      movePlayers(s, dt, false);
      updateBall(s, dt);
      // Un but marqué à la dernière seconde garde sa célébration : le sifflet attend la reprise.
      if (s.phase === 'play') checkClock(s);
      break;
  }
  s.prevInput = { ...pad };
}

/** humanActive : faux quand aucune entrée n'est fournie (l'IA joue alors aussi pour le camp humain). */
function think(s: MatchState, pad: PadInput, dt: number, frozen: boolean, humanActive: boolean): void {
  const carrier = owner(s);
  if (carrier) s.stats[carrier.side].possessionTime += dt;
  for (const p of s.players) {
    p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    s.aiTimer[p.idx] = (s.aiTimer[p.idx] ?? 0) - (p.setup.role === 'GK' && carrier?.idx === p.idx ? 0 : dt);
    if (p.actionTime > 0) {
      p.actionTime -= dt;
      if (p.actionTime <= 0) {
        if (p.action === 'tackle') {
          p.action = 'stunned';
          p.actionTime = PHYS.stunAfterMissedTackle * 0.5;
        } else {
          p.action = 'none';
          p.actionTime = 0;
        }
      }
    }
    if (frozen && carrier?.idx !== p.idx) {
      p.target = { x: p.pos.x, y: p.pos.y };
      continue;
    }
    if (frozen && carrier?.idx === p.idx && s.phaseTime < 0.9) {
      // Coup d'envoi : on attend le coup de sifflet.
      p.target = { x: p.pos.x, y: p.pos.y };
      continue;
    }
    let sprint = false;
    if (p.setup.role === 'GK' && carrier?.idx !== p.idx) keeperThink(s, p);
    else if (humanActive && s.config.humanSide === p.side && s.controlled === p.idx) sprint = humanControl(s, p, pad, dt);
    else sprint = aiThink(s, p, dt).sprint;
    (p as MatchPlayer & { sprinting?: boolean }).sprinting = sprint;
  }
  if (humanActive && s.config.humanSide !== null) autoSwitch(s, pad);
}

/** Change automatiquement le joueur contrôlé quand un autre est bien mieux placé. */
function autoSwitch(s: MatchState, pad: PadInput): void {
  const hs = s.config.humanSide as Side;
  const carrier = owner(s);
  if (carrier?.side === hs) return;
  const cur = s.players[s.controlled]!;
  const passEdge = pad.pass && !s.prevInput.pass;
  let best = cur;
  let bd = Infinity;
  for (const p of s.players) {
    if (p.side !== hs || p.setup.role === 'GK') continue;
    const d = dist(p.pos, s.ball.pos);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  const curD = dist(cur.pos, s.ball.pos);
  if (best.idx !== cur.idx && (passEdge || curD > bd + 14) && cur.action !== 'tackle') s.controlled = best.idx;
}

function movePlayers(s: MatchState, dt: number, celebrate: boolean): void {
  const half2 = s.half >= 2 ? 0.94 : 1;
  for (const p of s.players) {
    const st = p.setup.stats;
    if (p.action === 'tackle') {
      const f = Math.pow(0.18, dt);
      p.vel.x *= f;
      p.vel.y *= f;
      if (resolveTackle(s, p)) p.actionTime = Math.min(p.actionTime, 0.15);
    } else if (p.action === 'stunned' || p.action === 'kick') {
      const f = Math.pow(0.02, dt);
      p.vel.x *= f;
      p.vel.y *= f;
    } else {
      const sprinting = (p as MatchPlayer & { sprinting?: boolean }).sprinting === true && p.energy > 0.05;
      let max = PHYS.baseRun * (0.72 + st.speed / 180) * half2 * (0.75 + p.energy * 0.25);
      if (p.setup.role === 'GK') max *= p.action === 'dive' ? 2.2 : 0.95;
      if (sprinting) max *= PHYS.sprintBonus;
      if (s.ball.ownerId === p.idx) max *= 0.88;
      if (p.charging) max *= 0.55;
      if (celebrate) max *= 0.5;
      const dx = p.target.x - p.pos.x;
      const dy = p.target.y - p.pos.y;
      const dd = Math.hypot(dx, dy);
      const want = dd < 0.3 ? 0 : Math.min(max, dd * 3);
      const dir = norm(dx, dy);
      const ax = dir.x * want - p.vel.x;
      const ay = dir.y * want - p.vel.y;
      const am = Math.hypot(ax, ay);
      const step = PHYS.accel * dt * (p.action === 'dive' ? 2.5 : 1);
      if (am > step) {
        p.vel.x += (ax / am) * step;
        p.vel.y += (ay / am) * step;
      } else {
        p.vel.x += ax;
        p.vel.y += ay;
      }
      const drain = sprinting ? PHYS.staminaDrainSprint * (1.4 - st.stamina / 120) : -PHYS.staminaRegen;
      p.energy = clamp(p.energy - drain * dt, 0, 1);
    }
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    const sp = Math.hypot(p.vel.x, p.vel.y);
    if (sp > 0.6 && p.action !== 'tackle' && !(p.setup.role === 'GK' && p.action === 'dive')) {
      p.facing = Math.atan2(p.vel.y, p.vel.x);
    }
    p.runPhase += sp * dt * 1.6;
    p.pos.x = clamp(p.pos.x, -HALF_L - 1, HALF_L + 1);
    p.pos.y = clamp(p.pos.y, -HALF_W + 0.6, HALF_W - 0.6);
  }
  // Séparation douce entre joueurs.
  const r2 = PHYS.playerRadius * 2;
  for (let i = 0; i < s.players.length; i++) {
    for (let j = i + 1; j < s.players.length; j++) {
      const a = s.players[i]!;
      const b = s.players[j]!;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < r2) {
        const push = (r2 - d) / 2;
        a.pos.x -= (dx / d) * push;
        a.pos.y -= (dy / d) * push;
        b.pos.x += (dx / d) * push;
        b.pos.y += (dy / d) * push;
      }
    }
  }
}

function updateBall(s: MatchState, dt: number): void {
  // Pression au contact : un défenseur collé au porteur peut chiper le ballon.
  const carrier = owner(s);
  if (carrier) {
    for (const o of s.players) {
      if (o.side === carrier.side || o.setup.role === 'GK' || o.action !== 'none') continue;
      if (dist(o.pos, s.ball.pos) < 1.0 && rand(s) < (o.setup.stats.tackle / 100) * 1.1 * dt) {
        s.ball.ownerId = -1;
        s.ball.vel = { x: (s.ball.pos.x - carrier.pos.x) * 4, y: (s.ball.pos.y - carrier.pos.y) * 4 };
        carrier.kickCooldown = 0.4;
        break;
      }
    }
  }
  carryBall(s);
  const out = stepBall(s, dt);
  for (const k of s.players) if (k.setup.role === 'GK') keeperSave(s, k);
  tryPickup(s);
  if (out.kind === 'goal') scoreGoal(s, out.side);
}

function scoreGoal(s: MatchState, side: Side): void {
  s.score[side]++;
  const scorerIdx = s.ball.lastTouchSide === side ? s.ball.lastTouch : -1;
  const scorer = scorerIdx >= 0 ? s.players[scorerIdx] : undefined;
  const minute = matchMinute(s);
  const eclair = s.ball.eclair;
  s.goals.push({ side, scorer: scorerIdx, scorerName: scorer ? scorer.setup.name : 'c.s.c.', minute, eclair });
  s.events.push({ type: 'goal', side, scorer: scorerIdx, minute, eclair });
  s.phase = 'goal';
  s.phaseTime = 0;
  s.kickoffSide = other(side);
  for (const p of s.players) {
    if (p.side === side && p.setup.role !== 'GK') {
      p.action = 'celebrate';
      p.actionTime = 2.4;
    }
  }
  if (s.half === 3) {
    // But en or.
    s.phase = 'goal';
  }
}

function afterGoal(s: MatchState): void {
  if (s.half === 3) {
    endMatch(s);
    return;
  }
  resetKickoff(s);
}

function checkClock(s: MatchState): void {
  const limit = s.half === 3 ? s.config.halfSeconds * 0.5 : s.config.halfSeconds;
  if (s.clock < limit) return;
  if (s.half === 1) {
    s.phase = 'halftime';
    s.phaseTime = 0;
    s.events.push({ type: 'whistle', kind: 'half' });
    return;
  }
  if (s.half === 2 && s.config.knockout && s.score[0] === s.score[1]) {
    s.half = 3;
    s.clock = 0;
    s.kickoffSide = other(s.kickoffSide);
    resetKickoff(s);
    s.events.push({ type: 'whistle', kind: 'half' });
    return;
  }
  endMatch(s);
}

function endMatch(s: MatchState): void {
  if (s.config.knockout && s.score[0] === s.score[1]) s.shootout = runShootout(s);
  s.phase = 'fulltime';
  s.phaseTime = 0;
  s.events.push({ type: 'whistle', kind: 'end' });
}

/** Séance de tirs au but (5 tirs puis mort subite), simulée selon tireurs et gardiens. */
export function runShootout(s: MatchState): [number, number] {
  const res: [number, number] = [0, 0];
  const kicker = (side: Side, n: number): MatchPlayer => {
    const outfield = s.players.filter((p) => p.side === side && p.setup.role !== 'GK').sort((a, b) => b.setup.stats.shot - a.setup.stats.shot);
    return outfield[n % outfield.length]!;
  };
  const keeper = (side: Side): MatchPlayer => s.players.find((p) => p.side === side && p.setup.role === 'GK')!;
  for (let n = 0; n < 30; n++) {
    for (const side of [0, 1] as Side[]) {
      const k = kicker(side, n);
      const gk = keeper(other(side));
      const p = clamp(0.74 + (k.setup.stats.shot - gk.setup.stats.keeper) / 300, 0.5, 0.92);
      if (rand(s) < p) res[side]++;
    }
    if (n >= 4 && res[0] !== res[1]) break;
    if (n < 4) {
      const left = 4 - n;
      if (res[0] > res[1] + left || res[1] > res[0] + left) break;
    }
  }
  if (res[0] === res[1]) res[rand(s) < 0.5 ? 0 : 1]++;
  return res;
}

/** Vainqueur : 0, 1 ou null pour un nul. */
export function matchWinner(s: MatchState): Side | null {
  if (s.score[0] !== s.score[1]) return s.score[0] > s.score[1] ? 0 : 1;
  if (s.shootout) return s.shootout[0] > s.shootout[1] ? 0 : 1;
  return null;
}

/** Simule le match entier sans rendu (tests, bot, matchs IA). */
export function simulateFull(s: MatchState, maxSteps = 200000): MatchState {
  let n = 0;
  while (s.phase !== 'fulltime' && n++ < maxSteps) stepMatch(s, null);
  return s;
}
