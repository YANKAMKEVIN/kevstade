import { createCareer } from '../../career/world';
import { setObjectives } from '../../career/season';
import { NATIONAL_CLUBS, DIVISION_NAMES } from '../../career/names';
import { addNews } from '../../career/news';
import { slug } from '../../career/world';
import type { App } from '../../game/app';
import { newSave, SLOT_COUNT, type MatchLength, type SlotIssue, type SlotSummary } from '../../save/save';
import { enTete, photoStyle } from '../album/page';
import { crestSvg } from '../crest';
import { esc, fmtTime, toast } from '../dom';
import { VERSION } from '../../native/version';
import { numeroCase } from '../album/vignette';

/** Dernière carrière jouée (résumés servis par le cache du SaveStore, pas de relecture). */
function lastPlayed(app: App): SlotSummary | undefined {
  let last: SlotSummary | undefined;
  for (const s of app.store.summaries()) if (s && (!last || s.updatedAt > last.updatedAt)) last = s;
  return last;
}

/** Phrase du bandeau pour un incident de sauvegarde. */
function issueText(i: SlotIssue, sums: (SlotSummary | null)[]): string {
  const s = sums[i.slot];
  const where = `Emplacement ${i.slot + 1}${s ? ` (${esc(s.club)}, saison ${s.season})` : ''}`;
  if (i.kind === 'restored') return `<strong>${where}</strong> : la sauvegarde principale était abîmée, la copie de secours a été restaurée. Les toutes dernières actions peuvent manquer.`;
  return `<strong>${where}</strong> : sauvegarde illisible${i.error ? ` (${esc(i.error)})` : ''}. Elle n'est pas effacée, mais commencer une carrière à cet emplacement la remplacera.`;
}

/**
 * Bandeau accessible (role="status", annoncé par les lecteurs d'écran) qui signale ce que la
 * lecture des emplacements a réparé ou n'a pas pu lire : sans lui, une restauration depuis la
 * copie de secours passerait inaperçue.
 */
function issuesBanner(app: App): string {
  const issues = app.store.slotIssues().filter((i) => !i.seen);
  if (!issues.length) return '';
  const sums = app.store.summaries();
  const bad = issues.some((i) => i.kind === 'unreadable');
  return `<div class="notice ${bad ? 'notice--mauvaise' : ''}" role="status" aria-live="polite" data-testid="save-notice">
      <span class="notice__icon" aria-hidden="true">${bad ? '!' : '↺'}</span>
      <div class="notice__text">${issues.map((i) => `<p>${issueText(i, sums)}</p>`).join('')}</div>
      <button class="btn btn--small" data-act="ack-issues" data-testid="save-notice-ok">COMPRIS</button>
    </div>`;
}

export function showTitle(app: App): void {
  app.show('title', () => {
    const last = lastPlayed(app);
    return `
    <section class="screen couverture title">
      ${issuesBanner(app)}
      <div class="photo brille title__une" style="${photoStyle('titre')}"><span class="title__une-num">N° 001 · BRILLANTE</span></div>
      <div class="title__logo">
        <div class="kicker">FOOTBALL ARCADE · 5 CONTRE 5</div>
        <div class="name">LIGUE<em>ÉCLAIR <span class="bolt-deco"></span></em></div>
        <p class="tag">Prends un club de quartier, colle tes joueurs page après page et décroche la Coupe des Étoiles.</p>
      </div>
      <div class="title__menu">
        ${last
          ? `<button class="btn btn--big title__go" data-act="continue" data-slot="${last.slot}" data-testid="continue">REPRENDRE L'ALBUM <span class="title__go-sub">${esc(last.club)}, saison ${last.season}</span></button>`
          : '<button class="btn btn--big title__go" data-act="quick-play" data-testid="play">COUP D\'ENVOI</button>'}
        <div class="title__more">
          <button class="btn btn--blanc btn--small" data-act="slots" data-testid="new-career">CARRIÈRE</button>
          <button class="btn btn--blanc btn--small" data-act="friendly" data-testid="friendly">MATCH RAPIDE</button>
          <button class="btn btn--blanc btn--small" data-act="options" data-testid="options">OPTIONS</button>
          <button class="btn btn--blanc btn--small" data-act="help" data-testid="help">COMMENT JOUER</button>
        </div>
      </div>
      <div class="title__foot">Clubs, joueurs et compétitions fictifs · v${VERSION}</div>
    </section>`;
  });
  app.sound.startMusic();
}

export function showSlots(app: App): void {
  app.show('slots', () => {
    const sums = app.store.summaries();
    const unreadable = new Set(app.store.slotIssues().filter((i) => i.kind === 'unreadable').map((i) => i.slot));
    return `
    <section class="screen page">
      ${enTete({ art: 'vestiaire', titre: 'TES ALBUMS', sous: 'Trois emplacements, trois carrières à remplir page après page.', retour: 'data-act="title"' })}
      <div class="cards albums">
        ${Array.from({ length: SLOT_COUNT }, (_, i) => {
          const s = sums[i];
          if (!s) return `<button class="card case case--album" data-act="new-career" data-slot="${i}" data-testid="slot-new-${i}"><span class="case__num" aria-hidden="true">0${i + 1}</span><div class="card__name">EMPLACEMENT ${i + 1}</div><div class="muted">${unreadable.has(i) ? '<span class="chip chip--rouge chip--fort" data-testid="slot-unreadable-' + i + '">SAUVEGARDE ILLISIBLE</span><br>Commencer ici la remplacera' : 'Vide · nouvelle carrière'}</div><div class="btn btn--small">COMMENCER</div></button>`;
          return `<div class="card album"><span class="album__num" aria-hidden="true">${numeroCase(i + 1)}</span><div class="card__name">${esc(s.club)}</div><div class="small">Saison ${s.season} · ${DIVISION_NAMES[s.division] ?? ''}<br>Temps de jeu : ${fmtTime(s.playTime)}</div>
            <div class="row"><button class="btn btn--small" data-act="continue" data-slot="${i}" data-testid="slot-load-${i}">OUVRIR</button>
            <button class="btn btn--blanc btn--small" data-act="delete-slot" data-slot="${i}">EFFACER</button></div></div>`;
        }).join('')}
      </div>
    </section>`;
  });
}

const D4 = NATIONAL_CLUBS.slice(24);

export function showNewCareer(app: App, slot: number): void {
  app.ui.newSlot = slot;
  app.ui.pick ??= slug(D4[0]!.name);
  app.show('new-career', () => {
    const pick = app.ui.pick as string;
    return `
    <section class="screen page">
      ${enTete({ art: 'stade_d4', titre: 'NOUVELLE CARRIÈRE', sous: 'Tout commence en Division 4, sur les terrains de quartier. Choisis l\'écusson de ta première page.', retour: 'data-act="slots"' })}
      <label class="etiquette" for="mgr">Nom de l'entraîneur</label>
      <input id="mgr" class="field" maxlength="20" value="${esc((app.ui.mgr as string) ?? 'Kevin')}" data-input="mgr" data-testid="manager-name">
      <div class="cards ecussons">
        ${D4.map((c, i) => {
          const id = slug(c.name);
          return `<button class="card ecusson ${id === pick ? 'sel' : ''}" data-act="pick-club" data-club="${id}" data-testid="club-${id}">
            <span class="ecusson__num" aria-hidden="true">${numeroCase(i + 1)}</span>${crestSvg(c.crest, 56, c.name)}
            <div class="card__name">${esc(c.name)}</div><div class="muted small">${esc(c.city)}</div>
            <span class="tenue" aria-hidden="true"><i style="background:${c.kit.primary}"></i><i style="background:${c.kit.secondary}"></i></span></button>`;
        }).join('')}
      </div>
      <div class="sticky-actions"><button class="btn btn--big" data-act="start-career" data-testid="start-career">COMMENCER L'ALBUM</button></div>
    </section>`;
  });
}

export function showOptions(app: App, back: () => void): void {
  const s = app.settings;
  const seg = (key: string, vals: [string, string][], cur: string): string =>
    `<div class="seg">${vals.map(([v, l]) => `<button class="${v === cur ? 'on' : ''}" data-act="opt-seg" data-key="${key}" data-val="${v}">${l}</button>`).join('')}</div>`;
  app.ui.optionsBack = back;
  app.show('options', () => `
    <section class="screen page">
      ${enTete({ art: 'vestiaire', titre: 'OPTIONS', retour: 'data-act="options-back" data-testid="options-back"' })}
      <div class="panel feuille">
        <div class="opt"><span>Volume général</span><input type="range" min="0" max="1" step="0.05" value="${s.master}" data-input="opt-range" data-key="master"></div>
        <div class="opt"><span>Musique</span><input type="range" min="0" max="1" step="0.05" value="${s.music}" data-input="opt-range" data-key="music"></div>
        <div class="opt"><span>Effets sonores</span><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-input="opt-range" data-key="sfx"></div>
        <div class="opt"><span>Durée des matchs</span>${seg('matchLength', [['court', '4 min'], ['normal', '6 min'], ['long', '9 min']], s.matchLength)}</div>
        <div class="opt"><span>Qualité graphique</span>${seg('quality', [['auto', 'Auto'], ['basse', 'Économie'], ['haute', 'Haute']], s.quality)}</div>
        <div class="opt"><span>Commandes tactiles pour gaucher</span>${seg('leftHanded', [['false', 'Non'], ['true', 'Oui']], String(s.leftHanded))}</div>
        <div class="opt"><span>Vibrations</span>${seg('vibration', [['true', 'Oui'], ['false', 'Non']], String(s.vibration))}</div>
        <div class="opt"><span>Afficher les images/s</span>${seg('showFps', [['false', 'Non'], ['true', 'Oui']], String(s.showFps))}</div>
        ${app.slot >= 0 ? `<h3 class="h3">SAUVEGARDE</h3>
          <p class="small muted">Copie ce texte pour transférer ta carrière sur un autre appareil, ou colle un texte exporté puis importe-le.</p>
          <textarea class="export" data-testid="export">${esc(app.store.exportSlot(app.slot) ?? '')}</textarea>
          <div class="row"><button class="btn btn--blanc btn--small" data-act="import-save">IMPORTER DANS CET EMPLACEMENT</button></div>` : ''}
      </div>
    </section>`);
}

export function showHelp(app: App): void {
  app.show('help', () => `
    <section class="screen page">
      ${enTete({ art: 'entrainement', titre: 'COMMENT JOUER', retour: 'data-act="title"' })}
      <div class="panel feuille feuille--large">
        <div class="scroll-x"><table class="t"><tr><th>Action</th><th>Clavier</th><th>Manette</th><th>Tactile</th></tr>
        <tr><td>Se déplacer</td><td>ZQSD / WASD / flèches</td><td>Stick gauche</td><td>Joystick (gauche)</td></tr>
        <tr><td>Passe · changer de joueur</td><td>J ou Espace</td><td>A</td><td>PASSE</td></tr>
        <tr><td>Tir (maintenir pour la puissance) · tacle</td><td>K ou Entrée</td><td>B / X</td><td>TIR</td></tr>
        <tr><td>Passe lobée en profondeur</td><td>L</td><td>Y</td><td>LOB</td></tr>
        <tr><td>Sprint</td><td>Maj</td><td>Gâchettes</td><td>SPRINT</td></tr>
        <tr><td>Pause</td><td>Échap / P</td><td>Start</td><td>❚❚</td></tr></table></div>
        <h3 class="h3">LE TIR ÉCLAIR</h3>
        <p>Passes réussies, tacles, arrêts et tirs cadrés remplissent la jauge Éclair. Quand elle est pleine, une frappe chargée au-delà de la moitié devient un tir Éclair : très rapide, quasi imparable.</p>
        <h3 class="h3">LA CARRIÈRE</h3>
        <p>Chaque saison : 14 journées de championnat, la Coupe Nationale (32 clubs) et, pour les meilleurs, la Coupe des Étoiles. Les deux premiers montent, les deux derniers descendent. Entraîne tes jeunes, investis dans ton stade et ton centre de formation, recrute les huit stars… et écris l'histoire de ton club, saison après saison.</p>
      </div>
    </section>`);
}

export function registerTitle(app: App, hooks: { openHub: () => void; friendly: () => void; quickPlay: () => void }): void {
  app.on('title', () => showTitle(app));
  app.on('quick-play', () => hooks.quickPlay());
  app.on('ack-issues', () => {
    app.store.acknowledgeIssues();
    showTitle(app);
    // Le bouton disparaît avec le bandeau : le focus clavier revient sur la première action du menu.
    app.root.querySelector<HTMLElement>('.title__menu .btn')?.focus();
  });
  app.on('slots', () => showSlots(app));
  app.on('help', () => showHelp(app));
  app.on('friendly', () => hooks.friendly());
  app.on('options', () => showOptions(app, () => showTitle(app)));
  app.on('options-back', () => (app.ui.optionsBack as () => void)());
  app.on('continue', (el) => {
    const slot = Number(el.dataset.slot);
    const r = app.store.read(slot);
    if (!r.data) {
      toast(r.error ? `Sauvegarde illisible : ${r.error}` : 'Emplacement vide', 'mauvaise');
      return;
    }
    if (r.restored) toast('Sauvegarde restaurée depuis la copie de secours', 'info');
    app.slot = slot;
    app.save = r.data;
    app.tab = 'accueil';
    hooks.openHub();
  });
  app.on('delete-slot', (el) => {
    const slot = Number(el.dataset.slot);
    if (app.ui.confirmDelete !== slot) {
      app.ui.confirmDelete = slot;
      toast('Touche EFFACER une seconde fois pour confirmer', 'mauvaise');
      return;
    }
    app.ui.confirmDelete = null;
    app.store.remove(slot);
    showSlots(app);
  });
  app.on('new-career', (el) => showNewCareer(app, Number(el.dataset.slot)));
  app.on('mgr', (el) => (app.ui.mgr = (el as HTMLInputElement).value));
  app.on('pick-club', (el) => {
    app.ui.pick = el.dataset.club;
    app.refresh();
  });
  app.on('start-career', () => {
    const name = ((app.ui.mgr as string) ?? 'Kevin').trim() || 'Coach';
    const st = createCareer({ seed: (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0, managerName: name, clubId: app.ui.pick as string });
    setObjectives(st);
    addNews(st, 'Bienvenue au club !', `Le président compte sur vous, coach ${name}. Objectifs : ${st.objectives.map((o) => o.label.toLowerCase()).join(' ; ')}.`, 'info');
    app.save = newSave(st);
    app.slot = app.ui.newSlot as number;
    app.tab = 'accueil';
    app.persist();
    // Le drapeau du premier geste est écrit tel quel : il n'est plus jamais deviné au prochain lancement.
    app.saveSettings();
    hooks.openHub();
  });
  app.on('opt-range', (el) => {
    const key = el.dataset.key as 'master' | 'music' | 'sfx';
    app.settings[key] = Number((el as HTMLInputElement).value);
    app.saveSettings();
  });
  app.on('opt-seg', (el) => {
    const key = el.dataset.key!;
    const v = el.dataset.val!;
    const s = app.settings as unknown as Record<string, unknown>;
    s[key] = v === 'true' ? true : v === 'false' ? false : (v as MatchLength);
    app.saveSettings();
    app.refresh();
  });
  app.on('import-save', () => {
    const ta = document.querySelector<HTMLTextAreaElement>('textarea.export');
    if (!ta) return;
    const r = app.store.importSlot(app.slot, ta.value);
    if (!r.ok) {
      toast(`Import refusé : ${r.error ?? 'texte invalide'}`, 'mauvaise');
      return;
    }
    app.save = app.store.read(app.slot).data;
    toast('Carrière importée', 'bonne');
    hooks.openHub();
  });
}
