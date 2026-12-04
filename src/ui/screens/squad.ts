import { formatMoney } from '../../career/finance';
import { MAX_SQUAD, canRemove, releasePlayer, renewContract } from '../../career/market';
import { fullName, marketValue, overall, playerName } from '../../career/players';
import { ATTRS, type Player, type TrainingFocus } from '../../career/types';
import { autoLineup, myClub } from '../../career/world';
import { FORMATIONS, FORMATION_IDS } from '../../match/geometry';
import type { Formation, Mentality } from '../../match/types';
import type { App } from '../../game/app';
import { tenueDe } from '../album/portrait';
import { caseVide, vignetteJoueur, type Etiquette } from '../album/vignette';
import { esc, toast } from '../dom';
import { ATTR_LABEL, POS_LABEL, ovrBadge, potentialStars } from '../fmt';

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

/** Étiquettes collées en travers d'une vignette de l'effectif. */
function etiquettes(p: Player, starter: boolean): Etiquette[] {
  const out: Etiquette[] = [];
  if (p.injury) out.push({ texte: 'BLESSÉ', ton: 'rouge' });
  else if (starter) out.push({ texte: 'TITULAIRE' });
  if (p.listed) out.push({ texte: 'À L\'ÉCHANGE', ton: 'blanc' });
  return out;
}

/** Page de l'effectif : une vignette par joueur, puis les cases encore vides jusqu'à l'effectif maximal. */
export function squadTab(app: App): string {
  const st = app.career;
  const me = myClub(st);
  const order = { GK: 0, DEF: 1, MID: 2, ATT: 3 };
  const players = me.squad.map((id) => st.players[id]!).sort((a, b) => order[a.pos] - order[b.pos] || overall(b) - overall(a));
  const sel = app.ui.selPlayer ? st.players[app.ui.selPlayer as string] : undefined;
  const vides = Array.from({ length: Math.max(0, MAX_SQUAD - players.length) }, (_, i) => caseVide(players.length + i + 1, 'À coller', 'data-act="tab" data-tab="mercato"'));
  return `
    <div class="col-8 panel"><div class="row"><h3 class="h3">EFFECTIF · ${players.length} / ${MAX_SQUAD} COLLÉS</h3><span class="spacer"></span><span class="small muted">Masse salariale : ${formatMoney(players.reduce((t, p) => t + p.wage, 0))} / match</span></div>
      <div class="planche" data-testid="squad">
      ${players
        .map((p, i) =>
          vignetteJoueur(p, {
            tenue: tenueDe(me, p),
            n: i + 1,
            attrs: `data-act="sel-player" data-id="${p.id}" data-testid="player-${p.id}"`,
            selected: app.ui.selPlayer === p.id,
            etiquettes: etiquettes(p, me.lineup.includes(p.id)),
            legende: `${p.age} ans · ${p.season.goals} but${p.season.goals > 1 ? 's' : ''}`,
          }),
        )
        .join('')}${vides.join('')}</div></div>
    <div class="col-4">${sel && sel.clubId === st.clubId ? playerCard(app, sel) : '<div class="panel muted">Touche une vignette pour voir la fiche du joueur.</div>'}</div>`;
}

export function playerCard(app: App, p: Player): string {
  const me = myClub(app.career);
  return `<div class="panel fiche" data-testid="player-card">
    <div class="fiche__haut">${vignetteJoueur(p, { tenue: tenueDe(me, p), n: p.number })}
      <div class="grow"><div class="h2">${esc(fullName(p))}</div><div class="muted small">${POS_LABEL[p.pos]} · ${p.age} ans · n°${p.number} · forme ${Math.round(p.form * 100)}%</div><div class="fiche__note">${ovrBadge(overall(p))} ${potentialStars(p)}</div>
      <div class="small">Cette saison : ${p.season.apps} match${p.season.apps > 1 ? 's' : ''}, ${p.season.goals} but${p.season.goals > 1 ? 's' : ''}</div></div></div>
    <div class="attrs">${ATTRS.map((a) => `<span>${ATTR_LABEL[a]}</span><div class="bar"><i style="width:${p.attrs[a]}%"></i></div><b>${p.attrs[a]}</b>`).join('')}</div>
    <div class="small muted">Valeur ${formatMoney(marketValue(p))} · salaire ${formatMoney(p.wage)} · contrat ${p.contract} an(s)<br>Carrière : ${p.career.reduce((t, c) => t + c.apps, 0) + p.season.apps} matchs, ${p.career.reduce((t, c) => t + c.goals, 0) + p.season.goals} buts</div>
    <div class="row">
      <button class="btn btn--small" data-act="renew" data-id="${p.id}">PROLONGER 3 ANS</button>
      <button class="btn btn--blanc btn--small" data-act="toggle-list" data-id="${p.id}">${p.listed ? 'RETIRER DE L\'ÉCHANGE' : 'METTRE À L\'ÉCHANGE'}</button>
      <button class="btn btn--rouge btn--small" data-act="release" data-id="${p.id}">DÉCOLLER</button>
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
      <p class="small muted">Touche un titulaire puis un remplaçant (ou un autre titulaire) pour les échanger.</p>
      <div class="pitch-mini" data-testid="lineup"><div class="pitch-mini__zone">
        ${me.lineup
          .map((id, i) => {
            const p = st.players[id]!;
            const sp = spots[i]!;
            const role = roles[i]!;
            const fit = overall({ pos: role, attrs: p.attrs });
            return `<button class="slot ${pick === i ? 'pick' : ''}" style="left:${(sp.x + 1) * 50}%;top:${(sp.y + 1) * 50}%" data-act="slot" data-i="${i}">
              <span class="dot" style="background:${role === 'GK' ? me.keeperKit : me.kit.primary};color:${role === 'GK' ? '#0f2b5b' : me.kit.secondary}">${p.number}</span>
              <span class="nm">${esc(p.last)} · ${fit}${p.pos !== role ? ' ⚠' : ''}</span></button>`;
          })
          .join('')}
      </div></div>
      <h4 class="h4">REMPLAÇANTS</h4>
      <div class="row">${bench.map((p) => `<button class="chip chip--banc" data-act="bench" data-id="${p.id}">${POS_LABEL[p.pos]} · ${esc(playerName(p))} · ${overall(p)}${p.injury ? ' ✚' : ''}</button>`).join('') || '<span class="muted small">Aucun</span>'}</div>
      <div class="row"><button class="btn btn--blanc btn--small" data-act="auto-lineup">COMPOSITION AUTOMATIQUE</button></div>
    </div>
    <div class="col-4">
      <div class="panel"><h3 class="h3">FORMATION</h3><div class="seg">${FORMATION_IDS.map((f) => `<button class="${f === me.formation ? 'on' : ''}" data-act="formation" data-f="${f}">${f}</button>`).join('')}</div>
        <h3 class="h3">MENTALITÉ</h3><div class="seg">${MENTALITY.map(([m, l]) => `<button class="${m === me.mentality ? 'on' : ''}" data-act="mentality" data-m="${m}">${l}</button>`).join('')}</div></div>
      <div class="panel"><h3 class="h3">ENTRAÎNEMENT</h3>
        ${TRAINING.map(([id, l, d]) => `<button class="card card--ligne ${st.training === id ? 'sel' : ''}" data-act="training" data-t="${id}"><b>${l}</b><span class="small muted">${d}</span></button>`).join('')}</div>
    </div>`;
}

export function registerSquad(app: App): void {
  app.on('sel-player', (el) => {
    app.ui.selPlayer = el.dataset.id;
    app.refresh();
    // Sur un téléphone, la fiche est sous la planche : on l'amène à l'écran.
    app.root.querySelector('[data-testid=player-card]')?.scrollIntoView({ block: 'nearest' });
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
      toast(`Indemnité : ${formatMoney(p.wage * 4 * p.contract)}. Touche DÉCOLLER à nouveau pour confirmer.`, 'mauvaise');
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
      toast('Touche d\'abord un titulaire sur le terrain', 'info');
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
