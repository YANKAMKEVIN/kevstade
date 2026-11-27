import { FACILITY_LABELS, MAX_FACILITY, STADIUM_CAPACITY, facilityCost, formatMoney, upgradeFacility, wageBill } from '../../career/finance';
import { MAX_SQUAD, buyPlayer, marketList, refusalReason, sellPlayer } from '../../career/market';
import { fullName, overall } from '../../career/players';
import type { Facilities } from '../../career/types';
import { myClub } from '../../career/world';
import type { App } from '../../game/app';
import type { Role } from '../../match/types';
import { artUrl } from '../art';
import { esc, toast } from '../dom';
import { POS_LABEL, clubCell, ovrBadge, posBadge, potentialStars } from '../fmt';

export function marketTab(app: App): string {
  const st = app.career;
  const me = myClub(st);
  const filter = (app.ui.marketPos as Role | 'ALL' | undefined) ?? 'ALL';
  const all = marketList(st).filter((e) => filter === 'ALL' || e.player.pos === filter);
  const stars = all.filter((e) => e.player.star);
  const list = all.filter((e) => !e.player.star).slice(0, 40);
  const offers = st.news.filter((n) => n.offer && !n.read);
  return `
    ${offers.length ? `<div class="col-12 panel panel--accent"><h3 class="h3">OFFRES REÇUES</h3>${offers
      .map((n) => {
        const p = st.players[n.offer!.playerId];
        if (!p || p.clubId !== st.clubId) return '';
        return `<div class="news-item"><i class="ic offre"></i><div class="grow"><b>${esc(st.clubs[n.offer!.fromClub]?.name ?? '?')}</b> propose <b>${formatMoney(n.offer!.fee)}</b> pour ${esc(fullName(p))} (${overall(p)})</div>
          <button class="btn btn--small" data-act="accept-offer" data-n="${n.id}">ACCEPTER</button><button class="btn btn--ghost btn--small" data-act="reject-offer" data-n="${n.id}">REFUSER</button></div>`;
      })
      .join('')}</div>` : ''}
    ${stars.length ? `<div class="col-12 panel"><h3 class="h3">LES STARS DISPONIBLES</h3><div class="cards">${stars
      .map((e) => {
        const p = e.player;
        const img = artUrl(`star_${p.star}`);
        const refus = refusalReason(st, p);
        return `<div class="card"><div class="row">${img ? `<div class="player-portrait" style="background-image:url('${img}')"></div>` : ''}<div class="grow"><div class="card__name">${esc(fullName(p))}</div><div class="small muted">${POS_LABEL[p.pos]} · ${p.age} ans</div>${ovrBadge(overall(p))} ${potentialStars(p)}</div></div>
          <div class="small">Prime ${formatMoney(e.price)} · salaire ${formatMoney(e.wage)}</div>
          ${refus ? `<div class="small" style="color:var(--corail)">${esc(refus)}</div>` : `<button class="btn btn--small" data-act="buy" data-id="${p.id}">RECRUTER</button>`}</div>`;
      })
      .join('')}</div></div>` : ''}
    <div class="col-12 panel">
      <div class="row" style="margin-bottom:8px"><h3 class="h3 grow" style="margin:0">MARCHÉ DES TRANSFERTS</h3><span class="small muted">${me.squad.length}/${MAX_SQUAD} joueurs · caisse ${formatMoney(st.balance)}</span>
        <div class="seg">${(['ALL', 'GK', 'DEF', 'MID', 'ATT'] as const).map((r) => `<button class="${filter === r ? 'on' : ''}" data-act="market-pos" data-r="${r}">${r === 'ALL' ? 'Tous' : POS_LABEL[r]}</button>`).join('')}</div></div>
      <div class="scroll-x"><table class="t" data-testid="market"><tr><th>Poste</th><th>Joueur</th><th>Club</th><th class="num">Note</th><th>Potentiel</th><th class="num">Prix</th><th class="num">Salaire</th><th></th></tr>
      ${list
        .map((e) => {
          const p = e.player;
          const refus = refusalReason(st, p);
          return `<tr><td>${posBadge(p.pos)}</td><td><b>${esc(fullName(p))}</b><div class="small muted">${p.age} ans${p.listed ? ' · listé' : ''}</div></td><td>${e.from ? clubCell(e.from, 18, true) : '<span class="chip">Libre</span>'}</td><td class="num">${ovrBadge(overall(p))}</td><td>${potentialStars(p)}</td>
            <td class="num">${formatMoney(e.price)}</td><td class="num">${formatMoney(e.wage)}</td>
            <td>${refus ? '<span class="small muted" title="' + esc(refus) + '">Refuse</span>' : `<button class="btn btn--small" data-act="buy" data-id="${p.id}" ${e.price > st.balance ? 'disabled' : ''}>ACHETER</button>`}</td></tr>`;
        })
        .join('')}</table></div>
      <p class="small muted">Mettez vos joueurs en vente depuis l'effectif : les offres arrivent après les matchs.</p>
    </div>`;
}

export function clubTab(app: App): string {
  const st = app.career;
  const me = myClub(st);
  const keys = Object.keys(FACILITY_LABELS) as (keyof Facilities)[];
  return `
    <div class="col-8 panel"><h3 class="h3">INFRASTRUCTURES</h3><div class="cards">
      ${keys
        .map((k) => {
          const lvl = me.facilities[k];
          const cost = facilityCost(lvl);
          return `<div class="card"><div class="card__name">${FACILITY_LABELS[k].name}</div><div class="small muted">${FACILITY_LABELS[k].effect}</div>
            <div style="color:var(--jaune);letter-spacing:3px">${'■'.repeat(lvl)}<span style="opacity:.25">${'■'.repeat(MAX_FACILITY - lvl)}</span></div>
            ${k === 'stadium' ? `<div class="small">${STADIUM_CAPACITY[lvl]!.toLocaleString('fr-FR')} places</div>` : ''}
            ${cost === null ? '<span class="chip chip--jaune">NIVEAU MAX</span>' : `<button class="btn btn--small" data-act="upgrade" data-k="${k}" ${cost > st.balance ? 'disabled' : ''}>AMÉLIORER · ${formatMoney(cost)}</button>`}</div>`;
        })
        .join('')}</div></div>
    <div class="col-4 panel"><h3 class="h3">FINANCES</h3>
      <table class="t"><tr><td>Caisse</td><td class="num">${formatMoney(st.balance)}</td></tr>
      <tr><td>Salaires par match</td><td class="num">${formatMoney(wageBill(st, me))}</td></tr>
      <tr><td>Confiance du président</td><td class="num">${st.board}%</td></tr>
      <tr><td>Réputation</td><td class="num">${me.reputation}</td></tr></table>
      <p class="small muted">Recettes : billetterie à domicile, primes de coupe, classement final et sponsor de début de saison.</p></div>`;
}

export function registerMarket(app: App): void {
  app.on('market-pos', (el) => {
    app.ui.marketPos = el.dataset.r;
    app.refresh();
  });
  app.on('buy', (el) => {
    const r = buyPlayer(app.career, el.dataset.id!);
    if (r.ok) {
      app.sound.confirm();
      toast('Transfert conclu !', 'bonne');
      app.persist();
    } else {
      app.sound.error();
      toast(r.reason ?? 'Transfert impossible', 'mauvaise');
    }
    app.refresh();
  });
  app.on('accept-offer', (el) => {
    const st = app.career;
    const n = st.news.find((x) => x.id === Number(el.dataset.n));
    if (!n?.offer) return;
    const r = sellPlayer(st, n.offer.playerId, n.offer.fromClub, n.offer.fee);
    n.read = true;
    toast(r.ok ? `Vendu pour ${formatMoney(n.offer.fee)}` : (r.reason ?? 'Offre caduque'), r.ok ? 'bonne' : 'mauvaise');
    app.persist();
    app.refresh();
  });
  app.on('reject-offer', (el) => {
    const n = app.career.news.find((x) => x.id === Number(el.dataset.n));
    if (n) n.read = true;
    app.persist();
    app.refresh();
  });
  app.on('upgrade', (el) => {
    const r = upgradeFacility(app.career, el.dataset.k as keyof Facilities);
    if (r.ok) {
      app.sound.confirm();
      toast('Travaux terminés !', 'bonne');
      app.persist();
    } else toast(r.reason ?? 'Impossible', 'mauvaise');
    app.refresh();
  });
}
