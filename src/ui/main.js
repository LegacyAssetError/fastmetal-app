// Démarrage, état et écrans de l'appli.
//
// Un seul état en mémoire ; chaque saisie relance le calcul (moins de 50 ms) et
// met à jour le bandeau. Les calculs viennent de src/core et src/templates :
// rien n'est calculé ici, l'interface ne fait qu'afficher.

import { computeEstimate } from '../core/estimate.js';
import { guardrailOverview, guardrailSpanDetail } from '../templates/guardrail-sketch.js';
import { workshopReport } from '../core/report.js';
import { DEFAULTS, GuardrailError } from '../templates/guardrail.js';
import { CuttingError } from '../core/cutting.js';
import { fmtNumber, fmtMm, fmtKg, fmtPct, esc } from '../core/format.js';
import { APP_VERSION } from './version.js';
import { loadDraft, saveDraft } from '../storage/draft-store.js';

const TABS = ['saisie', 'croquis', 'debit', 'prix'];

// Choix proposés à l'écran, traduits en identifiants de profils.
const SUB_RAILS = {
  rb20: { id: 'round_bar_20', label: 'Rond plein Ø20', small: 'coupe droite', thumb: 'subBar' },
  rt33: { id: 'round_tube_33.7x2', label: 'Tube Ø33,7×2', small: 'gueule de loup', thumb: 'subTube' },
  none: { id: null, label: 'Aucune', small: '', thumb: 'empty' },
};
const PLINTHS = {
  f150: { id: 'flat_bar_150x5', label: 'Plat 150×5', small: 'à 10 mm du sol', thumb: 'plinth150' },
  f100: { id: 'flat_bar_100x5', label: 'Plat 100×5', small: 'à 10 mm du sol', thumb: 'plinth100' },
  none: { id: null, label: 'Aucune', small: '', thumb: 'empty' },
};
const MODEL_INFO = {
  industrial: { label: 'Industriel', small: 'passerelle, quai, machine' },
  building: { label: 'Bâtiment', small: 'balcon, mezzanine, escalier' },
  custom: { label: 'Créer soi-même', small: 'avec les briques' },
};

const DEFAULT_STATE = {
  model: 'industrial',
  use: 'industrial',
  lengthMm: null,
  heightMm: 1100,
  maxSpacingMm: 1500,
  quantity: 1,
  sub: 'rb20',
  plinth: 'f150',
  corner: 'elbow',
  elbowRadiusMm: 76,
  sources: {},
};

let library = null;
let state = loadState();
let tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'saisie';
let estimate = null;   // dernier calcul réussi
let error = null;      // { field, message } si la saisie est refusée

// ---------------------------------------------------------------------------
// État mémorisé (le téléphone peut recharger la page à tout moment)

function loadState() {
  const saved = loadDraft();
  return saved ? { ...structuredClone(DEFAULT_STATE), ...saved } : structuredClone(DEFAULT_STATE);
}

function saveState() {
  saveDraft(state);
}

// ---------------------------------------------------------------------------
// Calcul

function params() {
  const p = {
    model: state.model,
    lengthMm: state.lengthMm ?? undefined,
    heightMm: state.heightMm ?? undefined,
    maxSpacingMm: state.maxSpacingMm ?? undefined,
    quantity: state.quantity ?? undefined,
  };
  if (state.model === 'custom') p.use = state.use;
  if (state.model !== 'building') {
    p.subRailProfileId = SUB_RAILS[state.sub].id;
    p.plinthProfileId = PLINTHS[state.plinth].id;
    p.corner = state.corner;
    p.elbowRadiusMm = state.elbowRadiusMm ?? undefined;
  }
  return p;
}

const FIELD_OF_CODE = {
  invalid_length: 'lengthMm', length_too_long: 'lengthMm', length_too_short: 'lengthMm', handrail_split: 'maxSpacingMm',
  invalid_height: 'heightMm', height_too_low: 'heightMm', baluster_too_short: 'heightMm',
  invalid_spacing: 'maxSpacingMm', invalid_quantity: 'quantity', invalid_elbow: 'elbowRadiusMm',
};

function recompute() {
  error = null;
  if (!(state.lengthMm > 0)) {
    estimate = null;
    error = { field: 'lengthMm', message: 'Saisis la longueur totale pour lancer le calcul.', soft: true };
    return;
  }
  try {
    // L'état garde les lignes de chutes vides pour l'écran ; le calcul ne reçoit que les lignes complètes.
    estimate = computeEstimate({ params: params(), library, sources: cleanSources() });
  } catch (e) {
    if (!(e instanceof GuardrailError || e instanceof CuttingError)) throw e;
    estimate = null;
    error = { field: FIELD_OF_CODE[e.code] ?? null, message: e.message };
  }
}

// ---------------------------------------------------------------------------
// Bandeau du haut

function renderSummary() {
  const el = document.getElementById('summary');
  if (!estimate) {
    el.innerHTML = `<span>${error?.soft ? 'Saisis la longueur' : 'Saisie à corriger'}</span>`;
    return;
  }
  const g = estimate.guardrail;
  const pieces = g.parts.reduce((s, p) => s + p.qty, 0);
  const warn = g.checks.filter((c) => c.level === 'alert').length;
  el.innerHTML = `<span><b>${g.geometry.posts * g.params.quantity}</b> poteaux</span>`
    + `<span><b>${pieces}</b> pièces</span>`
    + `<span><b>${fmtNumber(estimate.totals.totalKg, 1)}</b> kg achetés</span>`
    + (warn ? `<span class="warn-count">${warn} à vérifier</span>` : '');
}

// ---------------------------------------------------------------------------
// Vignettes dessinées

const THUMB = {
  frame: '<line x1="2" y1="57" x2="98" y2="57" stroke="currentColor" stroke-dasharray="4 3" opacity=".6"/>'
    + '<rect x="8" y="10" width="6" height="47" fill="currentColor"/><rect x="86" y="10" width="6" height="47" fill="currentColor"/>'
    + '<rect x="4" y="6" width="92" height="6" rx="3" fill="currentColor"/>',
};
const THUMBS = {
  industrial: '<line x1="2" y1="57" x2="98" y2="57" stroke="currentColor" stroke-dasharray="4 3" opacity=".6"/>'
    + '<path d="M11 57V20a12 12 0 0 1 12-12h54a12 12 0 0 1 12 12v37" fill="none" stroke="currentColor" stroke-width="6"/>'
    + '<rect x="47" y="11" width="6" height="46" fill="currentColor"/><rect x="14" y="32" width="72" height="3" fill="currentColor" opacity=".8"/>'
    + '<rect x="14" y="44" width="72" height="9" fill="currentColor" opacity=".5"/>',
  building: THUMB.frame + '<rect x="14" y="48" width="72" height="4" fill="currentColor" opacity=".8"/>'
    + Array.from({ length: 8 }, (_, i) => `<rect x="${19 + i * 9}" y="12" width="2.5" height="36" fill="currentColor" opacity=".6"/>`).join(''),
  custom: '<line x1="2" y1="57" x2="98" y2="57" stroke="currentColor" stroke-dasharray="4 3" opacity=".6"/>'
    + '<rect x="8" y="10" width="6" height="47" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3"/>'
    + '<rect x="86" y="10" width="6" height="47" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3"/>'
    + '<rect x="4" y="5" width="92" height="6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3"/>'
    + '<path d="M50 24v18M41 33h18" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
  subBar: THUMB.frame + '<rect x="14" y="30" width="72" height="3" rx="1.5" class="hl" fill="currentColor"/>',
  subTube: THUMB.frame + '<rect x="14" y="29" width="72" height="5" rx="2.5" class="hl" fill="currentColor"/>',
  plinth150: THUMB.frame + '<rect x="14" y="43" width="72" height="11" class="hl" fill="currentColor"/>',
  plinth100: THUMB.frame + '<rect x="14" y="47" width="72" height="7" class="hl" fill="currentColor"/>',
  empty: THUMB.frame,
  elbow: '<line x1="2" y1="57" x2="98" y2="57" stroke="currentColor" stroke-dasharray="4 3" opacity=".6"/>'
    + '<path d="M20 57V30a18 18 0 0 1 18-18h56" fill="none" stroke="currentColor" stroke-width="8"/>'
    + '<path d="M20 30a18 18 0 0 1 18-18" fill="none" class="hl" stroke="currentColor" stroke-width="8"/>',
  fishmouth: '<line x1="2" y1="57" x2="98" y2="57" stroke="currentColor" stroke-dasharray="4 3" opacity=".6"/>'
    + '<rect x="16" y="14" width="8" height="43" fill="currentColor"/><rect x="12" y="8" width="84" height="8" rx="4" fill="currentColor"/>',
  miter: '<line x1="2" y1="57" x2="98" y2="57" stroke="currentColor" stroke-dasharray="4 3" opacity=".6"/>'
    + '<path d="M16 57V8h80v8H24v41z" fill="currentColor"/>',
  bent: '<line x1="2" y1="57" x2="98" y2="57" stroke="currentColor" stroke-dasharray="4 3" opacity=".6"/>'
    + '<path d="M20 57V40a28 28 0 0 1 28-28h46" fill="none" stroke="currentColor" stroke-width="8"/>',
};
const thumb = (name) => `<svg viewBox="0 0 100 60" aria-hidden="true">${THUMBS[name]}</svg>`;

function tile({ act, val, pressed, label, small = '', pic, disabled = false }) {
  return `<button type="button" class="tile" data-act="${act}" data-val="${val}" aria-pressed="${pressed}"${disabled ? ' disabled' : ''}>`
    + `${thumb(pic)}<span>${label}</span>${small ? `<small>${small}</small>` : ''}</button>`;
}

// ---------------------------------------------------------------------------
// Écran Saisie

function numberField(key, label, { unit = 'mm', step = null, placeholder = '' } = {}) {
  const v = state[key];
  const err = error && error.field === key && !error.soft ? error.message : '';
  const tip = error && error.field === key && error.soft ? error.message : '';
  const stepBtns = step
    ? `<button type="button" class="step" data-step="${key}" data-delta="-${step}" aria-label="${label} moins ${step}">−</button>`
      + `<button type="button" class="step" data-step="${key}" data-delta="${step}" aria-label="${label} plus ${step}">+</button>`
    : '';
  return `<div class="field">
    <label for="f-${key}">${label}</label>
    <div class="row"><input id="f-${key}" data-field="${key}" type="number" inputmode="numeric" min="0" step="1"
      value="${v ?? ''}" placeholder="${placeholder}" aria-invalid="${err ? 'true' : 'false'}" aria-describedby="e-${key}">
      ${unit ? `<span class="unit">${unit}</span>` : ''}${stepBtns}</div>
    <div class="error" id="e-${key}" role="alert">${esc(err)}</div>${tip ? `<p class="hint">${esc(tip)}</p>` : ''}
  </div>`;
}

function renderSaisie() {
  const rails = state.model !== 'building';
  const models = Object.entries(MODEL_INFO)
    .map(([val, m]) => tile({ act: 'model', val, pressed: state.model === val, label: m.label, small: m.small, pic: val }))
    .join('');
  let html = `<section><h2>Ouvrage</h2><div class="tiles">${models}</div></section>`;

  if (state.model === 'custom') {
    html += `<section><h3>Usage</h3><div class="seg" role="group" aria-label="Usage">
      <button type="button" data-act="use" data-val="building" aria-pressed="${state.use === 'building'}">Bâtiment</button>
      <button type="button" data-act="use" data-val="industrial" aria-pressed="${state.use === 'industrial'}">Industriel</button>
    </div><p class="hint">L'usage choisit les contrôles « à vérifier » : 110 mm de vide en bâtiment, 500 mm en industriel.</p></section>`;
  }

  html += `<section><h2>Cotes</h2>
    ${numberField('lengthMm', 'Longueur totale', { placeholder: 'ex. 4000' })}
    ${numberField('heightMm', 'Hauteur finie', { step: 50 })}
    ${numberField('maxSpacingMm', 'Entraxe maxi des poteaux', { step: 100 })}
    ${numberField('quantity', "Nombre d'ouvrages identiques", { unit: '', step: 1 })}
  </section>`;

  if (rails) {
    const subs = Object.entries(SUB_RAILS).map(([val, s]) => tile({ act: 'sub', val, pressed: state.sub === val, label: s.label, small: s.small, pic: s.thumb })).join('');
    const plinths = Object.entries(PLINTHS).map(([val, s]) => tile({ act: 'plinth', val, pressed: state.plinth === val, label: s.label, small: s.small, pic: s.thumb })).join('');
    html += `<section><h3>Sous-lisse</h3><div class="tiles">${subs}</div></section>
      <section><h3>Plinthe</h3><div class="tiles">${plinths}</div></section>
      <section><h3>Angle aux extrémités</h3><div class="tiles four">
        ${tile({ act: 'corner', val: 'elbow', pressed: state.corner === 'elbow', label: 'Coude soudé 90°', small: 'pièce achetée', pic: 'elbow' })}
        ${tile({ act: 'corner', val: 'fishmouth', pressed: state.corner === 'fishmouth', label: 'Gueule de loup', small: 'main courante posée', pic: 'fishmouth' })}
        ${tile({ act: 'none', val: '', pressed: false, label: 'Onglet 45°', small: 'plus tard', pic: 'miter', disabled: true })}
        ${tile({ act: 'none', val: '', pressed: false, label: 'Tube cintré', small: 'plus tard', pic: 'bent', disabled: true })}
      </div>
      ${state.corner === 'elbow' ? numberField('elbowRadiusMm', 'Rayon du coude, à l\'axe') + '<p class="hint">76 mm : coude 3D courant pour le Ø60,3, à vérifier sur la fiche du fournisseur.</p>' : ''}
      </section>
      <p class="fixed">Poteaux et main courante : tube rond Ø60,3×3. Platines 100×100×8. Barres de 6 m, trait de scie 3 mm, affranchissement 5 mm.</p>`;
  } else {
    html += `<p class="fixed">Modèle bâtiment : poteaux tube carré 40×40×2, main courante et lisse basse tube 40×20×2 à plat, barreaux carré plein 14, vide maxi 110 mm, lisse basse à 50 mm du sol, platines 100×100×8. Barres de 6 m.</p>`;
  }
  if (error && !error.field && !error.soft) html += `<p class="miss" role="alert">${esc(error.message)}</p>`;
  html += `<div class="seg" style="grid-template-columns:1fr"><button type="button" data-act="goto" data-val="croquis" aria-pressed="true">Voir le croquis</button></div>`;
  html += `<footer class="version">FastMetal ${esc(APP_VERSION)} · version d'essai · calculs indicatifs</footer>`;
  return html;
}

// Mise à jour légère pendant la frappe : messages d'erreur et bandeau, sans tout redessiner.
function refreshFieldErrors() {
  document.querySelectorAll('[data-field]').forEach((input) => {
    const key = input.dataset.field;
    const err = error && error.field === key && !error.soft ? error.message : '';
    input.setAttribute('aria-invalid', err ? 'true' : 'false');
    const box = document.getElementById(`e-${key}`);
    if (box) box.textContent = err;
  });
}

// ---------------------------------------------------------------------------
// Écran Croquis

function needInput() {
  return `<section><p class="miss">${esc(error?.message ?? 'Saisie incomplète.')}</p>
    <div class="seg" style="grid-template-columns:1fr"><button type="button" data-act="goto" data-val="saisie" aria-pressed="true">Retour à la saisie</button></div></section>`;
}

// Alertes en orange ; rappels (toujours présents) en gris, repliés.
function checksList(checks) {
  const alerts = checks.filter((c) => c.level === 'alert');
  const notes = checks.filter((c) => c.level !== 'alert');
  const item = (c) => `<li>${esc(c.message)}${c.norm ? `<span class="norm">${esc(c.norm)}</span>` : ''}</li>`;
  let html = alerts.length
    ? `<ul class="checks">${alerts.map(item).join('')}</ul>`
    : '<p class="fine">Aucune alerte sur cette saisie.</p>';
  if (notes.length) {
    html += `<details class="notes"><summary>Rappels (${notes.length})</summary><ul class="checks soft">${notes.map(item).join('')}</ul></details>`;
  }
  return html;
}

function partsTable(g) {
  const label = (id) => {
    try { return library.profiles.find((p) => p.id === id)?.label.fr ?? id; } catch { return id; }
  };
  const rows = g.parts.map((p) => `<tr><td class="mark">${p.mark}</td><td>${esc(p.label)}<br><small>${esc(label(p.profileId))}</small></td>`
    + `<td class="num">${fmtNumber(p.lengthMm)}</td><td class="num">${p.qty}</td></tr>`).join('');
  const bought = g.bought.map((b) => `<tr><td class="mark">${b.mark}</td><td>${esc(b.label)}<br><small>pièce achetée, hors débit</small></td>`
    + `<td class="num">—</td><td class="num">${b.qty}</td></tr>`).join('');
  return `<div class="table-wrap"><table><thead><tr><th>Rep.</th><th>Pièce</th><th class="num">Coupe mm</th><th class="num">Qté</th></tr></thead>
    <tbody>${rows}${bought}</tbody></table></div>`;
}

const LEGEND = `<div class="legend">
  <span style="--c:var(--steel)">tubes et lisses</span><span style="--c:var(--fill)">plinthe, barreaux</span>
  <span style="--c:var(--elbow)">coudes (achetés)</span><span style="--c:var(--plate)">platines</span>
  <span style="--c:var(--check)">joint de main courante</span><span style="--c:var(--action)">cote de coupe</span></div>`;

function renderCroquis() {
  if (!estimate) return needInput();
  const g = estimate.guardrail;
  return `<section><h2>Travée type</h2><div class="sketch-wrap">${guardrailSpanDetail(g)}</div>
      <p class="hint">Cotes en mm. Les bulles renvoient à la liste de pièces. Tourne le téléphone pour agrandir.</p></section>
    <section><h2>Vue d'ensemble</h2><div class="sketch-wrap">${guardrailOverview(g)}</div>${LEGEND}</section>
    <section><h3>Contrôles</h3>${checksList(g.checks)}</section>
    <section><h3>Pièces à couper${g.params.quantity > 1 ? ` (${g.params.quantity} ouvrages)` : ''}</h3>${partsTable(g)}</section>
    ${shareButton()}`;
}

function shareButton() {
  return `<section><button type="button" class="btn primary" data-act="share">Envoyer à l'atelier</button>
    <p class="hint" id="share-msg">Liste de pièces et plan de coupe, en texte, par WhatsApp, SMS ou e-mail.</p></section>`;
}

async function share() {
  if (!estimate) return;
  const text = workshopReport(estimate, { version: APP_VERSION });
  const msg = document.getElementById('share-msg');
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Garde-corps FastMetal', text });
      return;
    }
    await navigator.clipboard.writeText(text);
    if (msg) msg.textContent = 'Texte copié : colle-le dans ton message.';
  } catch (e) {
    if (e?.name === 'AbortError') return; // partage annulé
    if (msg) msg.textContent = "Partage impossible sur cet appareil.";
  }
}

// ---------------------------------------------------------------------------
// Écran Débit

function barStrip(cuts, trim, kerf, total, rest, usable) {
  const pct = (mm) => `${((mm / total) * 100).toFixed(3)}%`;
  const parts = cuts.map((c) => `<div class="cut" style="width:${pct(c.lengthMm + kerf)}" title="${c.mark} ${c.lengthMm} mm">${(c.lengthMm / total) > 0.09 ? `${c.mark} ${fmtNumber(c.lengthMm)}` : ''}</div>`).join('');
  return `<div class="bar"><div class="trim" style="width:${pct(trim)}"></div>${parts}`
    + `<div class="off${usable ? ' use' : ''}" style="width:${pct(Math.max(0, rest))}">${rest / total > 0.12 ? `reste ${fmtNumber(rest)}` : ''}</div></div>`;
}

function profileCard(c) {
  const kerf = 3;
  const trim = 5;
  const head = `<div class="card-head"><b>${esc(c.label)}</b><span class="kg">${fmtKg(c.kg)}</span></div>
    <div class="seg" role="group" aria-label="Source de la matière">
      <button type="button" data-act="mode" data-profile="${c.profileId}" data-val="new" aria-pressed="${c.mode === 'new'}">Barre neuve</button>
      <button type="button" data-act="mode" data-profile="${c.profileId}" data-val="offcuts" aria-pressed="${c.mode === 'offcuts'}">Mes chutes</button>
    </div>`;
  if (c.mode === 'new') {
    const r = c.newBars;
    const reusable = r.reusableOffcuts.map((o) => `${o.count} × ${fmtNumber(o.lengthMm)}`).join(', ');
    let body = `<div class="line">${r.barCount} barre${r.barCount > 1 ? 's' : ''} de 6 m · sert à ${fmtPct(c.usagePct)} · chute ${fmtPct(r.wastePct)}</div>
      <div class="bars">${r.bars.map((b) => barStrip(b.cuts, trim, kerf, r.stockLengthMm, b.offcutMm, b.offcutUsable)).join('')}</div>`;
    if (reusable) body += `<div class="line">Chutes à garder : ${reusable} mm</div>`;
    if (c.suggestOffcuts) {
      body += `<div class="suggest"><span><b class="miss">La barre neuve ne servirait qu'à ${fmtPct(c.usagePct)}.</b> Tu as un bout de ce profil à l'atelier ?</span>
        <button type="button" class="btn orange" data-act="mode" data-profile="${c.profileId}" data-val="offcuts">Prendre dans mes chutes</button></div>`;
    }
    return `<div class="card">${head}${body}</div>`;
  }
  const src = state.sources[c.profileId] ?? { offcuts: [] };
  const rows = (src.offcuts.length ? src.offcuts : []).map((o, i) => `<div class="stockrow">
      <input type="number" inputmode="numeric" min="0" placeholder="longueur" value="${o.lengthMm ?? ''}" aria-label="Longueur du bout ${i + 1} en mm" data-off="${c.profileId}" data-i="${i}" data-k="lengthMm">
      <span>mm ×</span>
      <input type="number" inputmode="numeric" min="0" placeholder="nb" value="${o.qty ?? ''}" aria-label="Nombre de bouts ${i + 1}" data-off="${c.profileId}" data-i="${i}" data-k="qty">
      <button type="button" class="del" data-act="deloff" data-profile="${c.profileId}" data-i="${i}" aria-label="Retirer ce bout">✕</button>
    </div>`).join('');
  const r = c.offcuts;
  const placed = r.bins.map((b) => `<span>Bout de ${fmtNumber(b.offcutLengthMm)} : ${b.cuts.map((x) => `${x.mark} ${fmtNumber(x.lengthMm)}`).join(', ')} · reste ${fmtNumber(b.remainingMm)}${b.remainingUsable ? ' (à garder)' : ''}</span>`).join('');
  const missing = r.unplaced.reduce((s, u) => s + u.qty, 0);
  const verdict = missing
    ? `<span class="miss">${missing} pièce${missing > 1 ? 's' : ''} ne passe${missing > 1 ? 'nt' : ''} pas : ajoute un bout ou repasse en barre neuve.</span>`
    : '<span class="fine">Toutes les pièces passent.</span>';
  return `<div class="card">${head}
    <div class="line">Tes bouts de ce profil pour ce chantier :</div>
    ${rows}
    <button type="button" class="btn" data-act="addoff" data-profile="${c.profileId}">+ Ajouter un bout</button>
    <div class="placed">${placed}${verdict}</div>
    <div class="line">Matière comptée : ${fmtMm(r.consumedMm)} (affranchissement, pièces et traits de scie).</div>
  </div>`;
}

function renderDebit() {
  if (!estimate) return needInput();
  const t = estimate.totals;
  const bought = estimate.guardrail.bought;
  const parts = [`${t.barCount} barre${t.barCount > 1 ? 's' : ''} neuve${t.barCount > 1 ? 's' : ''} : ${fmtKg(t.newBarsKg)}`];
  if (t.offcutsKg > 0) parts.push(`chutes : ${fmtKg(t.offcutsKg)}`);
  return `<section><div class="total"><span>Matière</span><b>${fmtKg(t.totalKg)}</b>
      <span>${parts.join(' · ')} · pièces seules ${fmtKg(t.usefulKg)}</span>
      ${t.allPlaced ? '' : '<span class="bad">Des pièces ne passent pas dans tes chutes.</span>'}</div>
      <p class="hint">Pas de prix pour l'instant : il viendra avec l'écran Prix.</p></section>
    <section><h2>Par profil</h2>${estimate.cutting.map(profileCard).join('')}</section>
    ${bought.length ? `<section><h2>Pièces achetées</h2><div class="card">${bought.map((b) => `<div class="card-head"><span>${esc(b.label)}</span><b>× ${b.qty}</b></div>`).join('')}<div class="line">Hors débit, à commander à la pièce.</div></div></section>` : ''}
    ${shareButton()}`;
}

// ---------------------------------------------------------------------------
// Écran Prix

function renderPrix() {
  return `<section><h2>Prix</h2>
    <p>Le prix estimatif arrive dans une prochaine version.</p>
    <p class="hint">Il se construira avec ton prix de base au kg et ton taux horaire : l'appli ne livre aucun prix fournisseur. Avant, il faut les réponses d'un chargé d'affaires sur la façon de chiffrer.</p>
  </section>`;
}

// ---------------------------------------------------------------------------
// Rendu et navigation

function render({ focus = false } = {}) {
  recompute();
  renderSummary();
  const screen = document.getElementById('screen');
  const html = { saisie: renderSaisie, croquis: renderCroquis, debit: renderDebit, prix: renderPrix }[tab]();
  screen.innerHTML = html;
  document.querySelectorAll('.tabbar button').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (focus) screen.focus({ preventScroll: true });
}

function goto(next, { push = true } = {}) {
  if (!TABS.includes(next)) return;
  tab = next;
  // Bouton Retour d'Android : revient à l'onglet précédent.
  if (push && location.hash.slice(1) !== next) history.pushState({ tab: next }, '', `#${next}`);
  render({ focus: true });
  window.scrollTo(0, 0);
}

function setOffcut(profileId, i, key, value) {
  const src = state.sources[profileId];
  if (!src?.offcuts[i]) return;
  const n = Math.floor(Number(value));
  src.offcuts[i][key] = Number.isFinite(n) && n > 0 ? n : null;
}

// Les bouts saisis sans longueur ou sans nombre sont ignorés par le calcul.
function cleanSources() {
  const out = {};
  for (const [id, s] of Object.entries(state.sources)) {
    out[id] = { mode: s.mode, offcuts: (s.offcuts ?? []).filter((o) => o.lengthMm > 0 && o.qty > 0) };
  }
  return out;
}

function bindEvents() {
  document.querySelector('.tabbar').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (b) goto(b.dataset.tab);
  });
  window.addEventListener('popstate', () => {
    const h = location.hash.slice(1);
    goto(TABS.includes(h) ? h : 'saisie', { push: false });
  });

  const screen = document.getElementById('screen');
  screen.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.step) {
      const key = b.dataset.step;
      const base = Number(state[key]) || DEFAULTS.industrial[key] || 0;
      state[key] = Math.max(key === 'quantity' ? 1 : 0, base + Number(b.dataset.delta));
      saveState();
      render();
      return;
    }
    const { act, val } = b.dataset;
    if (!act) return;
    if (act === 'goto') return goto(val);
    if (act === 'share') return share();
    if (act === 'model') {
      state.model = val;
      state.heightMm = val === 'building' || (val === 'custom' && state.use === 'building') ? 1000 : 1100;
    } else if (act === 'use') {
      state.use = val;
      state.heightMm = val === 'building' ? 1000 : 1100;
    } else if (act === 'sub' || act === 'plinth' || act === 'corner') {
      state[act] = val;
    } else if (act === 'mode') {
      const id = b.dataset.profile;
      const src = state.sources[id] ?? { mode: 'new', offcuts: [] };
      src.mode = val;
      if (val === 'offcuts' && src.offcuts.length === 0) src.offcuts.push({ lengthMm: null, qty: 1 });
      state.sources[id] = src;
    } else if (act === 'addoff') {
      state.sources[b.dataset.profile].offcuts.push({ lengthMm: null, qty: 1 });
    } else if (act === 'deloff') {
      state.sources[b.dataset.profile].offcuts.splice(Number(b.dataset.i), 1);
    } else {
      return;
    }
    saveState();
    render();
  });

  // Cotes : calcul à chaque frappe, sans redessiner le formulaire (le curseur reste en place).
  screen.addEventListener('input', (e) => {
    const input = e.target.closest('input[data-field]');
    if (!input) return;
    const v = input.value.trim() === '' ? null : Number(input.value);
    state[input.dataset.field] = v;
    saveState();
    recompute();
    renderSummary();
    refreshFieldErrors();
  });
  // Bouts de chute : recalcul quand on quitte le champ (le clavier se ferme).
  screen.addEventListener('change', (e) => {
    const input = e.target.closest('input[data-off]');
    if (!input) return;
    setOffcut(input.dataset.off, Number(input.dataset.i), input.dataset.k, input.value);
    saveState();
    render();
  });
}

async function start() {
  try {
    const res = await fetch('data/profiles.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    library = await res.json();
  } catch (e) {
    document.getElementById('screen').innerHTML = `<p class="fatal">Bibliothèque de profils introuvable (${esc(e.message)}). Recharge la page avec du réseau une première fois.</p>`;
    return;
  }
  bindEvents();
  history.replaceState({ tab }, '', `#${tab}`);
  render();
  // Hors ligne : service worker en HTTPS. Sur le PC de développement, seulement avec ?sw=1,
  // sinon le cache servirait d'anciennes versions des fichiers pendant qu'on les modifie.
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || (local && new URLSearchParams(location.search).has('sw')))) {
    // Mise à jour publiée : le nouveau service worker prend la main, on recharge une fois
    // pour afficher la nouvelle version tout de suite (la saisie est gardée).
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js').catch(() => { /* l'appli marche quand même, en ligne */ });
  }
}

start();
