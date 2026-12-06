// Formulaires de saisie, un par type d'ouvrage.
//
// Chaque type décrit : ses valeurs de départ (ui), la traduction en paramètres
// du gabarit (toParams), un titre court et le rendu de son formulaire. Les choix
// se font par vignettes dessinées ; les cotes par gros champs numériques.

import { fmtNumber, esc } from '../core/format.js';
import { thumb } from './thumbs.js';

// ---------------------------------------------------------------------------
// Briques de formulaire

// Valeur d'une vignette dans un attribut HTML, sans perdre son type.
export function encodeVal(v) {
  if (v === null || v === undefined) return 'z:';
  if (typeof v === 'number') return `n:${v}`;
  if (typeof v === 'boolean') return `b:${v}`;
  return `s:${v}`;
}
export function decodeVal(s) {
  const [k, ...rest] = s.split(':');
  const v = rest.join(':');
  if (k === 'n') return Number(v);
  if (k === 'b') return v === 'true';
  if (k === 'z') return null;
  return v;
}

function tile({ key, val, current, label, small = '', pic, disabled = false }) {
  const pressed = !disabled && current === val;
  return `<button type="button" class="tile" data-act="set" data-key="${key}" data-val="${encodeVal(val)}" aria-pressed="${pressed}"${disabled ? ' disabled' : ''}>`
    + `${thumb(pic)}<span>${label}</span>${small ? `<small>${small}</small>` : ''}</button>`;
}

function tiles(title, key, current, options, { four = false, hint = '' } = {}) {
  return `<section><h3>${title}</h3><div class="tiles${four ? ' four' : ''}">${options.map((o) => tile({ key, current, ...o })).join('')}</div>${hint ? `<p class="hint">${hint}</p>` : ''}</section>`;
}

function numberField(ui, key, label, err, { unit = 'mm', step = null, placeholder = '', min = 0 } = {}) {
  const v = ui[key];
  const hard = err && err.field === key && !err.soft ? err.message : '';
  const tip = err && err.field === key && err.soft ? err.message : '';
  const stepBtns = step
    ? `<button type="button" class="step" data-step="${key}" data-delta="-${step}" data-min="${min}" aria-label="${label} moins ${step}">−</button>`
      + `<button type="button" class="step" data-step="${key}" data-delta="${step}" data-min="${min}" aria-label="${label} plus ${step}">+</button>`
    : '';
  return `<div class="field">
    <label for="f-${key}">${label}</label>
    <div class="row"><input id="f-${key}" data-field="${key}" type="number" inputmode="decimal" enterkeyhint="next" min="${min}" step="any"
      value="${v ?? ''}" placeholder="${placeholder}" aria-invalid="${hard ? 'true' : 'false'}" aria-describedby="e-${key}">
      ${unit ? `<span class="unit">${unit}</span>` : ''}${stepBtns}</div>
    <div class="error" id="e-${key}" role="alert">${esc(hard)}</div><p class="hint" id="t-${key}"${tip ? '' : ' hidden'}>${esc(tip)}</p>
  </div>`;
}

const section = (title, html) => `<section><h2>${title}</h2>${html}</section>`;
const fine = (title, html) => `<details class="fine-settings"><summary>${title}</summary><div class="fine-body">${html}</div></details>`;
const quantity = (ui, err) => numberField(ui, 'quantity', "Nombre d'ouvrages identiques", err, { unit: '', step: 1, min: 1 });

// Profils proposés en vignettes (identifiants de data/profiles.json).
const FRAME_TUBES = [
  { val: 'precision_square_tube_30x30x2', label: 'Tube 30×30', small: 'ép. 2', pic: 'tube' },
  { val: 'precision_square_tube_40x40x2', label: 'Tube 40×40', small: 'ép. 2', pic: 'tube' },
  { val: 'precision_square_tube_50x50x2', label: 'Tube 50×50', small: 'ép. 2', pic: 'tube' },
  { val: 'precision_rect_tube_40x20x2', label: 'Tube 40×20', small: 'ép. 2', pic: 'tube' },
];
const BARS = [
  { val: 'square_bar_14', label: 'Carré 14', pic: 'bar' },
  { val: 'square_bar_16', label: 'Carré 16', pic: 'bar' },
  { val: 'round_bar_16', label: 'Rond 16', pic: 'round' },
  { val: 'precision_square_tube_20x20x2', label: 'Tube 20×20', small: 'ép. 2', pic: 'tube' },
];
const RAILS = [
  { val: 'precision_square_tube_20x20x2', label: 'Tube 20×20', small: 'ép. 2', pic: 'tube' },
  { val: 'precision_square_tube_25x25x2', label: 'Tube 25×25', small: 'ép. 2', pic: 'tube' },
  { val: 'precision_rect_tube_40x20x2', label: 'Tube 40×20', small: 'ép. 2', pic: 'tube' },
  { val: 'round_bar_16', label: 'Rond 16', pic: 'round' },
];
const SHEETS = [
  { val: 1.5, label: 'Tôle 1,5', pic: 'sheetT' },
  { val: 2, label: 'Tôle 2', pic: 'sheetT' },
  { val: 3, label: 'Tôle 3', pic: 'sheetT' },
];
const THICK_SHEETS = [...SHEETS, { val: 4, label: 'Tôle 4', pic: 'sheetT' }, { val: 5, label: 'Tôle 5', pic: 'sheetT' }];
const INFILLS = [
  { val: 'bars', label: 'Barreaux', small: 'verticaux', pic: 'infillBars' },
  { val: 'rails', label: 'Lisses', small: 'horizontales', pic: 'infillRails' },
  { val: 'sheet', label: 'Tôle', pic: 'infillSheet' },
  { val: 'none', label: 'Vide', pic: 'infillNone' },
];

// Changer de remplissage remet un profil qui lui convient (barreau plein ou lisse en tube).
function fixBarProfile(ui, key) {
  if (key !== 'infill') return;
  const list = ui.infill === 'rails' ? RAILS : BARS;
  if (!list.some((o) => o.val === ui.barProfileId)) ui.barProfileId = list[0].val;
}

function infillBlock(ui, { thick = false } = {}) {
  let html = tiles('Remplissage', 'infill', ui.infill, INFILLS, { four: true });
  if (ui.infill === 'bars') html += tiles('Barreaux', 'barProfileId', ui.barProfileId, BARS, { four: true, hint: 'Vide maxi 110 mm entre barreaux, même vide partout.' });
  if (ui.infill === 'rails') html += tiles('Lisses', 'barProfileId', ui.barProfileId, RAILS, { four: true, hint: 'Comme un garde-corps à lisses : vide maxi 110 mm, même vide partout.' });
  if (ui.infill === 'sheet') html += tiles('Épaisseur de tôle', 'sheetThicknessMm', ui.sheetThicknessMm, thick ? THICK_SHEETS : SHEETS, { hint: 'Une face, posée en applique sur le cadre.' });
  return html;
}

// ---------------------------------------------------------------------------
// Garde-corps (modèles de la session 5)

const SUB_RAILS = {
  rb20: { id: 'round_bar_20', label: 'Rond plein Ø20', small: 'coupe droite', pic: 'subBar' },
  rt33: { id: 'round_tube_33.7x2', label: 'Tube Ø33,7×2', small: 'gueule de loup', pic: 'subTube' },
  none: { id: null, label: 'Aucune', small: '', pic: 'empty' },
};
const PLINTHS = {
  f150: { id: 'flat_bar_150x5', label: 'Plat 150×5', small: 'à 10 mm du sol', pic: 'plinth150' },
  f100: { id: 'flat_bar_100x5', label: 'Plat 100×5', small: 'à 10 mm du sol', pic: 'plinth100' },
  none: { id: null, label: 'Aucune', small: '', pic: 'empty' },
};

const guardrail = {
  label: 'Garde-corps',
  pic: 'guardrail',
  mainField: 'lengthMm',
  mainTip: 'Saisis la longueur totale pour lancer le calcul.',
  defaults: () => ({
    model: 'industrial', use: 'industrial', lengthMm: null, heightMm: 1100, maxSpacingMm: 1500, quantity: 1,
    sub: 'rb20', plinth: 'f150', corner: 'elbow', elbowRadiusMm: 76,
  }),
  toParams(ui) {
    const p = { model: ui.model, lengthMm: ui.lengthMm ?? undefined, heightMm: ui.heightMm ?? undefined, maxSpacingMm: ui.maxSpacingMm ?? undefined, quantity: ui.quantity ?? undefined };
    if (ui.model === 'custom') p.use = ui.use;
    if (ui.model !== 'building') {
      p.subRailProfileId = SUB_RAILS[ui.sub]?.id ?? null;
      p.plinthProfileId = PLINTHS[ui.plinth]?.id ?? null;
      p.corner = ui.corner;
      p.elbowRadiusMm = ui.elbowRadiusMm ?? undefined;
    }
    return p;
  },
  onSet(ui, key) {
    // Changer de modèle ou d'usage remet la hauteur courante de cet usage.
    if (key === 'model' || key === 'use') ui.heightMm = ui.model === 'building' || (ui.model === 'custom' && ui.use === 'building') ? 1000 : 1100;
  },
  title: (ui) => `Garde-corps${ui.lengthMm ? ` ${fmtNumber(ui.lengthMm)} × ${fmtNumber(ui.heightMm ?? 0)}` : ''}`,
  fieldOfCode: {
    invalid_length: 'lengthMm', length_too_long: 'lengthMm', length_too_short: 'lengthMm', handrail_split: 'maxSpacingMm',
    invalid_height: 'heightMm', height_too_low: 'heightMm', baluster_too_short: 'heightMm',
    invalid_spacing: 'maxSpacingMm', invalid_quantity: 'quantity', invalid_elbow: 'elbowRadiusMm',
    part_too_long: 'heightMm', part_too_short: 'lengthMm',
  },
  render(ui, err) {
    let html = tiles('Modèle', 'model', ui.model, [
      { val: 'industrial', label: 'Industriel', small: 'passerelle, quai', pic: 'industrial' },
      { val: 'building', label: 'Bâtiment', small: 'balcon, escalier', pic: 'building' },
      { val: 'custom', label: 'Créer soi-même', small: 'avec les briques', pic: 'custom' },
    ]);
    if (ui.model === 'custom') {
      html += `<section><h3>Usage</h3><div class="seg" role="group" aria-label="Usage">
        <button type="button" data-act="set" data-key="use" data-val="s:building" aria-pressed="${ui.use === 'building'}">Bâtiment</button>
        <button type="button" data-act="set" data-key="use" data-val="s:industrial" aria-pressed="${ui.use === 'industrial'}">Industriel</button>
      </div><p class="hint">L'usage choisit les contrôles : 110 mm de vide en bâtiment, 500 mm en industriel.</p></section>`;
    }
    html += section('Cotes', numberField(ui, 'lengthMm', 'Longueur totale', err, { placeholder: 'ex. 4000' })
      + numberField(ui, 'heightMm', 'Hauteur finie', err, { step: 50 })
      + numberField(ui, 'maxSpacingMm', 'Entraxe maxi des poteaux', err, { step: 100 })
      + quantity(ui, err));
    if (ui.model !== 'building') {
      html += tiles('Sous-lisse', 'sub', ui.sub, Object.entries(SUB_RAILS).map(([val, s]) => ({ val, ...s })));
      html += tiles('Plinthe', 'plinth', ui.plinth, Object.entries(PLINTHS).map(([val, s]) => ({ val, ...s })));
      html += tiles('Angle aux extrémités', 'corner', ui.corner, [
        { val: 'elbow', label: 'Coude soudé 90°', small: 'pièce achetée', pic: 'elbow' },
        { val: 'fishmouth', label: 'Gueule de loup', small: 'main courante posée', pic: 'fishmouth' },
        { val: 'x-miter', label: 'Onglet 45°', small: 'plus tard', pic: 'miterCorner', disabled: true },
        { val: 'x-bent', label: 'Tube cintré', small: 'plus tard', pic: 'bent', disabled: true },
      ], { four: true });
      if (ui.corner === 'elbow') {
        html += numberField(ui, 'elbowRadiusMm', "Rayon du coude, à l'axe", err) + '<p class="hint">76 mm : coude 3D courant pour le Ø60,3, à vérifier sur la fiche du fournisseur.</p>';
      }
      html += '<p class="fixed">Poteaux et main courante : tube rond Ø60,3×3. Platines 100×100×8.</p>';
    } else {
      html += '<p class="fixed">Modèle bâtiment : poteaux tube carré 40×40×2, main courante et lisse basse tube 40×20×2 à plat, barreaux carré plein 14, vide maxi 110 mm, lisse basse à 50 mm du sol, platines 100×100×8.</p>';
    }
    return html;
  },
};

// ---------------------------------------------------------------------------
// Portillon

const POSTS = {
  p80: { posts: true, id: 'square_tube_80x80x3', label: 'Poteaux 80×80', small: 'sur platine', pic: 'posts' },
  p60: { posts: true, id: 'square_tube_60x60x3', label: 'Poteaux 60×60', small: 'sur platine', pic: 'posts' },
  none: { posts: false, id: null, label: 'Sans poteaux', small: 'existants', pic: 'noPosts' },
};

const gate = {
  label: 'Portillon',
  pic: 'gate',
  presets: { double: { leaves: 2, heightMm: 1500 } },
  mainField: 'openingMm',
  mainTip: 'Saisis le passage entre poteaux pour lancer le calcul.',
  defaults: () => ({
    openingMm: null, leaves: 1, heightMm: 1200, groundGapMm: 50, hingeGapMm: 15, latchGapMm: 10, centerGapMm: 10,
    frameProfileId: 'precision_square_tube_40x40x2', nRails: 0, infill: 'bars', barProfileId: 'square_bar_14',
    sheetThicknessMm: 2, postsChoice: 'p80', quantity: 1,
  }),
  toParams(ui) {
    const posts = POSTS[ui.postsChoice] ?? POSTS.p80;
    return {
      openingMm: ui.openingMm ?? undefined, leaves: ui.leaves ?? 1, heightMm: ui.heightMm ?? undefined, groundGapMm: ui.groundGapMm ?? undefined,
      hingeGapMm: ui.hingeGapMm ?? undefined, latchGapMm: ui.latchGapMm ?? undefined, centerGapMm: ui.centerGapMm ?? undefined, frameProfileId: ui.frameProfileId,
      nRails: ui.nRails ?? 0, infill: ui.infill, barProfileId: ui.barProfileId, sheetThicknessMm: ui.sheetThicknessMm,
      posts: posts.posts, postProfileId: posts.id ?? undefined, quantity: ui.quantity ?? undefined,
    };
  },
  title: (ui) => `${ui.leaves === 2 ? 'Portail 2 vantaux' : 'Portillon'}${ui.openingMm ? ` passage ${fmtNumber(ui.openingMm)}` : ''}`,
  onSet: fixBarProfile,
  render(ui, err) {
    let html = tiles('Vantaux', 'leaves', ui.leaves ?? 1, [
      { val: 1, label: 'Un vantail', small: 'portillon', pic: 'gate' },
      { val: 2, label: 'Deux vantaux', small: 'portail', pic: 'doubleGate' },
    ]);
    html += section('Cotes', numberField(ui, 'openingMm', 'Passage entre poteaux', err, { placeholder: ui.leaves === 2 ? 'ex. 3000' : 'ex. 1000' })
      + numberField(ui, 'heightMm', 'Hauteur du vantail', err, { step: 50 })
      + numberField(ui, 'groundGapMm', 'Garde au sol', err, { step: 10 })
      + quantity(ui, err));
    html += tiles('Poteaux', 'postsChoice', ui.postsChoice, Object.entries(POSTS).map(([val, s]) => ({ val, ...s })));
    html += tiles('Cadre du vantail', 'frameProfileId', ui.frameProfileId, FRAME_TUBES, { four: true });
    html += tiles('Traverse intermédiaire', 'nRails', ui.nRails, [
      { val: 0, label: 'Aucune', pic: 'rail0' }, { val: 1, label: 'Une, au milieu', pic: 'rail1' },
    ]);
    html += infillBlock(ui);
    html += fine('Jeux de pose', numberField(ui, 'hingeGapMm', 'Jeu côté gonds', err)
      + (ui.leaves === 2 ? numberField(ui, 'centerGapMm', 'Jeu entre vantaux', err) : numberField(ui, 'latchGapMm', 'Jeu côté serrure', err)));
    html += ui.leaves === 2
      ? '<p class="fixed">Vantaux égaux à montants filants. Gonds, serrure, verrou de sol et butée en pièces achetées. Platines 150×150×8.</p>'
      : '<p class="fixed">Vantail à montants filants. Gonds et serrure en pièces achetées. Platines 150×150×8.</p>';
    return html;
  },
};

// ---------------------------------------------------------------------------
// Porte

const door = {
  label: 'Porte',
  pic: 'door',
  mainField: 'bayWidthMm',
  mainTip: 'Saisis la largeur de la baie pour lancer le calcul.',
  defaults: () => ({
    bayWidthMm: null, bayHeightMm: 2100, leavesChoice: 'one', mainLeafMm: null, centerGapMm: 4,
    dormantProfileId: 'angle_40x40x4', leafProfileId: 'precision_square_tube_40x40x2',
    infill: 'sheet', barProfileId: 'square_bar_14', sheetThicknessMm: 2, nRails: 1,
    layingGapMm: 5, leafGapMm: 3, bottomGapMm: 10, quantity: 1,
  }),
  toParams: (ui) => ({
    bayWidthMm: ui.bayWidthMm ?? undefined, bayHeightMm: ui.bayHeightMm ?? undefined, dormantProfileId: ui.dormantProfileId,
    leaves: ui.leavesChoice === 'one' || !ui.leavesChoice ? 1 : 2,
    mainLeafMm: ui.leavesChoice === 'unequal' ? ui.mainLeafMm ?? undefined : undefined,
    centerGapMm: ui.centerGapMm ?? undefined,
    leafProfileId: ui.leafProfileId, infill: ui.infill, barProfileId: ui.barProfileId, sheetThicknessMm: ui.sheetThicknessMm,
    nRails: ui.nRails ?? 1, layingGapMm: ui.layingGapMm ?? undefined, leafGapMm: ui.leafGapMm ?? undefined,
    bottomGapMm: ui.bottomGapMm ?? undefined, quantity: ui.quantity ?? undefined,
  }),
  title: (ui) => `Porte${ui.leavesChoice && ui.leavesChoice !== 'one' ? ' 2 vantaux' : ''}${ui.bayWidthMm ? ` ${fmtNumber(ui.bayWidthMm)} × ${fmtNumber(ui.bayHeightMm ?? 0)}` : ''}`,
  onSet: fixBarProfile,
  fieldOfCode: { main_leaf_too_wide: 'mainLeafMm', invalid_mainLeafMm: 'mainLeafMm' },
  render(ui, err) {
    let html = tiles('Vantaux', 'leavesChoice', ui.leavesChoice ?? 'one', [
      { val: 'one', label: 'Un vantail', pic: 'door' },
      { val: 'two', label: 'Deux égaux', pic: 'doubleDoor' },
      { val: 'unequal', label: 'Inégaux', small: 'principal + semi-fixe', pic: 'unequalDoor' },
    ]);
    html += section('Baie (maçonnerie)', numberField(ui, 'bayWidthMm', 'Largeur de baie', err, { placeholder: ui.leavesChoice && ui.leavesChoice !== 'one' ? 'ex. 1600' : 'ex. 1000' })
      + numberField(ui, 'bayHeightMm', 'Hauteur de baie', err, { step: 50 })
      + (ui.leavesChoice === 'unequal' ? numberField(ui, 'mainLeafMm', "Largeur de l'ouvrant principal", err, { placeholder: 'ex. 900' }) : '')
      + quantity(ui, err));
    html += tiles('Dormant (3 côtés)', 'dormantProfileId', ui.dormantProfileId, [
      { val: 'angle_40x40x4', label: 'Cornière 40', small: '40×40×4', pic: 'angle' },
      { val: 'angle_50x50x5', label: 'Cornière 50', small: '50×50×5', pic: 'angle' },
      { val: 'precision_square_tube_40x40x2', label: 'Tube 40×40', small: 'ép. 2', pic: 'tube' },
    ]);
    html += tiles('Cadre de l\'ouvrant', 'leafProfileId', ui.leafProfileId, FRAME_TUBES, { four: true });
    html += tiles('Traverse intermédiaire', 'nRails', ui.nRails, [
      { val: 0, label: 'Aucune', pic: 'rail0' }, { val: 1, label: 'Une, au milieu', pic: 'rail1' },
    ]);
    html += infillBlock(ui);
    const two = ui.leavesChoice && ui.leavesChoice !== 'one';
    html += fine('Jeux de pose', numberField(ui, 'layingGapMm', 'Jeu dormant / maçonnerie', err)
      + numberField(ui, 'leafGapMm', 'Jeu ouvrant / dormant', err) + numberField(ui, 'bottomGapMm', 'Jeu sous ouvrant', err)
      + (two ? numberField(ui, 'centerGapMm', 'Jeu entre vantaux', err) : ''));
    html += two
      ? '<p class="fixed">Dormant posé en tableau, sans seuil. Battement plat 40×5 sur l\'ouvrant principal, verrous haut et bas sur le semi-fixe. Paumelles, serrure et verrous en pièces achetées.</p>'
      : '<p class="fixed">Un vantail. Dormant posé en tableau, sans seuil. Paumelles et serrure en pièces achetées.</p>';
    return html;
  },
};

// ---------------------------------------------------------------------------
// Cadre

// Profils de cadre, par famille. La famille se choisit d'abord, puis la taille.
const FRAME_SETS = {
  tube: { label: 'Tube', pic: 'tube', options: FRAME_TUBES.concat([
    { val: 'square_tube_60x60x3', label: 'Tube 60×60', small: 'ép. 3', pic: 'tube' },
    { val: 'square_tube_80x80x3', label: 'Tube 80×80', small: 'ép. 3', pic: 'tube' },
    { val: 'rect_tube_80x40x3', label: 'Tube 80×40', small: 'ép. 3', pic: 'tube' },
    { val: 'rect_tube_100x40x3', label: 'Tube 100×40', small: 'ép. 3', pic: 'tube' },
  ]) },
  angle: { label: 'Cornière', pic: 'angle', options: [30, 40, 50, 60, 70, 80].map((a) => {
    const t = { 30: 3, 40: 4, 50: 5, 60: 6, 70: 7, 80: 8 }[a];
    return { val: `angle_${a}x${a}x${t}`, label: `Cornière ${a}`, small: `${a}×${a}×${t}`, pic: 'angle' };
  }) },
  upn: { label: 'UPN', pic: 'upn', options: [50, 65, 80, 100, 120, 140, 160, 200].map((n) => ({ val: `upn_${n}`, label: `UPN ${n}`, pic: 'upn' })) },
  beam: { label: 'IPE, HEA', pic: 'ibeam', options: [
    ...[80, 100, 120, 140, 160, 200].map((n) => ({ val: `ipe_${n}`, label: `IPE ${n}`, pic: 'ibeam' })),
    ...[100, 120, 140, 160].map((n) => ({ val: `hea_${n}`, label: `HEA ${n}`, pic: 'hbeam' })),
  ] },
  flat: { label: 'Plat', pic: 'sheetT', options: [[40, 5], [50, 5], [60, 6], [80, 8], [100, 8]].map(([b, t]) => ({ val: `flat_bar_${b}x${t}`, label: `Plat ${b}×${t}`, pic: 'sheetT' })) },
};
const frameSetOf = (id) => Object.keys(FRAME_SETS).find((k) => FRAME_SETS[k].options.some((o) => o.val === id)) ?? 'tube';

const frame = {
  label: 'Cadre',
  pic: 'frame',
  mainField: 'widthMm',
  mainTip: 'Saisis la largeur et la hauteur du cadre pour lancer le calcul.',
  defaults: () => ({
    widthMm: null, heightMm: null, profileSet: 'tube', profileId: 'precision_square_tube_40x40x2', orientation: 'edge', joint: 'miter', nRails: 0, nStiles: 0,
    infill: 'none', barProfileId: 'square_bar_14', sheetThicknessMm: 2, quantity: 1,
  }),
  onSet(ui, key) {
    fixBarProfile(ui, key);
    // Changer de famille prend une taille courante de cette famille.
    if (key === 'profileSet' && frameSetOf(ui.profileId) !== ui.profileSet) {
      ui.profileId = { tube: 'precision_square_tube_40x40x2', angle: 'angle_50x50x5', upn: 'upn_100', beam: 'ipe_120', flat: 'flat_bar_50x5' }[ui.profileSet];
    }
  },
  toParams: (ui) => ({
    widthMm: ui.widthMm ?? undefined, heightMm: ui.heightMm ?? undefined, profileId: ui.profileId, orientation: ui.orientation ?? 'edge', joint: ui.joint,
    nRails: ui.nRails ?? 0, nStiles: ui.nStiles ?? 0, infill: ui.infill, barProfileId: ui.barProfileId,
    sheetThicknessMm: ui.sheetThicknessMm, quantity: ui.quantity ?? undefined,
  }),
  title: (ui) => {
    const opt = FRAME_SETS[frameSetOf(ui.profileId)].options.find((o) => o.val === ui.profileId);
    const what = opt && frameSetOf(ui.profileId) !== 'tube' ? ` ${opt.label.replace(/^Cornière/, 'cornière').replace(/^Plat/, 'plat')}` : '';
    return `Cadre${what}${ui.widthMm && ui.heightMm ? ` ${fmtNumber(ui.widthMm)} × ${fmtNumber(ui.heightMm)}` : ''}`;
  },
  render(ui, err) {
    let html = section('Cotes extérieures', numberField(ui, 'widthMm', 'Largeur', err, { placeholder: 'ex. 1200' })
      + numberField(ui, 'heightMm', 'Hauteur', err, { placeholder: 'ex. 800' })
      + quantity(ui, err));
    const set = ui.profileSet ?? frameSetOf(ui.profileId);
    html += tiles('Famille de profil', 'profileSet', set, Object.entries(FRAME_SETS).map(([val, f]) => ({ val, label: f.label, pic: f.pic })));
    html += tiles('Profil', 'profileId', ui.profileId, FRAME_SETS[set].options, { four: true });
    if (set === 'upn' || set === 'beam') {
      html += tiles('Sens du profil', 'orientation', ui.orientation ?? 'edge', [
        { val: 'edge', label: 'Âme perpendiculaire', small: 'on voit l\'aile', pic: 'upnEdge' },
        { val: 'flat', label: 'Âme dans le plan', small: 'on voit la hauteur', pic: 'upnFlat' },
      ], { hint: 'Vue de face du cadre (le croquis).' });
    }
    html += tiles('Assemblage', 'joint', ui.joint, [
      { val: 'miter', label: 'Onglets 45°', pic: 'miter' },
      { val: 'stilesThrough', label: 'Montants filants', pic: 'stilesThrough' },
      { val: 'railsThrough', label: 'Traverses filantes', pic: 'railsThrough' },
    ]);
    html += section('Divisions', numberField(ui, 'nRails', 'Traverses intermédiaires', err, { unit: '', step: 1 })
      + numberField(ui, 'nStiles', 'Montants intermédiaires', err, { unit: '', step: 1 }));
    html += infillBlock(ui, { thick: true });
    return html;
  },
};

// ---------------------------------------------------------------------------
// Pièces au détail

const FAMILY_LABEL = {
  flat_bar: 'Plats', square_bar: 'Carrés pleins', round_bar: 'Ronds pleins', round_tube: 'Tubes ronds',
  square_tube: 'Tubes carrés construction', rect_tube: 'Tubes rect construction',
  precision_square_tube: 'Tubes carrés serrurerie', precision_rect_tube: 'Tubes rect serrurerie',
  angle: 'Cornières', upn: 'UPN', ipe: 'IPE', hea: 'HEA',
};

// Liste des profils, rangée par famille (bibliothèque chargée au démarrage).
let profileOptions = '';
export function setLibrary(library) {
  const groups = new Map();
  for (const p of library.profiles) {
    if (!groups.has(p.family)) groups.set(p.family, []);
    groups.get(p.family).push(p);
  }
  profileOptions = [...groups].map(([fam, list]) => `<optgroup label="${FAMILY_LABEL[fam] ?? fam}">${list.map((p) => `<option value="${p.id}">${esc(p.label.fr)}</option>`).join('')}</optgroup>`).join('');
}
const profileSelect = (i, current) => `<select data-row="${i}" data-k="profileId" aria-label="Profil de la pièce ${i + 1}">${profileOptions.replace(`value="${current}"`, `value="${current}" selected`)}</select>`;

// Champ d'une ligne libre avec son libellé fixe au-dessus (l'exemple seul disparaît à la saisie).
const labeled = (title, input) => `<label class="mini"><span>${title}</span>${input}</label>`;
const rowInput = (kind, i, k, v, label, { text = false, width = '' } = {}) => `<input type="${text ? 'text' : 'number'}" ${text ? 'enterkeyhint="next"' : 'inputmode="numeric" min="0" enterkeyhint="next"'} data-${kind}="${i}" data-k="${k}" value="${esc(v ?? '')}" placeholder="${label}" aria-label="${label} ${i + 1}"${width ? ` style="width:${width}"` : ''}>`;

const parts = {
  label: 'Pièces au détail',
  pic: 'pieces',
  mainField: 'rows',
  mainTip: 'Ajoute une pièce : profil, longueur de coupe, nombre.',
  defaults: () => ({ rows: [{ profileId: 'flat_bar_40x5', lengthMm: null, qty: 1, label: '' }], plates: [], quantity: 1 }),
  // Lignes encore vides : ignorées (elles n'invalident pas les autres) ; chaque ligne garde
  // son numéro d'écran (n) pour que les repères R1, R2… ne changent pas.
  toParams: (ui) => ({
    rows: (ui.rows ?? []).map((r, i) => ({ ...r, n: i + 1 })).filter((r) => r.lengthMm != null),
    plates: (ui.plates ?? []).map((t, i) => ({ ...t, n: i + 1 })).filter((t) => t.widthMm != null || t.heightMm != null),
    quantity: ui.quantity ?? undefined,
  }),
  title: (ui) => `Pièces au détail${ui.rows?.length ? ` (${ui.rows.length + (ui.plates?.length ?? 0)})` : ''}`,
  fieldOfCode: { invalid_quantity: 'quantity' },
  missingMain: (ui) => !(ui.rows ?? []).some((r) => r.lengthMm != null) && !(ui.plates ?? []).some((t) => t.widthMm != null),
  render(ui, err) {
    const rows = ui.rows ?? [];
    const plates = ui.plates ?? [];
    let html = `<section><h2>Pièces droites</h2>${rows.map((r, i) => `<div class="card free-row">
        <div class="card-head"><b>R${i + 1}</b><button type="button" class="del" data-act="delrow" data-kind="rows" data-i="${i}" aria-label="Retirer la pièce ${i + 1}">✕</button></div>
        ${profileSelect(i, r.profileId)}
        <div class="free-grid">${labeled('Longueur mm', rowInput('row', i, 'lengthMm', r.lengthMm, 'ex. 850'))}<span>×</span>${labeled('Nombre', rowInput('row', i, 'qty', r.qty, 'nb'))}</div>
        ${rowInput('row', i, 'label', r.label, 'désignation (facultatif)', { text: true })}
      </div>`).join('')}
      <button type="button" class="btn" data-act="addrow" data-kind="rows">+ Ajouter une pièce</button></section>`;
    html += `<section><h2>Tôles</h2>${plates.map((t, i) => `<div class="card free-row">
        <div class="card-head"><b>TL${i + 1}</b><button type="button" class="del" data-act="delrow" data-kind="plates" data-i="${i}" aria-label="Retirer la tôle ${i + 1}">✕</button></div>
        <div class="free-grid">${labeled('Largeur mm', rowInput('plate', i, 'widthMm', t.widthMm, 'ex. 200'))}<span>×</span>${labeled('Hauteur mm', rowInput('plate', i, 'heightMm', t.heightMm, 'ex. 200'))}</div>
        <div class="free-grid">${labeled('Épaisseur mm', rowInput('plate', i, 'thicknessMm', t.thicknessMm, 'ex. 8'))}<span>×</span>${labeled('Nombre', rowInput('plate', i, 'qty', t.qty, 'nb'))}</div>
        ${rowInput('plate', i, 'label', t.label, 'désignation (facultatif)', { text: true })}
      </div>`).join('')}
      <button type="button" class="btn" data-act="addrow" data-kind="plates">+ Ajouter une tôle</button>
      <p class="hint">Platines, goussets, tôles de fond : poids compté, débit dans la feuille plus tard.</p></section>`;
    html += section('Nombre', quantity(ui, err));
    html += `<p class="miss" role="alert" id="e-free">${err && !err.soft ? esc(err.message) : ''}</p>`;
    return html;
  },
};

export const FORMS = { guardrail, gate, door, frame, parts };
