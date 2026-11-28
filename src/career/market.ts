import type { Rng } from '../core/rng';
import { addNews } from './news';
import { fairWage, fullName, marketValue, overall } from './players';
import { DIVISION_LEVEL, autoLineup } from './world';
import type { CareerState, Club, Player } from './types';

export const MAX_SQUAD = 14;
export const MIN_SQUAD = 7;

export interface MarketEntry {
  player: Player;
  price: number;
  wage: number;
  /** null si libre. */
  from: Club | null;
}

/** Prix demandé : les clubs vendent plus cher ce qu'ils n'ont pas listé. */
export function askingPrice(_st: CareerState, p: Player): number {
  const v = marketValue(p);
  if (!p.clubId) return Math.round((v * 0.35) / 1000) * 1000;
  return Math.round((v * (p.listed ? 1 : 1.6)) / 1000) * 1000;
}

export function wageDemand(_st: CareerState, p: Player): number {
  const base = Math.max(p.wage, fairWage(p));
  return Math.round((base * (p.star ? 1.6 : 1.1)) / 50) * 50;
}

/**
 * Le joueur accepte-t-il de signer ? Les grands joueurs refusent les petites divisions.
 * Renvoie la raison du refus le cas échéant.
 */
export function refusalReason(st: CareerState, p: Player): string | null {
  const club = st.clubs[st.clubId]!;
  const div = Math.max(0, club.division);
  const limit = (DIVISION_LEVEL[div] ?? 43) + 16 + club.reputation / 10;
  if (overall(p) > limit) return `${fullName(p)} refuse de jouer en ${div === 0 ? 'Ligue Éclair avec un club aussi modeste' : `division ${div + 1}`}.`;
  return null;
}

/** Liste du marché : agents libres, joueurs listés et quelques cibles dans les autres clubs. */
export function marketList(st: CareerState): MarketEntry[] {
  const out: MarketEntry[] = [];
  for (const p of Object.values(st.players)) {
    if (p.clubId === st.clubId) continue;
    const from = p.clubId ? (st.clubs[p.clubId] ?? null) : null;
    if (from && from.division < 0 && !p.listed) continue;
    if (!p.clubId || p.listed || (from && from.squad.length > 9 && Number(p.id.slice(1)) % 4 === st.season % 4)) {
      out.push({ player: p, price: askingPrice(st, p), wage: wageDemand(st, p), from });
    }
  }
  // Les joueurs prêts à signer d'abord, puis par note.
  return out.sort((a, b) => Number(!!refusalReason(st, a.player)) - Number(!!refusalReason(st, b.player)) || overall(b.player) - overall(a.player));
}

export function freeNumber(st: CareerState, club: Club): number {
  const used = new Set(club.squad.map((id) => st.players[id]?.number));
  for (let n = 2; n < 99; n++) if (!used.has(n)) return n;
  return 99;
}

export function buyPlayer(st: CareerState, id: string): { ok: boolean; reason?: string } {
  const p = st.players[id];
  const me = st.clubs[st.clubId]!;
  if (!p || p.clubId === st.clubId) return { ok: false, reason: 'Joueur introuvable' };
  if (me.squad.length >= MAX_SQUAD) return { ok: false, reason: `Effectif complet (${MAX_SQUAD} joueurs maximum)` };
  const refusal = refusalReason(st, p);
  if (refusal) return { ok: false, reason: refusal };
  const price = askingPrice(st, p);
  if (st.balance < price) return { ok: false, reason: 'Fonds insuffisants' };
  st.balance -= price;
  const from = p.clubId ? st.clubs[p.clubId] : undefined;
  if (from) {
    from.squad = from.squad.filter((x) => x !== id);
    from.lineup = from.lineup.filter((x) => x !== id);
    from.budget += price;
    autoLineup(st, from);
  }
  p.wage = wageDemand(st, p);
  p.clubId = st.clubId;
  p.contract = 3;
  p.listed = false;
  p.number = freeNumber(st, me);
  me.squad.push(id);
  addNews(st, `Signature : ${fullName(p)}`, `${fullName(p)} rejoint ${me.name} pour ${Math.round(price / 1000)} k₵.`, 'bonne');
  return { ok: true };
}

export function canRemove(st: CareerState): boolean {
  return st.clubs[st.clubId]!.squad.length > MIN_SQUAD;
}

/** Vend un joueur au club qui a fait l'offre. */
export function sellPlayer(st: CareerState, id: string, toClubId: string, fee: number): { ok: boolean; reason?: string } {
  const p = st.players[id];
  const me = st.clubs[st.clubId]!;
  const to = st.clubs[toClubId];
  if (!p || p.clubId !== st.clubId || !to) return { ok: false, reason: 'Offre caduque' };
  if (!canRemove(st)) return { ok: false, reason: `Il faut garder au moins ${MIN_SQUAD} joueurs` };
  // L'offre a pu vieillir : le club acheteur doit encore avoir les fonds et une place.
  if (to.budget < fee) return { ok: false, reason: `Offre caduque : ${to.name} n'a plus les fonds` };
  if (to.squad.length >= MAX_SQUAD) return { ok: false, reason: `Offre caduque : l'effectif de ${to.name} est complet` };
  me.squad = me.squad.filter((x) => x !== id);
  me.lineup = me.lineup.filter((x) => x !== id);
  st.balance += fee;
  to.budget -= fee;
  to.squad.push(id);
  p.clubId = to.id;
  p.listed = false;
  p.number = freeNumber(st, to);
  autoLineup(st, to);
  if (me.lineup.length < 5) autoLineup(st, me);
  return { ok: true };
}

/** Libère un joueur (indemnité : 4 salaires par année de contrat restante). */
export function releasePlayer(st: CareerState, id: string): { ok: boolean; reason?: string } {
  const p = st.players[id];
  const me = st.clubs[st.clubId]!;
  if (!p || p.clubId !== st.clubId) return { ok: false };
  if (!canRemove(st)) return { ok: false, reason: `Il faut garder au moins ${MIN_SQUAD} joueurs` };
  const cost = p.wage * 4 * Math.max(0, p.contract);
  if (st.balance < cost) return { ok: false, reason: 'Fonds insuffisants pour l\'indemnité' };
  st.balance -= cost;
  me.squad = me.squad.filter((x) => x !== id);
  me.lineup = me.lineup.filter((x) => x !== id);
  p.clubId = null;
  p.listed = false;
  if (me.lineup.length < 5) autoLineup(st, me);
  return { ok: true };
}

export function renewContract(st: CareerState, id: string): { ok: boolean; wage: number } {
  const p = st.players[id];
  if (!p || p.clubId !== st.clubId) return { ok: false, wage: 0 };
  p.wage = Math.round((Math.max(p.wage, fairWage(p)) * 1.12) / 50) * 50;
  p.contract = 3;
  return { ok: true, wage: p.wage };
}

/** Après chaque match : des clubs font des offres pour nos joueurs listés (ou nos meilleurs, parfois). */
export function generateOffers(st: CareerState, rng: Rng): void {
  const me = st.clubs[st.clubId]!;
  for (const id of me.squad) {
    const p = st.players[id]!;
    const chance = p.listed ? 0.45 : 0.025;
    if (!rng.chance(chance)) continue;
    const ovr = overall(p);
    const buyers = Object.values(st.clubs).filter(
      (c) =>
        c.id !== me.id &&
        c.division >= 0 &&
        c.budget > marketValue(p) * 0.8 &&
        c.squad.length < MAX_SQUAD &&
        (DIVISION_LEVEL[c.division] ?? 0) <= ovr + 8,
    );
    if (buyers.length === 0) continue;
    const buyer = rng.pick(buyers);
    // Un club ne propose jamais plus que son budget (sinon il finirait dans le rouge).
    const fee = Math.min(
      Math.round((marketValue(p) * rng.range(p.listed ? 0.75 : 1.1, p.listed ? 1.1 : 1.5)) / 1000) * 1000,
      Math.floor(buyer.budget / 1000) * 1000,
    );
    if (st.news.some((n) => n.offer?.playerId === id && !n.read)) continue;
    addNews(st, `Offre pour ${fullName(p)}`, `${buyer.name} propose ${Math.round(fee / 1000)} k₵ pour ${fullName(p)}.`, 'offre', { playerId: id, fromClub: buyer.id, fee });
  }
}

/** Les clubs IA complètent leurs effectifs avec des agents libres. */
export function aiSignings(st: CareerState, rng: Rng): void {
  const free = Object.values(st.players).filter((p) => !p.clubId);
  for (const c of Object.values(st.clubs)) {
    if (c.id === st.clubId || c.squad.length >= 10 || free.length === 0) continue;
    const lvl = c.division >= 0 ? (DIVISION_LEVEL[c.division] ?? 50) : 80;
    const cands = free.filter((p) => !p.star && Math.abs(overall(p) - lvl) < 12);
    if (cands.length === 0) continue;
    const p = rng.pick(cands);
    p.clubId = c.id;
    p.listed = false;
    p.number = freeNumber(st, c);
    c.squad.push(p.id);
    free.splice(free.indexOf(p), 1);
    autoLineup(st, c);
  }
}
