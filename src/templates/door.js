// Gabarit « porte » : porte métallique à un vantail, dormant 3 côtés en cornière,
// ouvrant en tube avec tôle (ou barreaux).
//
// Code pur. Règles provisoires choisies par Claude le 05/12/2026, à corriger en
// atelier (docs/GABARITS_MENUISERIE.md) :
//   - dormant posé en tableau, jeu de pose j sur les côtés et en haut, pas de seuil :
//     largeur = baie − 2j, hauteur = baie − j ; montants et traverse en cornière,
//     coupés d'onglet en tête (cote à la pointe) ;
//   - ouvrant dans la feuillure du dormant : largeur = dormant − 2a − 2 jeux,
//     hauteur = dormant − a − jeu haut − jeu bas (a : aile de la cornière) ;
//   - ouvrant : cadre à montants filants, une traverse intermédiaire (hauteur de
//     serrure), tôle une face ;
//   - paumelles (2, ou 3 au-delà de 1,5 m de haut), serrure et béquille achetées.

import { TemplateError, check, requirePositive, profile, faceWidth, fmt, piece, checkPieceLengths } from './common.js';
import { filledFrame, finish, stripUndefined } from './frame.js';

const TUBES = ['square_tube', 'rect_tube', 'precision_square_tube', 'precision_rect_tube'];

export const DOOR_DEFAULTS = Object.freeze({
  bayWidthMm: null,         // largeur de la baie (tableau)
  bayHeightMm: 2100,        // hauteur de la baie, depuis le sol fini
  layingGapMm: 5,           // jeu de pose du dormant dans la baie
  dormantProfileId: 'angle_40x40x4',
  leafProfileId: 'precision_square_tube_40x40x2',
  leafGapMm: 3,             // jeu entre ouvrant et dormant, côtés et haut
  bottomGapMm: 10,          // jeu sous l'ouvrant
  nRails: 1,
  infill: 'sheet',
  barProfileId: 'square_bar_14',
  maxGapMm: 110,
  sheetThicknessMm: 2,
  quantity: 1,
});

export function computeDoor(params, library) {
  const p = { ...DOOR_DEFAULTS, ...stripUndefined(params) };
  requirePositive(p.bayWidthMm, 'bayWidthMm', 'Largeur de baie');
  requirePositive(p.bayHeightMm, 'bayHeightMm', 'Hauteur de baie');
  for (const [k, label] of [['layingGapMm', 'Jeu de pose'], ['leafGapMm', 'Jeu ouvrant'], ['bottomGapMm', 'Jeu sous ouvrant']]) {
    if (!(typeof p[k] === 'number' && p[k] >= 0)) throw new TemplateError(`invalid_${k}`, `${label} invalide : « ${p[k] ?? ''} ».`, k);
  }
  if (!(Number.isInteger(p.quantity) && p.quantity > 0)) throw new TemplateError('invalid_quantity', `Nombre invalide : « ${p.quantity} ».`, 'quantity');
  if (p.bayWidthMm > 1400) throw new TemplateError('bay_too_wide', `Baie de ${fmt(p.bayWidthMm)} mm : au-delà de 1,4 m, prévoir deux vantaux (plus tard).`, 'bayWidthMm');

  const dorm = profile(library, p.dormantProfileId, ['angle', ...TUBES], 'Dormant', 'dormantProfileId');
  const a = faceWidth(dorm);
  const dW = p.bayWidthMm - 2 * p.layingGapMm;
  const dH = p.bayHeightMm - p.layingGapMm;
  const leafW = dW - 2 * a - 2 * p.leafGapMm;
  const leafH = dH - a - p.leafGapMm - p.bottomGapMm;
  if (leafW < 300 || leafH < 500) throw new TemplateError('bay_too_small', `Baie de ${fmt(p.bayWidthMm)} × ${fmt(p.bayHeightMm)} mm : trop petite pour une porte.`, 'bayWidthMm');

  const leafProf = profile(library, p.leafProfileId, TUBES, 'Ouvrant', 'leafProfileId');
  const barProf = p.infill === 'bars' ? profile(library, p.barProfileId, ['square_bar', 'round_bar'], 'Barreau', 'barProfileId') : null;
  const leaf = filledFrame({
    W: leafW, H: leafH, frameProf: leafProf, joint: 'stilesThrough', nRails: p.nRails, nStiles: 0,
    infill: p.infill, barProf, maxGapMm: p.maxGapMm, sheetThicknessMm: p.sheetThicknessMm, what: 'Ouvrant',
  });
  const parts = [
    piece('D1', 'Dormant : montant, onglet 45° en tête', dorm.id, Math.round(dH), 2),
    piece('D2', 'Dormant : traverse haute, onglets 45°', dorm.id, Math.round(dW), 1),
    ...leaf.parts,
  ];
  checkPieceLengths(parts);

  const hinges = leafH > 1500 ? 3 : 2;
  const bought = [
    { mark: 'PA1', label: 'Paumelle à souder', qty: hinges },
    { mark: 'SE1', label: 'Serrure à larder avec béquille et gâche', qty: 1 },
  ];

  const checks = [];
  if (leafW < 900) checks.push(check('passage_narrow', null, `Ouvrant de ${fmt(leafW)} mm de large, sous 900 mm : à vérifier si l'accès doit être praticable en fauteuil`, 'alert'));
  if (leafH < 2000) checks.push(check('passage_low', null, `Hauteur d'ouvrant de ${fmt(leafH)} mm, sous 2000 mm : à vérifier`, 'alert'));
  checks.push(check('miter_as_straight', null, 'Onglets du dormant cotés à la pointe : le débit les compte comme des coupes droites', 'note'));
  checks.push(check('provisional_rules', null, "Jeux et feuillure : règles provisoires, à confirmer avec la façon de faire de l'atelier", 'note'));

  return finish({
    type: 'door', params: p, parts, bought, sheets: leaf.sheets, checks,
    geometry: {
      kind: 'door', bayWidthMm: p.bayWidthMm, bayHeightMm: p.bayHeightMm, layingGapMm: p.layingGapMm,
      dormant: { widthMm: dW, heightMm: dH, faceMm: a }, leafGapMm: p.leafGapMm, bottomGapMm: p.bottomGapMm,
      leafWidthMm: leafW, leafHeightMm: leafH, faceMm: leaf.faceMm, frame: leaf.frame, bars: leaf.bars,
      sheet: p.infill === 'sheet', hinges,
    },
  });
}
