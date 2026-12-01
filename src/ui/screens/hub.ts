import { FORMATIONS } from '../../match/geometry';
import { CUP_ROUND_NAMES, STARS_ROUND_NAMES, fixtureWinner } from '../../career/calendar';
import { formatMoney } from '../../career/finance';
import { CUP_NAME, DIVISION_NAMES, DIVISION_SUBTITLES, STARS_NAME } from '../../career/names';
import { unreadCount } from '../../career/news';
import { overall, playerName } from '../../career/players';
import { teamStrength } from '../../career/quicksim';
import { currentEvent, userFixture } from '../../career/season';
import { PROMOTED, RELEGATED, positionOf, standings } from '../../career/table';
import type { CareerState, Fixture } from '../../career/types';
import { myClub } from '../../career/world';
import type { App } from '../../game/app';
import { artBg, stadiumArt } from '../art';
import { crestSvg } from '../crest';
import { esc, ordinal } from '../dom';
import { clubCell } from '../fmt';

export const TABS: [string, string][] = [
  ['accueil', 'Accueil'],
  ['effectif', 'Effectif'],
  ['tactique', 'Tactique'],
  ['mercato', 'Mercato'],
  ['classement', 'Classement'],
  ['coupes', 'Coupes'],
  ['club', 'Club'],
  ['palmares', 'Palmarès'],
  ['messages', 'Messages'],
];

export const TAB_ART: Record<string, string> = {
  accueil: 'bureau',
  effectif: 'vestiaire',
  tactique: 'bureau',
  mercato: 'mercato',
  classement: 'bureau',
  coupes: 'trophees',
  club: 'entrainement',
  palmares: 'trophees',
  messages: 'bureau',
};

/** Cadre du hub : bandeau du club, onglets, contenu. */
export function hubFrame(app: App, body: string): string {
  const st = app.career;
  const me = myClub(st);
  const pos = positionOf(st, st.clubId);
  const unread = unreadCount(st);
  return `
  <section class="screen hub" style="${artBg(TAB_ART[app.tab] ?? 'bureau', 0.78)};background-attachment:fixed">
    <div class="hub__head"><header class="hub__top">
      <div class="hub__club">${crestSvg(me.crest, 44, me.name)}<div style="min-width:0"><div class="n">${esc(me.name)}</div><div class="d">${DIVISION_NAMES[me.division]} · Saison ${st.season} · ${ordinal(pos)}</div></div></div>
      <div class="hub__stats">
        <div><div class="v" data-testid="balance">${formatMoney(st.balance)}</div><div class="l">Caisse</div></div>
        <div class="hide-sm"><div class="v">${st.board}%</div><div class="l">Président</div></div>
        <div class="hide-sm"><div class="v">${Math.round(teamStrength(st, me))}</div><div class="l">Force</div></div>
      </div>
      <button class="btn btn--ghost btn--small" data-act="hub-options" aria-label="Options">⚙</button>
      <button class="btn btn--ghost btn--small" data-act="hub-quit" data-testid="quit">MENU</button>
    </header>
    <nav class="tabs">${TABS.map(([id, label]) => `<button class="tab ${app.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}" data-testid="tab-${id}">${label}${id === 'messages' && unread ? `<span class="badge">${unread}</span>` : ''}</button>`).join('')}</nav></div>
    <div class="hub__body">${body}</div>
  </section>`;
}

function compLabel(f: Fixture, st: CareerState): string {
  if (f.comp === 'league') return `${DIVISION_NAMES[st.clubs[st.clubId]!.division]} · Journée ${f.round}`;
  if (f.comp === 'cup') return `${CUP_NAME} · ${CUP_ROUND_NAMES[f.round - 1]}`;
  return `${STARS_NAME} · ${STARS_ROUND_NAMES[f.round - 1]}`;
}

export function homeTab(app: App): string {
  const st = app.career;
  const me = myClub(st);
  const ev = currentEvent(st);
  const f = userFixture(st);
  let next = '';
  if (st.seasonOver) {
    next = `<div class="next" style="${artBg('trophees', 0.5)}"><div class="next__comp">FIN DE SAISON ${st.season}</div><div style="grid-column:1/-1" class="h2">LE BILAN VOUS ATTEND</div><div class="next__actions"><button class="btn btn--big" data-act="season-end" data-testid="season-end">VOIR LE BILAN</button></div></div>`;
  } else if (f && ev) {
    const home = st.clubs[f.home]!;
    const away = st.clubs[f.away]!;
    const art = stadiumArt(home.division < 0 ? 0 : home.division, f.comp === 'stars' && f.round === 3);
    next = `<div class="next" style="${artBg(art, 0.45)}" data-testid="next-match">
      <div class="next__comp">${esc(compLabel(f, st))} · ${f.home === st.clubId ? 'DOMICILE' : 'EXTÉRIEUR'}</div>
      <div class="next__team">${crestSvg(home.crest, 72, home.name)}<div class="n">${esc(home.name)}</div><div class="small muted">Force ${Math.round(teamStrength(st, home))}</div></div>
      <div class="next__vs">VS</div>
      <div class="next__team">${crestSvg(away.crest, 72, away.name)}<div class="n">${esc(away.name)}</div><div class="small muted">Force ${Math.round(teamStrength(st, away))}</div></div>
      <div class="next__actions"><button class="btn btn--big" data-act="play-match" data-testid="play-match">JOUER LE MATCH</button><button class="btn btn--ghost" data-act="sim-match" data-testid="sim-match">SIMULER</button></div>
    </div>`;
  } else if (ev) {
    next = `<div class="next" style="${artBg('vestiaire', 0.55)}"><div class="next__comp">${esc(ev.label)}</div><div style="grid-column:1/-1">Votre club n'est pas concerné par ce tour. Les autres matchs se jouent sans vous.</div><div class="next__actions"><button class="btn btn--big" data-act="sim-match" data-testid="advance">AVANCER</button></div></div>`;
  }
  const table = standings(st, me.division);
  const myIdx = table.findIndex((r) => r.clubId === st.clubId);
  const around = table.slice(Math.max(0, Math.min(myIdx - 2, table.length - 5)), Math.max(5, Math.min(table.length, myIdx + 3)));
  const lineup = me.lineup.map((id) => st.players[id]!).filter(Boolean);
  const progress = st.calendar.length ? st.eventIndex / st.calendar.length : 0;
  return `
    <div class="col-8">${next}
      <div class="panel" style="margin-top:14px"><div class="row"><h3 class="h3 grow" style="margin:0">SAISON ${st.season}</h3><span class="small muted">${st.eventIndex} / ${st.calendar.length} rendez-vous</span></div>
      <div class="bar" style="margin:10px 0 4px"><i style="width:${Math.round(progress * 100)}%"></i></div>
      <div class="small muted">Objectifs : ${st.objectives.map((o) => esc(o.label)).join(' · ')}</div></div>
    </div>
    <div class="col-4">
      <div class="panel"><h3 class="h3">CLASSEMENT</h3>${miniTable(st, around, me.division)}<button class="btn btn--ghost btn--small" style="margin-top:8px" data-act="tab" data-tab="classement">TOUT LE CLASSEMENT</button></div>
      <div class="panel" style="margin-top:14px"><h3 class="h3">TITULAIRES · ${FORMATIONS[me.formation] ? me.formation : ''}</h3>
        ${lineup.map((p) => `<div class="row small" style="justify-content:space-between;padding:3px 0"><span>${esc(playerName(p))}</span><span class="muted">${overall(p)}</span></div>`).join('')}
        <button class="btn btn--ghost btn--small" style="margin-top:8px" data-act="tab" data-tab="tactique">TACTIQUE</button></div>
    </div>
    <div class="col-12 panel"><h3 class="h3">DERNIÈRES NOUVELLES</h3>${st.news.slice(0, 4).map((n) => `<div class="news-item ${n.read ? '' : 'unread'}"><i class="ic ${n.tone}"></i><div><div class="t1">${esc(n.title)}</div><div class="small muted">${esc(n.body)}</div></div></div>`).join('') || '<p class="muted">Rien de neuf.</p>'}</div>`;
}

function miniTable(st: CareerState, rows: ReturnType<typeof standings>, division: number): string {
  const all = standings(st, division);
  return `<table class="t"><tr><th>#</th><th>Club</th><th class="num">J</th><th class="num">Pts</th></tr>${rows
    .map((r) => {
      const i = all.findIndex((x) => x.clubId === r.clubId) + 1;
      return `<tr class="${r.clubId === st.clubId ? 'me' : ''}"><td>${i}</td><td>${clubCell(st.clubs[r.clubId], 18, true)}</td><td class="num">${r.p}</td><td class="num">${r.pts}</td></tr>`;
    })
    .join('')}</table>`;
}

export function standingsTab(app: App): string {
  const st = app.career;
  const div = (app.ui.viewDiv as number | undefined) ?? myClub(st).division;
  const rows = standings(st, div);
  const scorers = Object.values(st.players)
    .filter((p) => p.clubId && st.clubs[p.clubId]?.division === div && p.season.goals > 0)
    .sort((a, b) => b.season.goals - a.season.goals)
    .slice(0, 8);
  return `
    <div class="col-8 panel">
      <div class="row" style="margin-bottom:10px"><h3 class="h3 grow" style="margin:0">${DIVISION_NAMES[div]} <span class="muted small" style="font-family:var(--texte)">· ${DIVISION_SUBTITLES[div]}</span></h3>
        <div class="seg">${[0, 1, 2, 3].map((d) => `<button class="${d === div ? 'on' : ''}" data-act="view-div" data-div="${d}">D${d + 1}</button>`).join('')}</div></div>
      <div class="scroll-x"><table class="t" data-testid="standings"><tr><th>#</th><th>Club</th><th class="num">J</th><th class="num">G</th><th class="num">N</th><th class="num">P</th><th class="num">BP</th><th class="num">BC</th><th class="num">Diff</th><th class="num">Pts</th><th>Forme</th></tr>
      ${rows
        .map((r, i) => {
          const up = div > 0 && i < PROMOTED;
          const down = div < 3 && i >= rows.length - RELEGATED;
          const cls = [r.clubId === st.clubId ? 'me' : '', up ? 'up' : '', down ? 'down' : ''].join(' ');
          // Zone de montée ou de descente : une flèche en plus du liseré de couleur.
          const zone = up ? '<span class="zone zone--up" title="Montée">▲</span>' : down ? '<span class="zone zone--down" title="Descente">▼</span>' : '';
          return `<tr class="${cls}"><td>${i + 1}${zone}</td><td>${clubCell(st.clubs[r.clubId])}</td><td class="num">${r.p}</td><td class="num">${r.w}</td><td class="num">${r.d}</td><td class="num">${r.l}</td><td class="num">${r.gf}</td><td class="num">${r.ga}</td><td class="num">${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td class="num"><b>${r.pts}</b></td><td class="form">${r.form.map((f) => `<i class="${f}">${f}</i>`).join('')}</td></tr>`;
        })
        .join('')}</table></div>
      <p class="small muted">${div > 0 ? `Les ${PROMOTED} premiers montent.` : 'Le champion soulève la Ligue Éclair ; les 4 premiers jouent la Coupe des Étoiles.'} ${div < 3 ? `Les ${RELEGATED} derniers descendent.` : ''}</p>
    </div>
    <div class="col-4 panel"><h3 class="h3">MEILLEURS BUTEURS</h3>
      <table class="t">${scorers.map((p, i) => `<tr class="${p.clubId === st.clubId ? 'me' : ''}"><td>${i + 1}</td><td>${esc(playerName(p))}<div class="small muted">${esc(st.clubs[p.clubId!]?.short ?? '')}</div></td><td class="num">${p.season.goals}</td></tr>`).join('') || '<tr><td class="muted">Aucun but pour l\'instant.</td></tr>'}</table>
    </div>`;
}

function fixtureLine(st: CareerState, f: Fixture): string {
  const h = st.clubs[f.home];
  const a = st.clubs[f.away];
  const mine = f.home === st.clubId || f.away === st.clubId;
  const w = fixtureWinner(f);
  const score = f.played ? `${f.hg} – ${f.ag}${f.pens ? ` <span class="small muted">(tab ${f.pens[0]}-${f.pens[1]})</span>` : ''}` : '<span class="muted">—</span>';
  return `<tr class="${mine ? 'me' : ''}"><td style="${w === f.home ? 'font-weight:700' : ''}">${clubCell(h, 18)}</td><td class="num" style="text-align:center;white-space:nowrap">${score}</td><td style="${w === f.away ? 'font-weight:700' : ''}">${clubCell(a, 18)}</td></tr>`;
}

export function cupsTab(app: App): string {
  const st = app.career;
  const block = (comp: 'cup' | 'stars', names: string[], title: string): string => {
    const rounds = names
      .map((n, i) => {
        const fx = st.fixtures.filter((f) => f.comp === comp && f.round === i + 1);
        if (!fx.length) return '';
        const shown = comp === 'cup' && i === 0 ? fx.filter((f) => f.home === st.clubId || f.away === st.clubId || st.clubs[f.home]!.division === 0) : fx;
        return `<h4 style="margin:12px 0 4px;font-family:var(--titre);letter-spacing:1px;color:var(--turquoise)">${n}</h4><table class="t">${shown.map((f) => fixtureLine(st, f)).join('')}</table>`;
      })
      .join('');
    return `<div class="col-6 panel"><h3 class="h3">${title}</h3>${rounds || '<p class="muted">Pas encore de tirage.</p>'}</div>`;
  };
  const inStars = st.starsClubs.includes(st.clubId);
  const upcoming = st.calendar.slice(st.eventIndex, st.eventIndex + 6);
  return `
    <div class="col-12 panel"><h3 class="h3">PROCHAINS RENDEZ-VOUS</h3><div class="row">${upcoming.map((e, i) => `<span class="chip ${i === 0 ? 'chip--jaune' : e.comp === 'league' ? '' : e.comp === 'cup' ? 'chip--turq' : 'chip--corail'}">${esc(e.label)}</span>`).join('') || '<span class="muted">Saison terminée</span>'}</div></div>
    ${block('cup', CUP_ROUND_NAMES, CUP_NAME.toUpperCase())}
    ${block('stars', STARS_ROUND_NAMES, `${STARS_NAME.toUpperCase()}${inStars ? '' : ' (non qualifié)'}`)}`;
}
