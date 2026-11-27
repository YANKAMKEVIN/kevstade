import { formatMoney } from '../../career/finance';
import { canRemove, releasePlayer, renewContract } from '../../career/market';
import { fullName, marketValue, overall, playerName } from '../../career/players';
import { ATTRS, type Player, type TrainingFocus } from '../../career/types';
import { autoLineup, myClub } from '../../career/world';
import { FORMATIONS, FORMATION_IDS } from '../../match/geometry';
import type { Formation, Mentality } from '../../match/types';
import type { App } from '../../game/app';
import { artUrl } from '../art';
import { esc, toast } from '../dom';
import { ATTR_LABEL, POS_LABEL, ovrBadge, posBadge, potentialStars } from '../fmt';

const TRAINING: [TrainingFocus, string, string][] = [
  ['equilibre', 'Équilibré', 'Progression générale'],
  ['attaque', 'Attaque', 'Tir et vitesse'],
  ['defense', 'Défense', 'Tacle et arrêts'],
  ['physique', 'Physique', 'Endurance et vitesse (plus de blessures)'],
  ['technique', 'Technique', 'Passe et tir'],
  ['repos', 'Repos', 'Meilleure forme, aucune progression'],
];

const MENTALITY: [Mentality, string][] = [
  ['defensive', 'Défensive'],
  ['equilibree', 'Équilibrée'],
  ['offensive', 'Offensive'],
];

function playerRow(app: App, p: Player, starter: boolean): string {
  const st = app.career;
  return `<tr class="click ${app.ui.selPlayer === p.id ? 'me' : ''}" data-act="sel-player" data-id="${p.id}" data-testid="player-${p.id}">
    <td>${posBadge(p.pos)}</td><td><b>${esc(fullName(p))}</b>${p.star ? ' <span class="chip chip--jaune">STAR</span>' : ''}${starter ? ' <span class="chip chip--turq">TIT.</span>' : ''}${p.injury ? ' <span class="chip chip--corail">BLESSÉ</span>' : ''}${p.listed ? ' <span class="chip">À VENDRE</span>' : ''}
    <div class="small muted">${p.age} ans · n°${p.number}</div></td>
    <td class="num">${ovrBadge(overall(p))}</td><td>${potentialStars(p)}</td>
    <td class="num">${p.season.apps}</td><td class="num">${p.season.goals}</td>
    <td class="num">${formatMoney(p.wage)}</td><td class="num">${p.contract} an${p.contract > 1 ? 's' : ''}</td></tr>${st ? '' : ''}`;
}

export function squadTab(app: App): string {
  const st = app.career;
  const me = myClub(st);
  const order = { GK: 0, DEF: 1, MID: 2, ATT: 3 };
  const players = me.squad.map((id) => st.players[id]!).sort((a, b) => order[a.pos] - order[b.pos] || overall(b) - overall(a));
  const sel = app.ui.selPlayer ? st.players[app.ui.selPlayer as string] : undefined;
  return `
    <div class="col-8 panel"><div class="row"><h3 class="h3 grow" style="margin:0">EFFECTIF · ${players.length} JOUEURS</h3><span class="small muted">Masse salariale : ${formatMoney(players.reduce((t, p) => t + p.wage, 0))} / match</span></div>
      <div class="scroll-x"><table class="t" data-testid="squad"><tr><th>Poste</th><th>Joueur</th><th class="num">Note</th><th>Potentiel</th><th class="num">MJ</th><th class="num">Buts</th><th class="num">Salaire</th><th class="num">Contrat</th></tr>
      ${players.map((p) => playerRow(app, p, me.lineup.includes(p.id))).join('')}</table></div></div>
    <div class="col-4">${sel && sel.clubId === st.clubId ? playerCard(app, sel) : '<div class="panel muted">Touchez un joueur pour voir sa fiche.</div>'}</div>`;
}

export function playerCard(_app: App, p: Player): string {
  const portrait = p.star ? artUrl(`star_${p.star}`) : null;
  return `<div class="panel panel--accent" data-testid="player-card">
    <div class="row">${portrait ? `<div class="player-portrait" style="background-image:url('${portrait}')"></div>` : ''}
      <div class="grow"><div class="h2" style="margin:0">${esc(fullName(p))}</div><div class="muted small">${POS_LABEL[p.pos]} · ${p.age} ans · forme ${Math.round(p.form * 100)}%</div><div style="margin-top:4px">${ovrBadge(overall(p))} ${potentialStars(p)}</div></div></div>
    <div class="attrs" style="margin-top:12px">${ATTRS.map((a) => `<span>${ATTR_LABEL[a]}</span><div class="bar"><i style="width:${p.attrs[a]}%"></i></div><b>${p.attrs[a]}</b>`).join('')}</div>
    <div class="small muted" style="margin-top:10px">Valeur ${formatMoney(marketValue(p))} · salaire ${formatMoney(p.wage)} · contrat ${p.contract} an(s)<br>Carrière : ${p.career.reduce((t, c) => t + c.apps, 0) + p.season.apps} matchs, ${p.career.reduce((t, c) => t + c.goals, 0) + p.season.goals} buts</div>
    <div class="row" style="margin-top:12px">
      <button class="btn btn--small" data-act="renew" data-id="${p.id}">PROLONGER 3 ANS</button>
      <button class="btn btn--ghost btn--small" data-act="toggle-list" data-id="${p.id}">${p.listed ? 'RETIRER DE LA VENTE' : 'METTRE EN VENTE'}</button>
      <button class="btn btn--corail btn--small" data-act="release" data-id="${p.id}">LIBÉRER</button>
    </div></div>`;
}

export function tacticsTab(app: App): string {
  const st = app.career;
  const me = myClub(st);
  const roles = FORMATIONS[me.formation].roles;
  const spots = FORMATIONS[me.formation].spots;
  const pick = app.ui.pickSlot as number | undefined;
  const bench = me.squad.filter((id) => !me.lineup.includes(id)).map((id) => st.players[id]!);
  return `
    <div class="col-8 panel"><h3 class="h3">COMPOSITION · ${me.formation}</h3>
      <p class="small muted" style="margin-top:0">Touchez un titulaire puis un remplaçant (ou un autre titulaire) pour les échanger.</p>
      <div class="pitch-mini" data-testid="lineup">
        ${me.lineup
          .map((id, i) => {
            const p = st.players[id]!;
            const sp = spots[i]!;
            const role = roles[i]!;
            const fit = overall({ pos: role, attrs: p.attrs });
            return `<button class="slot ${pick === i ? 'pick' : ''}" style="left:${(sp.x + 1) * 50}%;top:${(sp.y + 1) * 50}%" data-act="slot" data-i="${i}">
              <span class="dot" style="background:${role === 'GK' ? me.keeperKit : me.kit.primary};color:${role === 'GK' ? '#0b1230' : me.kit.secondary}">${p.number}</span>
              <span class="nm">${esc(playerName(p))} · ${fit}${p.pos !== role ? ' ⚠' : ''}</span></button>`;
          })
          .join('')}
      </div>
      <h4 class="h3" style="margin-top:14px;font-size:18px">REMPLAÇANTS</h4>
      <div class="row">${bench.map((p) => `<button class="chip" style="padding:6px 10px" data-act="bench" data-id="${p.id}">${POS_LABEL[p.pos]} · ${esc(playerName(p))} · ${overall(p)}${p.injury ? ' 🚑' : ''}</button>`).join('') || '<span class="muted small">Aucun</span>'}</div>
      <div class="row" style="margin-top:12px"><button class="btn btn--ghost btn--small" data-act="auto-lineup">COMPOSITION AUTOMATIQUE</button></div>
    </div>
    <div class="col-4">
      <div class="panel"><h3 class="h3">FORMATION</h3><div class="seg">${FORMATION_IDS.map((f) => `<button class="${f === me.formation ? 'on' : ''}" data-act="formation" data-f="${f}">${f}</button>`).join('')}</div>
        <h3 class="h3" style="margin-top:14px">MENTALITÉ</h3><div class="seg">${MENTALITY.map(([m, l]) => `<button class="${m === me.mentality ? 'on' : ''}" data-act="mentality" data-m="${m}">${l}</button>`).join('')}</div></div>
      <div class="panel" style="margin-top:14px"><h3 class="h3">ENTRAÎNEMENT</h3>
        ${TRAINING.map(([id, l, d]) => `<button class="card ${st.training === id ? 'sel' : ''}" style="width:100%;margin-bottom:6px;padding:10px" data-act="training" data-t="${id}"><b>${l}</b><span class="small muted">${d}</span></button>`).join('')}</div>
    </div>`;
}

export function registerSquad(app: App): void {
  app.on('sel-player', (el) => {
    app.ui.selPlayer = el.dataset.id;
    app.refresh();
  });
  app.on('renew', (el) => {
    const r = renewContract(app.career, el.dataset.id!);
    if (r.ok) toast(`Contrat prolongé : ${formatMoney(r.wage)} par match`, 'bonne');
    app.persist();
    app.refresh();
  });
  app.on('toggle-list', (el) => {
    const p = app.career.players[el.dataset.id!];
    if (p) p.listed = !p.listed;
    app.persist();
    app.refresh();
  });
  app.on('release', (el) => {
    const st = app.career;
    if (!canRemove(st)) {
      toast('Effectif trop court pour libérer un joueur', 'mauvaise');
      return;
    }
    if (app.ui.confirmRelease !== el.dataset.id) {
      app.ui.confirmRelease = el.dataset.id;
      const p = st.players[el.dataset.id!]!;
      toast(`Indemnité : ${formatMoney(p.wage * 4 * p.contract)}. Touchez LIBÉRER à nouveau pour confirmer.`, 'mauvaise');
      return;
    }
    const r = releasePlayer(st, el.dataset.id!);
    if (!r.ok) toast(r.reason ?? 'Impossible', 'mauvaise');
    app.ui.selPlayer = null;
    app.persist();
    app.refresh();
  });
  app.on('slot', (el) => {
    const i = Number(el.dataset.i);
    const pick = app.ui.pickSlot as number | undefined;
    const me = myClub(app.career);
    if (pick !== undefined && pick !== i) {
      const a = me.lineup[pick]!;
      me.lineup[pick] = me.lineup[i]!;
      me.lineup[i] = a;
      app.ui.pickSlot = undefined;
      app.persist();
    } else app.ui.pickSlot = pick === i ? undefined : i;
    app.refresh();
  });
  app.on('bench', (el) => {
    const pick = app.ui.pickSlot as number | undefined;
    if (pick === undefined) {
      toast('Touchez d\'abord un titulaire sur le terrain', 'info');
      return;
    }
    const me = myClub(app.career);
    me.lineup[pick] = el.dataset.id!;
    app.ui.pickSlot = undefined;
    app.persist();
    app.refresh();
  });
  app.on('auto-lineup', () => {
    autoLineup(app.career, myClub(app.career));
    app.persist();
    app.refresh();
  });
  app.on('formation', (el) => {
    const me = myClub(app.career);
    me.formation = el.dataset.f as Formation;
    autoLineup(app.career, me);
    app.persist();
    app.refresh();
  });
  app.on('mentality', (el) => {
    myClub(app.career).mentality = el.dataset.m as Mentality;
    app.persist();
    app.refresh();
  });
  app.on('training', (el) => {
    app.career.training = el.dataset.t as TrainingFocus;
    app.persist();
    app.refresh();
  });
}
