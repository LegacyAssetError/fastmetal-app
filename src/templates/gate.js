// Gabarit « portillon / portail » : un ou deux vantaux battants entre deux
// poteaux sur platines.
//
// Code pur. Règles provisoires choisies par Claude le 05/12/2026, à corriger en
// atelier (docs/GABARITS_MENUISERIE.md) :
//   - le passage est la cote entre les faces intérieures des poteaux ;
//   - un vantail : largeur = passage − jeu côté gonds − jeu côté serrure ;
//   - deux vantaux égaux : largeur = (passage − 2 × jeu côté gonds − jeu central) ÷ 2 ;
//   - hauteur saisie, vantaux posés à la garde au sol ;
//   - poteaux : hauteur = garde au sol + hauteur du vantail − épaisseur de platine
//     (le dessus des poteaux arrive au dessus du vantail), soudés sur platine ;
//   - quincaillerie (gonds, serrure, verrou, butée) en pièces achetées.

import { TemplateError, check, requirePositive, profile, faceWidth, fmt, piece, checkPieceLengths } from './common.js';
import { filledFrame, finish, stripUndefined, timesLeaves, BAR_FAMILIES } from './frame.js';

const TUBES = ['square_tube', 'rect_tube', 'precision_square_tube', 'precision_rect_tube'];
export const MAX_LEAF_MM = 2500;

export const GATE_DEFAULTS = Object.freeze({
  openingMm: null,          // passage entre poteaux
  leaves: 1,                // 1 vantail (portillon) ou 2 vantaux (portail)
  heightMm: 1200,           // hauteur du vantail
  groundGapMm: 50,          // garde au sol
  hingeGapMm: 15,           // jeu côté gonds
  latchGapMm: 10,           // jeu côté serrure (un vantail)
  centerGapMm: 10,          // jeu entre les deux vantaux
  frameProfileId: 'precision_square_tube_40x40x2',
  joint: 'stilesThrough',
  nRails: 0,
  infill: 'bars',
  barProfileId: 'square_bar_14',
  maxGapMm: 110,
  sheetThicknessMm: 2,
  posts: true,
  postProfileId: 'square_tube_80x80x3',
  plateProfileId: 'flat_bar_150x8',
  plateLengthMm: 150,
  quantity: 1,
});

export function computeGate(params, library) {
  const p = { ...GATE_DEFAULTS, ...stripUndefined(params) };
  requirePositive(p.openingMm, 'openingMm', 'Passage');
  requirePositive(p.heightMm, 'heightMm', 'Hauteur');
  if (![1, 2].includes(p.leaves)) throw new TemplateError('invalid_leaves', `Nombre de vantaux invalide : « ${p.leaves} ».`, 'leaves');
  for (const [k, label] of [['groundGapMm', 'Garde au sol'], ['hingeGapMm', 'Jeu côté gonds'], ['latchGapMm', 'Jeu côté serrure'], ['centerGapMm', 'Jeu central']]) {
    if (!(typeof p[k] === 'number' && p[k] >= 0)) throw new TemplateError(`invalid_${k}`, `${label} invalide : « ${p[k] ?? ''} ».`, k);
  }
  if (!(Number.isInteger(p.quantity) && p.quantity > 0)) throw new TemplateError('invalid_quantity', `Nombre invalide : « ${p.quantity} ».`, 'quantity');
  const double = p.leaves === 2;
  const leafW = double ? (p.openingMm - 2 * p.hingeGapMm - p.centerGapMm) / 2 : p.openingMm - p.hingeGapMm - p.latchGapMm;
  if (leafW < 200) throw new TemplateError('opening_too_small', `Passage de ${fmt(p.openingMm)} mm : vantail de moins de 200 mm.`, 'openingMm');
  if (leafW > MAX_LEAF_MM) {
    throw new TemplateError('opening_too_large', double
      ? `Passage de ${fmt(p.openingMm)} mm : vantaux de plus de 2,5 m, hors gabarit (portail coulissant, plus tard).`
      : `Passage de ${fmt(p.openingMm)} mm : au-delà de 2,5 m, choisis deux vantaux.`, 'openingMm');
  }

  const frameProf = profile(library, p.frameProfileId, TUBES, 'Cadre du vantail', 'frameProfileId');
  const barProf = ['bars', 'rails'].includes(p.infill) ? profile(library, p.barProfileId, BAR_FAMILIES, p.infill === 'bars' ? 'Barreau' : 'Lisse', 'barProfileId') : null;
  const leaf = filledFrame({
    W: leafW, H: p.heightMm, frameProf, joint: p.joint, nRails: p.nRails, nStiles: 0,
    infill: p.infill, barProf, maxGapMm: p.maxGapMm, sheetThicknessMm: p.sheetThicknessMm, what: double ? 'Vantaux' : 'Vantail',
  });
  const leaves = timesLeaves(leaf, p.leaves);
  const parts = [...leaves.parts];
  const sheets = [...leaves.sheets];

  let posts = null;
  if (p.posts) {
    const postProf = profile(library, p.postProfileId, TUBES, 'Poteau', 'postProfileId');
    const plateProf = profile(library, p.plateProfileId, ['flat_bar'], 'Platine', 'plateProfileId');
    const pw = faceWidth(postProf);
    const tpl = plateProf.dims.t;
    const postLen = Math.round(p.groundGapMm + p.heightMm - tpl);
    parts.push(piece('P1', 'Poteau, soudé sur platine', postProf.id, postLen, 2));
    parts.push(piece('PL1', `Platine ${fmt(p.plateLengthMm)}×${plateProf.dims.b}×${tpl}`, plateProf.id, p.plateLengthMm, 2));
    posts = { widthMm: pw, lengthMm: postLen, plate: { lengthMm: p.plateLengthMm, thicknessMm: tpl } };
  }
  checkPieceLengths(parts);

  const bought = double
    ? [
      { mark: 'GO1', key: 'gate_hinge', label: 'Gond à souder (ou paumelle)', qty: 4 },
      { mark: 'SE1', key: 'gate_lock', label: 'Serrure de portail avec gâche', qty: 1 },
      { mark: 'VE1', key: 'drop_bolt', label: 'Verrou de sol (baïonnette) avec gâche au sol', qty: 1 },
      { mark: 'BU1', key: 'center_stop', label: 'Butée centrale à sceller', qty: 1 },
    ]
    : [
      { mark: 'GO1', key: 'gate_hinge', label: 'Gond à souder (ou paumelle)', qty: 2 },
      { mark: 'SE1', key: 'gate_lock', label: 'Serrure de portillon avec gâche', qty: 1 },
    ];

  // Poids approximatif d'un vantail, pour choisir les gonds.
  const kgPerM = (id) => library.profiles.find((x) => x.id === id)?.kgPerM ?? 0;
  const leafKg = leaf.parts.reduce((s, x) => s + (x.lengthMm / 1000) * x.qty * kgPerM(x.profileId), 0) + leaf.sheets.reduce((s, x) => s + x.kg, 0);

  const checks = [];
  if (p.openingMm < 900) {
    checks.push(check('passage_narrow', null, `Passage de ${fmt(p.openingMm)} mm, sous 900 mm : à vérifier si l'accès doit être praticable en fauteuil`, 'alert'));
  }
  if (leaf.bars && leaf.bars.gapMm > 110 + 1e-6) {
    checks.push(check('gap_too_wide', null, `Vide entre ${leaf.bars.orientation === 'h' ? 'lisses' : 'barreaux'} de ${fmt(leaf.bars.gapMm)} mm, au-dessus de 110 mm : à vérifier`, 'alert'));
  }
  checks.push(check('leaf_weight', null, `Vantail d'environ ${fmt(leafKg)} kg : gonds et serrure à choisir en conséquence`, 'note'));
  if (double && leafW > 1500) {
    checks.push(check('leaf_sag', null, `Vantaux de ${fmt(leafW)} mm : prévoir une écharpe ou une traverse intermédiaire contre l'affaissement`, 'note'));
  }
  if (p.joint === 'miter') checks.push(check('miter_as_straight', null, 'Onglets cotés à la pointe : le débit les compte comme des coupes droites', 'note'));

  const leafXs = double ? [p.hingeGapMm, p.hingeGapMm + leafW + p.centerGapMm] : [p.hingeGapMm];
  return finish({
    type: 'gate', params: p, parts, bought, sheets, checks,
    geometry: {
      kind: 'gate', openingMm: p.openingMm, heightMm: p.heightMm, groundGapMm: p.groundGapMm,
      hingeGapMm: p.hingeGapMm, latchGapMm: p.latchGapMm, centerGapMm: p.centerGapMm, leaves: p.leaves, leafXsMm: leafXs,
      leafWidthMm: leafW, leafKg, faceMm: leaf.faceMm, joint: p.joint, frame: leaf.frame, bars: leaf.bars,
      sheet: p.infill === 'sheet', posts,
    },
  });
}
