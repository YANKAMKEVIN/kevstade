import { describe, expect, it } from 'vitest';
import { MAX_SQUAD, MIN_SQUAD, aiSignings, askingPrice, buyPlayer, canRemove, freeNumber, generateOffers, marketList, refusalReason, releasePlayer, renewContract, sellPlayer, wageDemand } from '../src/career/market';
import { fairWage, marketValue, overall } from '../src/career/players';
import { setObjectives } from '../src/career/season';
import { clubsInDivision, createCareer, myClub } from '../src/career/world';
import { createRng } from '../src/core/rng';
import type { CareerState } from '../src/career/types';

const fresh = (seed = 21): CareerState => {
  const st = createCareer({ seed, managerName: 'Test', clubId: 'fc-quartier-nord' });
  setObjectives(st);
  return st;
};

describe('mercato : marché', () => {
  it('la liste ne contient jamais nos propres joueurs', () => {
    const st = fresh();
    for (const e of marketList(st)) expect(e.player.clubId).not.toBe(st.clubId);
  });

  it('les joueurs prêts à signer passent avant les refus, puis par note décroissante', () => {
    const st = fresh();
    const list = marketList(st);
    const refused = list.map((e) => !!refusalReason(st, e.player));
    const firstRefusal = refused.indexOf(true);
    if (firstRefusal >= 0) expect(refused.slice(firstRefusal).every(Boolean)).toBe(true);
    const ok = list.filter((e) => !refusalReason(st, e.player));
    for (let i = 1; i < ok.length; i++) expect(overall(ok[i - 1]!.player)).toBeGreaterThanOrEqual(overall(ok[i]!.player));
  });

  it('les clubs continentaux ne vendent que leurs joueurs listés', () => {
    const st = fresh();
    for (const e of marketList(st)) if (e.from && e.from.division < 0) expect(e.player.listed).toBe(true);
  });

  it('un agent libre coûte bien moins que sa valeur ; un non-listé plus que sa valeur', () => {
    const st = fresh();
    const free = Object.values(st.players).find((p) => !p.clubId && !p.star)!;
    expect(askingPrice(st, free)).toBeLessThan(marketValue(free));
    const owned = Object.values(st.players).find((p) => p.clubId && p.clubId !== st.clubId && !p.listed)!;
    expect(askingPrice(st, owned)).toBeGreaterThan(marketValue(owned));
    // Prix arrondis au millier.
    expect(askingPrice(st, owned) % 1000).toBe(0);
  });

  it('les stars exigent un salaire plus élevé qu’un joueur ordinaire', () => {
    const st = fresh();
    const star = Object.values(st.players).find((p) => p.star)!;
    const plain = { ...star, star: undefined };
    expect(wageDemand(st, star)).toBeGreaterThan(wageDemand(st, plain));
    expect(wageDemand(st, star) % 50).toBe(0);
  });

  it('le plafond des recrues monte avec la division du club', () => {
    const st = fresh();
    const star = Object.values(st.players).find((p) => p.star)!;
    expect(refusalReason(st, star)).toBeTruthy();
    myClub(st).division = 0;
    myClub(st).reputation = 99;
    expect(refusalReason(st, star)).toBeNull();
  });
});

describe('mercato : achats', () => {
  it('acheter à un club IA : transfert complet de part et d’autre', () => {
    const st = fresh();
    st.balance = 50_000_000;
    myClub(st).division = 0;
    myClub(st).reputation = 99;
    const seller = clubsInDivision(st, 2)[0]!;
    const id = seller.squad.find((x) => seller.lineup.includes(x))!;
    const p = st.players[id]!;
    const price = askingPrice(st, p);
    const sellerBudget = seller.budget;
    expect(buyPlayer(st, id).ok).toBe(true);
    expect(seller.squad).not.toContain(id);
    expect(seller.lineup).not.toContain(id);
    expect(seller.lineup.length).toBeGreaterThanOrEqual(Math.min(5, seller.squad.length));
    expect(seller.budget).toBe(sellerBudget + price);
    expect(p.clubId).toBe(st.clubId);
    expect(p.listed).toBe(false);
    expect(p.contract).toBe(3);
    expect(st.news.at(-1)!.title).toMatch(/Signature/);
  });

  it('la recrue reçoit un numéro libre', () => {
    const st = fresh();
    st.balance = 10_000_000;
    const target = marketList(st).find((e) => !refusalReason(st, e.player))!;
    buyPlayer(st, target.player.id);
    const numbers = myClub(st).squad.map((id) => st.players[id]!.number);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it('acheter un joueur introuvable ou déjà à nous est refusé', () => {
    const st = fresh();
    st.balance = 1e9;
    expect(buyPlayer(st, 'inexistant').ok).toBe(false);
    expect(buyPlayer(st, myClub(st).squad[0]!).ok).toBe(false);
  });

  it('freeNumber saute les numéros pris', () => {
    const st = fresh();
    const me = myClub(st);
    const n = freeNumber(st, me);
    expect(me.squad.map((id) => st.players[id]!.number)).not.toContain(n);
    expect(n).toBeGreaterThanOrEqual(2);
  });

  it('le marché permet d’atteindre exactement l’effectif maximal, pas plus', () => {
    const st = fresh();
    st.balance = 1e10;
    let guard = 0;
    while (myClub(st).squad.length < MAX_SQUAD && guard++ < 30) {
      const e = marketList(st).find((x) => !refusalReason(st, x.player));
      if (!e) break;
      expect(buyPlayer(st, e.player.id).ok).toBe(true);
    }
    expect(myClub(st).squad.length).toBe(MAX_SQUAD);
    const next = marketList(st).find((x) => !refusalReason(st, x.player));
    if (next) expect(buyPlayer(st, next.player.id).ok).toBe(false);
  });
});

describe('mercato : ventes, libérations, contrats', () => {
  it('vendre un joueur titulaire recompose notre équipe', () => {
    const st = fresh();
    const me = myClub(st);
    const starter = me.lineup[2]!;
    const buyer = clubsInDivision(st, 1)[0]!;
    expect(sellPlayer(st, starter, buyer.id, 100_000).ok).toBe(true);
    expect(me.lineup).not.toContain(starter);
    expect(me.lineup).toHaveLength(5);
    expect(buyer.budget).toBeDefined();
  });

  it('une offre caduque (joueur parti, club inconnu) est refusée', () => {
    const st = fresh();
    const me = myClub(st);
    const id = me.squad[4]!;
    const buyer = clubsInDivision(st, 1)[0]!;
    expect(sellPlayer(st, id, 'club-fantome', 1000).ok).toBe(false);
    expect(sellPlayer(st, id, buyer.id, 1000).ok).toBe(true);
    expect(sellPlayer(st, id, buyer.id, 1000).reason).toMatch(/caduque/);
  });

  it('on ne descend jamais sous l’effectif minimal', () => {
    const st = fresh();
    const me = myClub(st);
    const buyer = clubsInDivision(st, 1)[0]!;
    st.balance = 1e9;
    while (canRemove(st)) expect(releasePlayer(st, me.squad.at(-1)!).ok).toBe(true);
    expect(me.squad.length).toBe(MIN_SQUAD);
    expect(sellPlayer(st, me.squad[0]!, buyer.id, 1).ok).toBe(false);
    expect(releasePlayer(st, me.squad[0]!).ok).toBe(false);
  });

  it('libérer coûte 4 salaires par année de contrat restante', () => {
    const st = fresh();
    const p = st.players[myClub(st).squad[5]!]!;
    p.contract = 2;
    st.balance = 1e6;
    const cost = p.wage * 8;
    expect(releasePlayer(st, p.id).ok).toBe(true);
    expect(st.balance).toBe(1e6 - cost);
    expect(p.clubId).toBeNull();
  });

  it('libérer sans pouvoir payer l’indemnité est refusé', () => {
    const st = fresh();
    const p = st.players[myClub(st).squad[5]!]!;
    p.contract = 3;
    st.balance = 0;
    expect(releasePlayer(st, p.id).reason).toMatch(/Fonds/);
    expect(p.clubId).toBe(st.clubId);
  });

  it('prolonger : contrat de 3 ans, salaire au moins juste et en hausse', () => {
    const st = fresh();
    const p = st.players[myClub(st).squad[1]!]!;
    const before = p.wage;
    p.contract = 1;
    const r = renewContract(st, p.id);
    expect(r.ok).toBe(true);
    expect(p.contract).toBe(3);
    expect(p.wage).toBeGreaterThan(before);
    expect(p.wage).toBeGreaterThanOrEqual(fairWage(p));
    expect(renewContract(st, 'inconnu').ok).toBe(false);
  });
});

describe('mercato : clubs IA', () => {
  it('les offres reçues visent nos joueurs, sans doublon non lu', () => {
    const st = fresh();
    for (const id of myClub(st).squad) st.players[id]!.listed = true;
    const rng = createRng(4);
    for (let i = 0; i < 20; i++) generateOffers(st, rng);
    const offers = st.news.filter((n) => n.offer && !n.read);
    expect(offers.length).toBeGreaterThan(0);
    const ids = offers.map((n) => n.offer!.playerId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const n of offers) {
      expect(myClub(st).squad).toContain(n.offer!.playerId);
      expect(n.offer!.fromClub).not.toBe(st.clubId);
      expect(n.offer!.fee).toBeGreaterThan(0);
    }
  });

  it('les clubs IA complètent leur effectif avec des agents libres (jamais les stars)', () => {
    const st = fresh();
    const club = clubsInDivision(st, 3).find((c) => c.id !== st.clubId)!;
    while (club.squad.length > 7) {
      const id = club.squad.pop()!;
      club.lineup = club.lineup.filter((x) => x !== id);
      st.players[id]!.clubId = null;
    }
    const rng = createRng(9);
    for (let i = 0; i < 6; i++) aiSignings(st, rng);
    expect(club.squad.length).toBeGreaterThan(7);
    for (const id of club.squad) {
      expect(st.players[id]!.clubId).toBe(club.id);
      expect(st.players[id]!.star).toBeUndefined();
    }
    expect(myClub(st).squad.length).toBe(myClub(fresh()).squad.length);
  });
});
