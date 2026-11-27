import type { CareerState, TableRow } from './types';

/** Classement d'une division à partir des matchs joués (points, différence, buts marqués, nom). */
export function standings(st: CareerState, division: number): TableRow[] {
  const rows = new Map<string, TableRow>();
  for (const c of Object.values(st.clubs)) {
    if (c.division === division) rows.set(c.id, { clubId: c.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] });
  }
  const played = st.fixtures.filter((f) => f.comp === 'league' && f.division === division && f.played).sort((a, b) => a.round - b.round);
  for (const f of played) {
    const h = rows.get(f.home);
    const a = rows.get(f.away);
    if (!h || !a) continue;
    h.p++;
    a.p++;
    h.gf += f.hg;
    h.ga += f.ag;
    a.gf += f.ag;
    a.ga += f.hg;
    if (f.hg > f.ag) {
      h.w++;
      a.l++;
      h.pts += 3;
      h.form.push('V');
      a.form.push('D');
    } else if (f.hg < f.ag) {
      a.w++;
      h.l++;
      a.pts += 3;
      a.form.push('V');
      h.form.push('D');
    } else {
      h.d++;
      a.d++;
      h.pts++;
      a.pts++;
      h.form.push('N');
      a.form.push('N');
    }
  }
  const name = (id: string): string => st.clubs[id]?.name ?? id;
  return [...rows.values()]
    .map((r) => ({ ...r, form: r.form.slice(-5) }))
    .sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || name(x.clubId).localeCompare(name(y.clubId)));
}

export function positionOf(st: CareerState, clubId: string): number {
  const club = st.clubs[clubId];
  if (!club || club.division < 0) return 0;
  return standings(st, club.division).findIndex((r) => r.clubId === clubId) + 1;
}

/** Montées et descentes : 2 montent, 2 descendent entre chaque division. */
export const PROMOTED = 2;
export const RELEGATED = 2;
