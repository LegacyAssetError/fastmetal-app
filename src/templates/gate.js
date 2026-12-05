// Gabarit « portillon » : un vantail battant entre deux poteaux sur platines.
//
// Code pur. Règles provisoires choisies par Claude le 05/12/2026, à corriger en
// atelier (docs/GABARITS_MENUISERIE.md) :
//   - le passage est la cote entre les faces intérieures des poteaux ;
//   - vantail : largeur = passage − jeu côté gonds − jeu côté serrure,
//     hauteur saisie, posé à la garde au sol ;
//   - poteaux : hauteur = garde au sol + hauteur du vantail − épaisseur de platine
//     (le dessus des poteaux arrive au dessus du vantail), soudés sur platine ;
//   - quincaillerie (gonds, serrure) en pièces achetées, sans prix.

import { TemplateError, check, requirePositive, profile, faceWidth, fmt, piece, checkPieceLengths } from './common.js';
import { filledFrame, finish, stripUndefined } from './frame.js';

const TUBES = ['square_tube', 'rect_tube', 'precision_square_tube', 'precision_rect_tube'];

export const GATE_DEFAULTS = Object.freeze({
  openingMm: null,          // passage entre poteaux
  heightMm: 1200,           // hauteur du vantail
  groundGapMm: 50,          // garde au sol
  hingeGapMm: 15,           // jeu côté gonds
  latchGapMm: 10,           // jeu côté serrure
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
  for (const [k, label] of [['groundGapMm', 'Garde au sol'], ['hingeGapMm', 'Jeu côté gonds'], ['latchGapMm', 'Jeu côté serrure']]) {
    if (!(typeof p[k] === 'number' && p[k] >= 0)) throw new TemplateError(`invalid_${k}`, `${label} invalide : « ${p[k] ?? ''} ».`, k);
  }
  if (!(Number.isInteger(p.quantity) && p.quantity > 0)) throw new TemplateError('invalid_quantity', `Nombre invalide : « ${p.quantity} ».`, 'quantity');
  const leafW = p.openingMm - p.hingeGapMm - p.latchGapMm;
  if (leafW < 200) throw new TemplateError('opening_too_small', `Passage de ${fmt(p.openingMm)} mm : vantail de moins de 200 mm.`, 'openingMm');
  if (p.openingMm > 2500) throw new TemplateError('opening_too_large', `Passage de ${fmt(p.openingMm)} mm : au-delà de 2,5 m, prévoir un portail à deux vantaux (plus tard).`, 'openingMm');

  const frameProf = profile(library, p.frameProfileId, TUBES, 'Cadre du vantail', 'frameProfileId');
  const barProf = p.infill === 'bars' ? profile(library, p.barProfileId, ['square_bar', 'round_bar'], 'Barreau', 'barProfileId') : null;
  const leaf = filledFrame({
    W: leafW, H: p.heightMm, frameProf, joint: p.joint, nRails: p.nRails, nStiles: 0,
    infill: p.infill, barProf, maxGapMm: p.maxGapMm, sheetThicknessMm: p.sheetThicknessMm, what: 'Vantail',
  });
  const parts = [...leaf.parts];
  const sheets = [...leaf.sheets];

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

  const bought = [
    { mark: 'GO1', label: 'Gond à souder (ou paumelle)', qty: 2 },
    { mark: 'SE1', label: 'Serrure de portillon avec gâche', qty: 1 },
  ];

  // Poids approximatif du vantail, pour choisir les gonds.
  const kgPerM = (id) => library.profiles.find((x) => x.id === id)?.kgPerM ?? 0;
  const leafKg = leaf.parts.reduce((s, x) => s + (x.lengthMm / 1000) * x.qty * kgPerM(x.profileId), 0) + leaf.sheets.reduce((s, x) => s + x.kg, 0);

  const checks = [];
  if (p.openingMm < 900) {
    checks.push(check('passage_narrow', null, `Passage de ${fmt(p.openingMm)} mm, sous 900 mm : à vérifier si l'accès doit être praticable en fauteuil`, 'alert'));
  }
  if (leaf.bars && leaf.bars.gapMm > 110 + 1e-6) {
    checks.push(check('gap_too_wide', null, `Vide entre barreaux de ${fmt(leaf.bars.gapMm)} mm, au-dessus de 110 mm : à vérifier`, 'alert'));
  }
  checks.push(check('leaf_weight', null, `Vantail d'environ ${fmt(leafKg)} kg : gonds et serrure à choisir en conséquence`, 'note'));
  if (p.joint === 'miter') checks.push(check('miter_as_straight', null, 'Onglets cotés à la pointe : le débit les compte comme des coupes droites', 'note'));

  return finish({
    type: 'gate', params: p, parts, bought, sheets, checks,
    geometry: {
      kind: 'gate', openingMm: p.openingMm, heightMm: p.heightMm, groundGapMm: p.groundGapMm,
      hingeGapMm: p.hingeGapMm, latchGapMm: p.latchGapMm, leafWidthMm: leafW, leafKg,
      faceMm: leaf.faceMm, joint: p.joint, frame: leaf.frame, bars: leaf.bars, sheet: p.infill === 'sheet', posts,
    },
  });
}
