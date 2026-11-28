import { describe, expect, it } from 'vitest';
import { MAX_SQUAD, MIN_SQUAD, buyPlayer, generateOffers, marketList, refusalReason, releasePlayer, sellPlayer } from '../src/career/market';
import { currentEvent, endSeason, playEvent, setObjectives } from '../src/career/season';
import type { CareerState } from '../src/career/types';
import { clubsInDivision, createCareer, myClub } from '../src/career/world';
import { createRng, type Rng } from '../src/core/rng';

/**
 * Mercato IA : propriétés vérifiées sur plusieurs saisons, avec un manager « bot » qui
 * achète, met en vente, accepte toutes les offres et libère des joueurs au hasard.
 * Après chaque rendez-vous, le monde doit rester cohérent et plafonné.
 */

interface Stats {
  bought: number;
  sold: number;
  refusedOffers: number;
  released: number;
}

function checkWorld(st: CareerState, where: string): void {
  const owner = new Map<string, string>();
  for (const c of Object.values(st.clubs)) {
    const ctx = `${where} · ${c.name}`;
    // Effectifs : pas de doublon, chaque joueur existe et appartient bien au club.
    expect(new Set(c.squad).size, `${ctx} : doublon dans l'effectif`).toBe(c.squad.length);
    for (const id of c.squad) {
      const p = st.players[id];
      expect(p, `${ctx} : joueur ${id} inexistant`).toBeDefined();
      expect(p!.clubId, `${ctx} : ${id} rattaché à un autre club`).toBe(c.id);
      expect(owner.has(id), `${ctx} : ${id} dans deux effectifs`).toBe(false);
      owner.set(id, c.id);
    }
    // Plafonds : toujours de quoi aligner cinq joueurs, jamais plus que la limite.
    expect(c.squad.length, `${ctx} : effectif trop court`).toBeGreaterThanOrEqual(5);
    expect(c.squad.length, `${ctx} : effectif au-delà du plafond`).toBeLessThanOrEqual(MAX_SQUAD);
    // Titulaires : cinq joueurs distincts de l'effectif.
    expect(c.lineup.length, `${ctx} : composition incomplète`).toBe(5);
    expect(new Set(c.lineup).size).toBe(5);
    for (const id of c.lineup) expect(c.squad, `${ctx} : titulaire hors effectif`).toContain(id);
    if (c.id !== st.clubId) {
      // Budgets des clubs IA : finis et jamais négatifs.
      expect(Number.isFinite(c.budget), `${ctx} : budget non fini`).toBe(true);
      expect(c.budget, `${ctx} : budget négatif`).toBeGreaterThanOrEqual(0);
    }
  }
  // Tout joueur rattaché à un club figure dans son effectif.
  for (const p of Object.values(st.players)) if (p.clubId) expect(owner.get(p.id), `${where} : ${p.id} absent de l'effectif de son club`).toBe(p.clubId);
  expect(Number.isFinite(st.balance)).toBe(true);
}

/** Actions du bot entre deux rendez-vous (comme un joueur via l'interface). */
function botTurn(st: CareerState, rng: Rng, stats: Stats): void {
  const me = st.clubs[st.clubId]!;
  // Des fonds généreux une fois sur trois : le bot vide les clubs IA de leurs joueurs.
  if (rng.chance(0.33)) st.balance += 3_000_000;
  // Offres reçues : il accepte tout (comme le bouton ACCEPTER).
  for (const n of st.news) {
    if (!n.offer || n.read) continue;
    const r = sellPlayer(st, n.offer.playerId, n.offer.fromClub, n.offer.fee);
    n.read = true;
    if (r.ok) stats.sold++;
    else stats.refusedOffers++;
  }
  // Achats : jusqu'à deux joueurs prêts à signer et abordables.
  for (let k = 0; k < 2; k++) {
    const list = marketList(st).filter((e) => !refusalReason(st, e.player) && e.price <= st.balance);
    if (list.length === 0 || me.squad.length >= MAX_SQUAD) break;
    const e = list[Math.floor(rng.next() * Math.min(list.length, 12))]!;
    if (buyPlayer(st, e.player.id).ok) stats.bought++;
  }
  // Mise en vente de quelques joueurs (déclenche des offres), libérations occasionnelles.
  for (const id of me.squad) if (rng.chance(0.2)) st.players[id]!.listed = true;
  if (rng.chance(0.15) && me.squad.length > MIN_SQUAD) {
    const id = me.squad[Math.floor(rng.next() * me.squad.length)]!;
    if (!me.lineup.includes(id) && releasePlayer(st, id).ok) stats.released++;
  }
}

function runSeasons(seed: number, clubId: string, seasons: number): Stats {
  const st = createCareer({ seed, managerName: 'Bot', clubId });
  setObjectives(st);
  const rng = createRng(seed ^ 0xabcdef);
  const stats: Stats = { bought: 0, sold: 0, refusedOffers: 0, released: 0 };
  checkWorld(st, `graine ${seed}, départ`);
  for (let s = 0; s < seasons; s++) {
    while (!st.seasonOver) {
      botTurn(st, rng, stats);
      checkWorld(st, `graine ${seed}, saison ${st.season}, avant ${currentEvent(st)?.label ?? '?'}`);
      playEvent(st);
      checkWorld(st, `graine ${seed}, saison ${st.season}, après rendez-vous ${st.eventIndex}`);
    }
    endSeason(st);
    checkWorld(st, `graine ${seed}, bilan de la saison ${st.season - 1}`);
  }
  return stats;
}

describe('mercato IA : plafonds tenus sur plusieurs saisons (tests de propriété)', () => {
  it.each([
    [11, 'fc-quartier-nord'],
    [2027, 'fc-quartier-nord'],
    [77, 'jeunesse-pre-vert'],
  ])('graine %i (%s) : effectifs, budgets et rattachements cohérents sur 3 saisons', (seed, clubId) => {
    const stats = runSeasons(seed, clubId, 3);
    // Le bot a réellement fait vivre le marché.
    expect(stats.bought).toBeGreaterThan(5);
    expect(stats.sold).toBeGreaterThan(3);
  });
});

describe('mercato IA : corrections (budgets dans le rouge, effectifs au-delà du plafond)', () => {
  const fresh = (seed = 21): CareerState => {
    const st = createCareer({ seed, managerName: 'Test', clubId: 'fc-quartier-nord' });
    setObjectives(st);
    return st;
  };

  it('une offre ne dépasse jamais le budget du club acheteur, qui a de la place', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const st = fresh(seed);
      for (const id of myClub(st).squad) st.players[id]!.listed = true;
      // Budgets serrés : le tirage du montant (jusqu'à 1,5 fois la valeur) dépasserait souvent.
      for (const c of Object.values(st.clubs)) if (c.id !== st.clubId) c.budget = Math.min(c.budget, 120_000);
      const rng = createRng(seed);
      for (let i = 0; i < 30; i++) generateOffers(st, rng);
      for (const n of st.news) {
        if (!n.offer) continue;
        const buyer = st.clubs[n.offer.fromClub]!;
        expect(n.offer.fee).toBeLessThanOrEqual(buyer.budget);
        expect(n.offer.fee % 1000).toBe(0);
        expect(buyer.squad.length).toBeLessThan(MAX_SQUAD);
      }
    }
  });

  it('accepter une offre vieillie : refusée si l’acheteur n’a plus les fonds, rien ne bouge', () => {
    const st = fresh();
    const buyer = clubsInDivision(st, 2)[0]!;
    const id = myClub(st).squad.find((x) => !myClub(st).lineup.includes(x))!;
    buyer.budget = 50_000;
    const before = { balance: st.balance, squad: buyer.squad.length };
    const r = sellPlayer(st, id, buyer.id, 80_000);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/fonds/);
    expect(st.balance).toBe(before.balance);
    expect(buyer.budget).toBe(50_000);
    expect(buyer.squad).toHaveLength(before.squad);
    expect(st.players[id]!.clubId).toBe(st.clubId);
    expect(sellPlayer(st, id, buyer.id, 50_000).ok).toBe(true);
    expect(buyer.budget).toBe(0);
  });

  it('accepter une offre d’un club à l’effectif complet est refusé', () => {
    const st = fresh();
    const buyer = clubsInDivision(st, 2)[0]!;
    buyer.budget = 10_000_000;
    const spare = Object.values(st.players).filter((p) => !p.clubId && !p.star);
    while (buyer.squad.length < MAX_SQUAD) {
      const p = spare.pop()!;
      p.clubId = buyer.id;
      buyer.squad.push(p.id);
    }
    const id = myClub(st).squad.find((x) => !myClub(st).lineup.includes(x))!;
    const r = sellPlayer(st, id, buyer.id, 10_000);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/complet/);
    expect(buyer.squad).toHaveLength(MAX_SQUAD);
  });
});
