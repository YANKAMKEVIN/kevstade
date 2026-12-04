import { ACHIEVEMENTS } from '../../career/achievements';
import { DIVISION_NAMES } from '../../career/names';
import type { App } from '../../game/app';
import { caseVide, numeroCase } from '../album/vignette';
import { esc, ordinal } from '../dom';

export function trophySvg(comp: string, size = 54): string {
  const color = comp === 'stars' ? '#ffffff' : comp === 'promotion' ? '#8fb8ff' : '#f7d417';
  return `<svg class="coupe" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#0a1f45" stroke-width="2.5" stroke-linejoin="round"><path d="M18 12H8c0 8 4 14 12 14M46 12h10c0 8-4 14-12 14" fill="none" stroke-width="6.5"/><path d="M18 12H8c0 8 4 14 12 14M46 12h10c0 8-4 14-12 14" fill="none" stroke="${color}" stroke-width="3"/><path d="M18 8h28v10c0 10-6 18-14 18S18 28 18 18z" fill="${color}"/><rect x="28" y="36" width="8" height="10" fill="${color}"/><rect x="20" y="46" width="24" height="8" rx="2" fill="${color}"/></g>${comp === 'stars' ? '<path d="M32 13l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z" fill="#d7263d"/>' : ''}</svg>`;
}

/** Un succès : vignette étoilée une fois gagné, case numérotée en pointillés tant qu'il est verrouillé. */
export function achLine(name: string, desc: string, n: number, unlocked: boolean, o: { cls?: string; attrs?: string } = {}): string {
  return `<div class="ach ${unlocked ? '' : 'locked'} ${o.cls ?? ''}" ${o.attrs ?? ''}><span class="medal" aria-hidden="true">${unlocked ? '★' : String(n).padStart(2, '0')}</span><div><b>${esc(name)}</b><div class="small muted">${esc(desc)}</div></div></div>`;
}

export function honoursTab(app: App): string {
  const st = app.career;
  const t = st.totals;
  return `
    <div class="col-12 panel"><h3 class="h3">SALLE DES TROPHÉES</h3>
      <div class="planche planche--trophees">${st.trophies.map((tr, i) => `<div class="trophy"><span class="vignette__num">${numeroCase(i + 1)}</span>${trophySvg(tr.comp)}<b>${esc(tr.label)}</b><span class="small">Saison ${tr.season}</span></div>`).join('')}${Array.from({ length: Math.max(1, 4 - st.trophies.length) }, (_, i) => caseVide(st.trophies.length + i + 1, 'Trophée à gagner')).join('')}</div>
      ${st.trophies.length ? '' : '<p class="muted small">La page est vide… pour l\'instant.</p>'}</div>
    <div class="col-6 panel"><h3 class="h3">BILAN DE CARRIÈRE</h3>
      <table class="t"><tr><td>Matchs</td><td class="num">${t.played}</td></tr><tr><td>Victoires / nuls / défaites</td><td class="num">${t.won} / ${t.drawn} / ${t.lost}</td></tr>
      <tr><td>Buts marqués / encaissés</td><td class="num">${t.gf} / ${t.ga}</td></tr><tr><td>Buts Éclair</td><td class="num">${t.eclairGoals}</td></tr><tr><td>Saisons terminées</td><td class="num">${t.seasons}</td></tr></table>
      <h3 class="h3">HISTORIQUE</h3>
      <div class="scroll-x"><table class="t"><tr><th>Saison</th><th>Division</th><th class="num">Place</th><th>Coupe</th><th>Étoiles</th></tr>
      ${st.history.slice().reverse().map((h) => `<tr><td>${h.season}</td><td>${DIVISION_NAMES[h.division]}</td><td class="num">${ordinal(h.position)}</td><td>${esc(h.cupRound)}</td><td>${esc(h.starsRound ?? '—')}</td></tr>`).join('') || '<tr><td class="muted" colspan="5">Première saison en cours.</td></tr>'}</table></div></div>
    <div class="col-6 panel"><h3 class="h3">SUCCÈS · ${st.achievements.length}/${ACHIEVEMENTS.length}</h3>
      <div class="succes">${ACHIEVEMENTS.map((a, i) => achLine(a.name, a.desc, i + 1, st.achievements.includes(a.id))).join('')}</div></div>`;
}

export function messagesTab(app: App): string {
  const st = app.career;
  const html = `<div class="col-12 panel"><h3 class="h3">MESSAGES</h3>${st.news.map((n) => `<div class="news-item ${n.read ? '' : 'unread'}"><i class="ic ${n.tone}"></i><div class="grow"><div class="t1">${esc(n.title)}</div><div class="small muted">Saison ${n.season} · ${esc(n.body)}</div></div>${n.offer && !n.read ? '<button class="btn btn--small" data-act="tab" data-tab="mercato">VOIR L\'OFFRE</button>' : ''}</div>`).join('') || '<p class="muted">Aucun message.</p>'}</div>`;
  // Lire l'onglet marque les nouvelles comme lues (sauf les offres à traiter).
  for (const n of st.news) if (!n.offer) n.read = true;
  return html;
}
