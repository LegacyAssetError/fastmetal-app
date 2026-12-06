// Écrans : Chantier, Ouvrage (saisie), Croquis, Débit. Rendu en HTML, sans calcul :
// tout vient du résultat de computeProject (src/core/project.js).

import { fmtNumber, fmtMm, fmtKg, fmtPct, esc, cutsLine } from '../core/format.js';
import { guardrailOverview, guardrailSpanDetail } from '../templates/guardrail-sketch.js';
import { menuiserieViews } from '../templates/menuiserie-sketch.js';
import { fishmouthSketch } from '../templates/fishmouth-sketch.js';
import { fishmouth, quarterDepths, halfMm } from '../core/fishmouth.js';
import { FORMS } from './forms.js';
import { thumb } from './thumbs.js';
import { APP_VERSION } from './version.js';

const btn = (act, label, { cls = 'btn', extra = '' } = {}) => `<button type="button" class="${cls}" data-act="${act}"${extra}>${label}</button>`;

/** Erreur d'un ouvrage, rattachée à un champ quand c'est possible ; « douce » si la cote principale manque. */
export function itemError(stateItem, projItem) {
  if (!projItem || projItem.ok) return null;
  const form = FORMS[stateItem.type];
  const e = projItem.error;
  const field = e.field ?? form.fieldOfCode?.[e.code] ?? null;
  const missingMain = form.missingMain ? form.missingMain(stateItem.ui) : stateItem.ui[form.mainField] == null || (stateItem.type === 'frame' && stateItem.ui.heightMm == null);
  if (missingMain && /^invalid_/.test(e.code ?? '')) {
    return { field: form.mainField, message: form.mainTip, soft: true };
  }
  return { field, message: e.message, soft: false };
}

function letterBadge(letter) {
  return `<span class="badge">${letter}</span>`;
}

// ---------------------------------------------------------------------------
// Chantier

const addTile = (type, label, pic, preset = '', small = '') => `<button type="button" class="tile" data-act="add" data-type="${type}"${preset ? ` data-preset="${preset}"` : ''}>${thumb(pic)}<span>${label}</span>${small ? `<small>${small}</small>` : ''}</button>`;

export function renderChantier({ state, project, confirm }) {
  const items = state.items;
  let html = `<section><h2>Chantier</h2>
    <div class="field"><label for="f-name">Nom du chantier</label>
    <div class="row"><input id="f-name" data-project="name" type="text" value="${esc(state.name ?? '')}" placeholder="ex. Usine Martin, passerelle"></div></div></section>`;

  if (!items.length) {
    html += '<p class="hint">Aucun ouvrage pour l\'instant. Ajoute le premier ci-dessous.</p>';
  } else {
    html += '<section><h2>Ouvrages</h2>';
    items.forEach((it, i) => {
      const pi = project.items[i];
      const form = FORMS[it.type];
      const err = itemError(it, pi);
      const alerts = pi?.ok ? pi.result.checks.filter((c) => c.level === 'alert').length : 0;
      const pieces = pi?.ok ? pi.result.parts.reduce((s, p) => s + p.qty, 0) : 0;
      const status = err
        ? `<span class="${err.soft ? 'hint' : 'miss'}">${err.soft ? 'À compléter' : esc(err.message)}</span>`
        : `<span class="line">${pieces} pièces${alerts ? ` · <b class="miss">${alerts} à vérifier</b>` : ''}</span>`;
      const deleting = confirm === `del:${it.id}`;
      html += `<div class="card item-card">
        <div class="item-head">${letterBadge(pi?.letter ?? '?')}<span class="item-pic">${thumb(form.pic)}</span>
          <div class="item-text"><b>${esc(form.title(it.ui))}</b>${it.name ? `<span class="line">« ${esc(it.name)} »</span>` : ''}${status}</div></div>
        <div class="item-actions">
          ${btn('open', 'Modifier', { cls: 'btn primary', extra: ` data-id="${it.id}"` })}
          ${btn('sketch', 'Croquis', { extra: ` data-id="${it.id}"` })}
          ${btn('dup', 'Copier', { extra: ` data-id="${it.id}"` })}
          ${btn('del', deleting ? 'Confirmer' : 'Supprimer', { cls: deleting ? 'btn orange' : 'btn ghost', extra: ` data-id="${it.id}"` })}
        </div></div>`;
    });
    html += '</section>';
  }

  html += `<section><h2>Ajouter un ouvrage</h2><div class="tiles">
    ${addTile('guardrail', 'Garde-corps', 'guardrail')}
    ${addTile('gate', 'Portillon', 'gate')}
    ${addTile('gate', 'Portail 2 vantaux', 'doubleGate', 'double')}
    ${addTile('door', 'Porte', 'door', '', '1 ou 2 vantaux')}
    ${addTile('frame', 'Cadre', 'frame', '', 'tube, cornière, UPN…')}
    ${addTile('parts', 'Pièces au détail', 'pieces', '', 'profil, longueur, nb')}
    <button type="button" class="tile" disabled>${thumb('stairs')}<span>Escalier</span><small>plus tard</small></button>
  </div></section>`;

  if (items.length) {
    html += shareBlock(project);
    const resetting = confirm === 'reset';
    html += `<section>${btn('reset', resetting ? 'Confirmer : tout effacer' : 'Nouveau chantier', { cls: resetting ? 'btn orange' : 'btn ghost' })}
      ${resetting ? '<p class="hint">Les ouvrages de ce chantier seront effacés de ce téléphone.</p>' : ''}</section>`;
  }
  html += `<footer class="version">FastMetal ${esc(APP_VERSION)} · version d'essai · calculs indicatifs</footer>`;
  return html;
}

// ---------------------------------------------------------------------------
// Ouvrage (saisie)

function noItem() {
  return `<section><p class="hint">Aucun ouvrage sélectionné.</p>
    ${btn('goto', 'Aller au chantier', { cls: 'btn primary', extra: ' data-val="chantier"' })}</section>`;
}

function itemTitle(it, pi) {
  return `<div class="item-title">${letterBadge(pi?.letter ?? '?')}<h2>${esc(FORMS[it.type].title(it.ui))}</h2></div>`;
}

export function renderOuvrage({ state, project, item }) {
  if (!item) return noItem();
  const idx = state.items.indexOf(item);
  const pi = project.items[idx];
  const err = itemError(item, pi);
  const form = FORMS[item.type];
  // Boutons A, B, C : passer d'un ouvrage à l'autre sans repasser par le chantier.
  let html = chips(state, project, item) + itemTitle(item, pi);
  html += form.render(item.ui, err);
  if (err && !err.soft && !err.field) html += `<p class="miss" role="alert">${esc(err.message)}</p>`;
  // Repère facultatif : après les cotes, pour que la cote obligatoire arrive en premier.
  html += `<div class="field"><label for="f-itemname">Nom ou repère sur le plan <small>(facultatif)</small></label>
    <div class="row"><input id="f-itemname" data-itemname="1" type="text" value="${esc(item.name ?? '')}" placeholder="ex. accès cour, local chaudière"></div></div>`;
  html += `<div class="two-btns">${btn('goto', 'Voir le croquis', { cls: 'btn primary', extra: ' data-val="croquis"' })}
    ${btn('goto', 'Retour au chantier', { extra: ' data-val="chantier"' })}</div>`;
  return html;
}

// ---------------------------------------------------------------------------
// Croquis

function chips(state, project, item) {
  if (state.items.length < 2) return '';
  return `<div class="chips" role="group" aria-label="Ouvrage affiché">${state.items.map((it, i) => `<button type="button" class="chip-btn" data-act="select" data-id="${it.id}" aria-pressed="${it === item}">${project.items[i].letter}</button>`).join('')}</div>`;
}

// Alertes en orange ; rappels (toujours présents) en gris, repliés.
function checksList(checks) {
  const alerts = checks.filter((c) => c.level === 'alert');
  const notes = checks.filter((c) => c.level !== 'alert');
  const li = (c) => `<li>${esc(c.message)}${c.norm ? `<span class="norm">${esc(c.norm)}</span>` : ''}</li>`;
  let html = alerts.length ? `<ul class="checks">${alerts.map(li).join('')}</ul>` : '<p class="fine">Aucune alerte sur cette saisie.</p>';
  if (notes.length) html += `<details class="notes"><summary>Rappels (${notes.length})</summary><ul class="checks soft">${notes.map(li).join('')}</ul></details>`;
  return html;
}

function partsTable(project, pi, library) {
  const label = (id) => library.profiles.find((p) => p.id === id)?.label.fr ?? id;
  const parts = project.parts.filter((p) => p.item === pi.letter);
  const sheets = project.sheets.filter((s) => s.item === pi.letter);
  const bought = project.bought.filter((b) => b.item === pi.letter);
  const rows = parts.map((p) => `<tr><td class="mark">${p.mark}</td><td>${esc(p.label)}<br><small>${esc(label(p.profileId))}</small></td>`
    + `<td class="num">${fmtNumber(p.lengthMm)}</td><td class="num">${p.qty}</td></tr>`).join('')
    + sheets.map((s) => `<tr><td class="mark">${s.mark}</td><td>${esc(s.label)}<br><small>${fmtNumber(s.widthMm)} × ${fmtNumber(s.heightMm)} · ${fmtKg(s.kgEach)} pièce</small></td>`
      + '<td class="num">tôle</td>' + `<td class="num">${s.qty}</td></tr>`).join('')
    + bought.map((b) => `<tr><td class="mark">${b.mark}</td><td>${esc(b.label)}<br><small>pièce achetée, hors débit</small></td>`
      + `<td class="num">—</td><td class="num">${b.qty}</td></tr>`).join('');
  return `<div class="table-wrap"><table><thead><tr><th>Rep.</th><th>Pièce</th><th class="num">Coupe mm</th><th class="num">Qté</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

const LEGEND = {
  guardrail: [['--steel', 'tubes et lisses'], ['--fill', 'plinthe, barreaux'], ['--elbow', 'coudes (achetés)'], ['--plate', 'platines'], ['--check', 'joint de main courante'], ['--action', 'cote de coupe']],
  gate: [['--steel', 'cadre, poteaux'], ['--fill', 'barreaux, lisses'], ['--sheet', 'tôle'], ['--hw', 'quincaillerie (achetée)'], ['--plate', 'platines'], ['--action', 'cote de coupe']],
  door: [['--steel', 'dormant, ouvrant'], ['--fill', 'barreaux, battement'], ['--sheet', 'tôle'], ['--hw', 'quincaillerie (achetée)'], ['--wall', 'maçonnerie'], ['--action', 'cote de coupe']],
  frame: [['--steel', 'cadre'], ['--fill', 'barreaux, lisses'], ['--sheet', 'tôle'], ['--action', 'cote de coupe']],
};
// Profils du croquis : quel repère est fait dans quel profil, sans descendre à la liste.
function profilesLine(r, library) {
  const label = (id) => library.profiles.find((p) => p.id === id)?.label.fr ?? id;
  const byProfile = new Map();
  for (const p of r.parts) byProfile.set(p.profileId, [...(byProfile.get(p.profileId) ?? []), p.mark]);
  const rows = [...byProfile].map(([id, marks]) => `<li><span class="marks">${marks.join(' ')}</span> ${esc(label(id))}</li>`);
  const sheets = [...new Set(r.sheets.map((s) => s.thicknessMm))].map((t) => `<li><span class="marks">${r.sheets.filter((s) => s.thicknessMm === t).map((s) => s.mark).join(' ')}</span> Tôle ép. ${fmtNumber(t)}</li>`);
  return `<ul class="prof-list">${rows.join('')}${sheets.join('')}</ul>`;
}

// Légende : seulement ce qui est dessiné sur ce croquis.
function legend(r) {
  const g = r.geometry;
  const has = {
    '--fill': r.type === 'guardrail' ? Boolean(g.plinth || g.balusters) : Boolean(g.bars?.count) || (r.type === 'door' && g.leaves === 2),
    '--sheet': r.sheets.length > 0,
    '--hw': r.bought.length > 0,
    '--plate': r.type === 'guardrail' || Boolean(g.posts),
    '--elbow': r.type === 'guardrail' && g.corner === 'elbow',
    '--check': r.type === 'guardrail' && (g.handrail?.jointsMm?.length ?? 0) > 0,
  };
  const items = LEGEND[r.type].filter(([c]) => has[c] ?? true);
  return `<div class="legend">${items.map(([c, t]) => `<span style="--c:var(${c})">${t}</span>`).join('')}</div>`;
}

export function renderCroquis({ state, project, item, library }) {
  if (!item) return noItem();
  const idx = state.items.indexOf(item);
  const pi = project.items[idx];
  let html = chips(state, project, item) + itemTitle(item, pi);
  const err = itemError(item, pi);
  if (err) {
    return `${html}<section><p class="${err.soft ? 'hint' : 'miss'}">${esc(err.message)}</p>
      ${btn('goto', 'Compléter la saisie', { cls: 'btn primary', extra: ' data-val="ouvrage"' })}</section>`;
  }
  const r = pi.result;
  const multi = state.items.length > 1;
  if (r.type === 'parts') {
    html += '<p class="hint">Pièces au détail : pas de croquis, la liste ci-dessous fait foi.</p>';
  } else if (r.type === 'guardrail') {
    html += `<section><h3>Travée type</h3><div class="sketch-wrap">${guardrailSpanDetail(r)}</div></section>
      <section><h3>Vue d'ensemble</h3><div class="sketch-wrap">${guardrailOverview(r)}</div></section>`;
  } else {
    html += menuiserieViews(r).map((v) => `<section>${v.title ? `<h3>${v.title}</h3>` : ''}<div class="sketch-wrap">${v.svg}</div></section>`).join('');
  }
  if (r.type !== 'parts') html += `${profilesLine(r, library)}${legend(r)}<p class="hint">Cotes en mm. Les bulles renvoient à la liste de pièces${multi ? ` (repères précédés de ${pi.letter}- dans le débit)` : ''}. Touche un croquis pour l'agrandir.</p>`;
  html += fishmouthSection(r, item, state);
  html += `<section><h3>Contrôles</h3>${checksList(r.checks)}</section>`;
  html += `<section><h3>Pièces${r.params.quantity > 1 ? ` (${r.params.quantity} ouvrages)` : ''}</h3>${partsTable(project, pi, library)}</section>`;
  html += `<div class="two-btns">${btn('goto', 'Modifier', { cls: 'btn primary', extra: ' data-val="ouvrage"' })}${btn('goto', 'Débit du chantier', { extra: ' data-val="debit"' })}</div>`;
  return html;
}

// Gueules de loup : une ligne par pièce concernée, le développé s'ouvre dessous
// (bouton, ou pastille GL du croquis).
const mm = (x) => fmtNumber(halfMm(x));

function fishmouthSection(r, item, state) {
  const list = r.fishmouths ?? [];
  if (!list.length) return '';
  const rows = list.map((f) => {
    const part = r.parts.find((p) => p.mark === f.mark);
    const open = state.fm === `${item.id}:${f.mark}`;
    const count = (part?.qty ?? 0) * f.endsPerPiece;
    const fm = fishmouth({ branchDiameterMm: f.branchDiameterMm, mainDiameterMm: f.mainDiameterMm });
    const both = f.endsPerPiece === 2;
    let html = `<div class="fm-row" id="fm-${f.mark}">
      <p><strong>${f.mark}</strong> ${esc(part?.label ?? '')} · <strong class="fm-key">creux ${mm(fm.depthMaxMm)} mm</strong><br><span class="hint">Tube Ø${fmtNumber(f.branchDiameterMm)} sur Ø${fmtNumber(f.mainDiameterMm)} · ${count} à faire</span></p>
      ${btn('fishmouth', open ? 'Fermer le développé' : 'Voir le développé', { cls: open ? 'btn' : 'btn primary', extra: ` data-val="${f.mark}"` })}`;
    if (open) {
      const q = quarterDepths(fm).map(mm).join(' · ');
      // À la meuleuse, sans gabarit : une seule cote, la profondeur du creux.
      html += `<div class="fm-quick">
          <p class="fm-quick-title">À la meuleuse <b>creux ${mm(fm.depthMaxMm)} mm</b></p>
          <ol>
            <li>Trait de coupe tout autour du tube${both ? ', à chaque bout' : ''} : ${fmtNumber(f.cutLengthMm)}${both ? ' de pointe à pointe' : ', cote à la pointe'}.</li>
            <li>Pointes au trait, devant et derrière.</li>
            <li>Creux de <b>${mm(fm.depthMaxMm)} mm</b> sous le trait, ${esc(f.valleys)} (l'arrondi du creux suit le tube d'appui, Ø${fmtNumber(f.mainDiameterMm)}).</li>
            <li>Meule en arrondi, de chaque pointe jusqu'au fond du creux, et présente sur le tube.</li>
          </ol>
        </div>
        <div class="sketch-wrap">${fishmouthSketch(fm)}</div>
        <p class="fm-sub">Tracé précis, au mètre ou avec une bande de papier :</p>
        <ol class="fm-steps">
          <li>Trace le trait de coupe tout autour du tube${both ? ', à chaque bout' : ''} : longueur ${fmtNumber(f.cutLengthMm)}${both ? ' de pointe à pointe' : ', cote à la pointe'}.</li>
          <li>Partage le tour en ${fm.divisions} : un repère tous les <strong>${fmtNumber(Math.round(fm.stepMm * 10) / 10)} mm</strong> au mètre ruban, ou une bande de papier de ${mm(fm.circumferenceMm)} mm pliée en ${fm.divisions}.</li>
          <li>Repères 0 et ${fm.divisions / 2} : les pointes, devant et derrière. Repères ${fm.divisions / 4} et ${(3 * fm.divisions) / 4} : les creux, ${esc(f.valleys)}.</li>
          <li>À chaque repère, reporte la profondeur sous le trait, côté pièce. Du repère 0 au ${fm.divisions / 4} : <strong>${q}</strong> ; puis la même chose à l'envers jusqu'au ${fm.divisions / 2}, et pareil sur l'autre moitié.</li>
          <li>Relie les points avec un réglet souple, puis coupe en suivant le tube d'appui.</li>
        </ol>
        <div class="table-wrap"><table class="fm-table"><thead><tr><th>Repère</th><th>Sur le tour</th><th>Profondeur</th></tr></thead><tbody>
        ${fm.points.slice(0, fm.divisions).map((p) => `<tr${p.kind ? ` class="fm-${p.kind}"` : ''}><td>${p.n}${p.kind ? ` <span class="hint">${p.kind === 'tip' ? 'pointe' : 'creux'}</span>` : ''}</td><td>${mm(p.positionMm)}</td><td><strong>${mm(p.depthMm)}</strong></td></tr>`).join('')}
        </tbody></table></div>
        <p class="hint">Tracé sur l'extérieur du tube, axes à 90°, cotes en mm arrondies au demi-millimètre. Profondeur maxi ${mm(fm.depthMaxMm)}.</p>
        ${btn('toSketch', 'Retour au croquis')}`;
    }
    return `${html}</div>`;
  }).join('');
  return `<section><h3>Gueules de loup</h3><p class="hint">Touche une pastille GL du croquis, ou un bouton ci-dessous, pour le développé à tracer au mètre.</p>${rows}</section>`;
}

// ---------------------------------------------------------------------------
// Débit

function barStrip(cuts, total, rest, usable) {
  const kerf = 3;
  const trim = 5;
  const pct = (mm) => `${((mm / total) * 100).toFixed(3)}%`;
  // Étiquette écrite seulement si elle tient dans la pièce (environ 2 % de la barre par caractère).
  const parts = cuts.map((c) => {
    const text = `${c.mark} ${fmtNumber(c.lengthMm)}`;
    return `<div class="cut" style="width:${pct(c.lengthMm + kerf)}" title="${c.mark} ${c.lengthMm} mm">${c.lengthMm / total > text.length * 0.021 ? text : ''}</div>`;
  }).join('');
  return `<div class="bar"><div class="trim" style="width:${pct(trim)}"></div>${parts}`
    + `<div class="off${usable ? ' use' : ''}" style="width:${pct(Math.max(0, rest))}">${rest / total > 0.12 ? `reste ${fmtNumber(rest)}` : ''}</div></div>`;
}

// Liste lisible des coupes d'une barre (les petites pièces n'ont pas la place d'être écrites sur la bande).
const cutList = (cuts) => cutsLine(cuts);

function profileCard(c, state) {
  const head = `<div class="card-head"><b>${esc(c.label)}</b><span class="kg">${fmtKg(c.kg)}</span></div>
    <div class="seg seg3" role="group" aria-label="Source de la matière">
      <button type="button" data-act="mode" data-profile="${c.profileId}" data-val="new" aria-pressed="${c.mode === 'new'}" aria-label="Barres neuves">Barres</button>
      <button type="button" data-act="mode" data-profile="${c.profileId}" data-val="offcuts" aria-pressed="${c.mode === 'offcuts'}" aria-label="Mes chutes">Chutes</button>
      <button type="button" data-act="mode" data-profile="${c.profileId}" data-val="cut" aria-pressed="${c.mode === 'cut'}" aria-label="Commandé à la coupe">À la coupe</button>
    </div>`;
  if (c.mode === 'cut') {
    const list = c.parts.map((p) => `${p.mark} ${fmtNumber(p.lengthMm)} ×${p.qty}`).join(' · ');
    return `<div class="card">${head}<div class="line">Pièces commandées coupées chez le fournisseur : ${list}</div>
      <div class="line">Matière comptée : pièces seules, sans barre entière ni chute.</div></div>`;
  }
  if (c.mode === 'new') {
    const r = c.newBars;
    const reusable = r.reusableOffcuts.map((o) => `${o.count} × ${fmtNumber(o.lengthMm)}`).join(', ');
    let body = `<div class="line">${r.barCount} barre${r.barCount > 1 ? 's' : ''} de 6 m · chute ${fmtPct(r.wastePct)}</div>
      <div class="bars">${r.bars.map((b, i) => `${barStrip(b.cuts, r.stockLengthMm, b.offcutMm, b.offcutUsable)}<div class="bar-list"><b>${i + 1}</b> ${cutList(b.cuts)}</div>`).join('')}</div>`;
    if (reusable) body += `<div class="line">Chutes à garder : ${reusable} mm</div>`;
    if (c.suggestOffcuts) {
      body += `<div class="suggest"><span><b class="miss">La barre neuve ne servirait qu'à ${fmtPct(c.usagePct)}.</b> Tu as un bout de ce profil à l'atelier, ou tu le commandes coupé ?</span>
        <div class="two-btns"><button type="button" class="btn orange" data-act="mode" data-profile="${c.profileId}" data-val="offcuts">Mes chutes</button>
        <button type="button" class="btn orange" data-act="mode" data-profile="${c.profileId}" data-val="cut">À la coupe</button></div></div>`;
    }
    return `<div class="card">${head}${body}</div>`;
  }
  const src = state.sources[c.profileId] ?? { offcuts: [] };
  const rows = src.offcuts.map((o, i) => `<div class="stockrow">
      <input type="number" inputmode="numeric" min="0" placeholder="mm" value="${o.lengthMm ?? ''}" aria-label="Longueur du bout ${i + 1} en mm" data-off="${c.profileId}" data-i="${i}" data-k="lengthMm">
      <span>mm ×</span>
      <input type="number" inputmode="numeric" min="0" placeholder="nb" value="${o.qty ?? ''}" aria-label="Nombre de bouts ${i + 1}" data-off="${c.profileId}" data-i="${i}" data-k="qty">
      <button type="button" class="del" data-act="deloff" data-profile="${c.profileId}" data-i="${i}" aria-label="Retirer ce bout">✕</button>
    </div>`).join('');
  const r = c.offcuts;
  const placed = r.bins.map((b) => `<span>Bout de ${fmtNumber(b.offcutLengthMm)} : ${cutList(b.cuts)} · reste ${fmtNumber(b.remainingMm)}${b.remainingUsable ? ' (à garder)' : ''}</span>`).join('');
  const missing = r.unplaced.reduce((s, u) => s + u.qty, 0);
  const anyLength = src.offcuts.some((o) => o.lengthMm > 0 && o.qty > 0);
  const verdict = !anyLength
    ? '<span class="hint">Saisis la longueur de ton bout et combien tu en as.</span>'
    : missing
    ? `<span class="miss">${missing} pièce${missing > 1 ? 's' : ''} ne passe${missing > 1 ? 'nt' : ''} pas : ajoute un bout ou repasse en barre neuve.</span>`
    : '<span class="fine">Toutes les pièces passent.</span>';
  return `<div class="card">${head}
    <div class="line">Tes bouts de ce profil pour ce chantier :</div>${rows}
    <button type="button" class="btn" data-act="addoff" data-profile="${c.profileId}">+ Ajouter un bout</button>
    <div class="placed">${placed}${verdict}</div>
    <div class="line">Matière comptée : ${fmtMm(r.consumedMm)} (affranchissement, pièces et traits de scie).</div>
  </div>`;
}

// Avant d'envoyer : ce qui manque dans le texte se dit ici, pas après.
export function shareBlock(project) {
  const t = project.totals;
  const todo = t.itemCount - t.okCount;
  const warn = [];
  if (todo) warn.push(`${todo} ouvrage${todo > 1 ? 's' : ''} à compléter : absent${todo > 1 ? 's' : ''} du texte.`);
  if (!t.allPlaced) warn.push('Des pièces ne passent pas dans tes chutes : le texte le signale.');
  return `<section>${warn.map((w) => `<p class="miss">${w}</p>`).join('')}${btn('share', "Envoyer à l'atelier", { cls: 'btn primary', extra: ' id="share-btn"' })}
    <p class="hint" id="share-msg">Tout le chantier en texte : pièces, plan de coupe, tôles, achats. Par WhatsApp, SMS ou e-mail.</p></section>`;
}

// Liste d'achat en tête du débit : ce qu'on commande, une ligne par profil.
function buyList(project) {
  const rows = project.cutting.map((c) => {
    const what = c.mode === 'cut' ? `à la coupe : ${c.parts.reduce((s, p) => s + p.qty, 0)} pièces`
      : c.mode === 'offcuts' ? (c.offcuts.unplaced.length ? `<span class="miss">chutes : ${c.offcuts.unplaced.reduce((n, u) => n + u.qty, 0)} pièce(s) ne passent pas</span>` : 'dans mes chutes')
        : `${c.newBars.barCount} barre${c.newBars.barCount > 1 ? 's' : ''} de 6 m`;
    return `<li><span>${esc(c.label)}</span><b>${what}</b></li>`;
  });
  const sheets = project.sheets.length ? [`<li><span>Tôles</span><b>${project.sheets.reduce((s, x) => s + x.qty, 0)} pièce${project.sheets.reduce((s, x) => s + x.qty, 0) > 1 ? 's' : ''}</b></li>`] : [];
  const bought = project.bought.map((b) => `<li><span>${esc(b.label)}</span><b>× ${b.qty}</b></li>`);
  return `<section><h2>À acheter</h2><ul class="buy-list">${[...rows, ...sheets, ...bought].join('')}</ul></section>`;
}

export function renderDebit({ state, project }) {
  if (!state.items.length) return noItem();
  const t = project.totals;
  if (!project.cutting.length) {
    return `<section><p class="hint">Aucun ouvrage complet : rien à débiter pour l'instant.</p>
      ${btn('goto', 'Aller au chantier', { cls: 'btn primary', extra: ' data-val="chantier"' })}</section>`;
  }
  const detail = [`${t.barCount} barre${t.barCount > 1 ? 's' : ''} neuve${t.barCount > 1 ? 's' : ''} : ${fmtKg(t.newBarsKg)}`];
  if (t.offcutsKg > 0) detail.push(`chutes : ${fmtKg(t.offcutsKg)}`);
  if (t.cutKg > 0) detail.push(`à la coupe : ${fmtKg(t.cutKg)}`);
  if (t.sheetsKg > 0) detail.push(`tôles : ${fmtKg(t.sheetsKg)}`);
  const skipped = t.itemCount - t.okCount;
  const failed = project.error ? `<p class="miss">Débit impossible : ${esc(project.error.message)} Corrige la cote de l'ouvrage concerné.</p>` : '';
  let html = `${failed}<section><div class="total"><span>Matière du chantier</span><b>${fmtKg(t.grandTotalKg)}</b>
      <span>${detail.join(' · ')}</span><span>pièces seules ${fmtKg(t.usefulKg + t.sheetsKg)}</span>
      ${t.allPlaced ? '' : '<span class="bad">Des pièces ne passent pas dans tes chutes.</span>'}
      ${skipped ? `<span class="bad">${skipped} ouvrage${skipped > 1 ? 's' : ''} à compléter, hors débit.</span>` : ''}</div>
      <p class="hint">Les pièces de même profil de tous les ouvrages sont coupées dans les mêmes barres. Le prix est dans l'onglet Prix.</p></section>`;
  html += buyList(project);
  html += `<section><h2>Barres, par profil</h2>${project.cutting.map((c) => profileCard(c, state)).join('')}</section>`;
  if (project.sheets.length) {
    html += `<section><h2>Tôles</h2><div class="card">${project.sheets.map((s) => `<div class="card-head"><span><b>${s.mark}</b> ${fmtNumber(s.widthMm)} × ${fmtNumber(s.heightMm)} × ${fmtNumber(s.thicknessMm)}</span><span>× ${s.qty} · ${fmtKg(s.kg)}</span></div>`).join('')}
      <div class="line">À débiter dans une feuille (débit des tôles : plus tard).</div></div></section>`;
  }
  if (project.bought.length) {
    html += `<section><h2>Pièces achetées</h2><div class="card">${project.bought.map((b) => `<div class="card-head"><span><b>${b.mark}</b> ${esc(b.label)}</span><b>× ${b.qty}</b></div>`).join('')}
      <div class="line">Hors débit, à commander à la pièce.</div></div></section>`;
  }
  return html + shareBlock(project);
}
