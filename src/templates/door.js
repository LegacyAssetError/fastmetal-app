// Gabarit « porte » : porte métallique à un ou deux vantaux, dormant 3 côtés
// en cornière, ouvrants en tube avec tôle (ou barreaux).
//
// Code pur. Règles provisoires choisies par Claude le 05/12/2026, à corriger en
// atelier (docs/GABARITS_MENUISERIE.md) :
//   - dormant posé en tableau, jeu de pose j sur les côtés et en haut, pas de seuil :
//     largeur = baie − 2j, hauteur = baie − j ; montants et traverse en cornière,
//     coupés d'onglet en tête (cote à la pointe) ;
//   - ouvrants dans la feuillure du dormant :
//       largeur utile = dormant − 2a − 2 jeux (− jeu central à deux vantaux),
//       hauteur = dormant − a − jeu haut − jeu bas (a : aile de la cornière) ;
//   - deux vantaux : égaux, ou ouvrant principal de largeur saisie et semi-fixe
//     pour le reste ; battement en plat sur l'ouvrant principal, verrous haut et
//     bas sur le semi-fixe ;
//   - ouvrant : cadre à montants filants, une traverse intermédiaire, tôle une face ;
//   - paumelles (2 par vantail, 3 au-delà de 1,5 m de haut), serrure et béquille achetées.

import { TemplateError, check, requirePositive, profile, faceWidth, fmt, piece, checkPieceLengths } from './common.js';
import { filledFrame, finish, stripUndefined, timesLeaves, BAR_FAMILIES } from './frame.js';

const TUBES = ['square_tube', 'rect_tube', 'precision_square_tube', 'precision_rect_tube'];

export const DOOR_DEFAULTS = Object.freeze({
  bayWidthMm: null,         // largeur de la baie (tableau)
  bayHeightMm: 2100,        // hauteur de la baie, depuis le sol fini
  leaves: 1,                // 1 ou 2 vantaux
  mainLeafMm: null,         // deux vantaux : largeur de l'ouvrant principal (vide = égaux)
  layingGapMm: 5,           // jeu de pose du dormant dans la baie
  dormantProfileId: 'angle_40x40x4',
  leafProfileId: 'precision_square_tube_40x40x2',
  leafGapMm: 3,             // jeu entre ouvrant et dormant, côtés et haut
  centerGapMm: 4,           // jeu entre les deux vantaux
  bottomGapMm: 10,          // jeu sous l'ouvrant
  astragalProfileId: 'flat_bar_40x5', // battement, deux vantaux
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
  if (![1, 2].includes(p.leaves)) throw new TemplateError('invalid_leaves', `Nombre de vantaux invalide : « ${p.leaves} ».`, 'leaves');
  for (const [k, label] of [['layingGapMm', 'Jeu de pose'], ['leafGapMm', 'Jeu ouvrant'], ['bottomGapMm', 'Jeu sous ouvrant'], ['centerGapMm', 'Jeu central']]) {
    if (!(typeof p[k] === 'number' && p[k] >= 0)) throw new TemplateError(`invalid_${k}`, `${label} invalide : « ${p[k] ?? ''} ».`, k);
  }
  if (!(Number.isInteger(p.quantity) && p.quantity > 0)) throw new TemplateError('invalid_quantity', `Nombre invalide : « ${p.quantity} ».`, 'quantity');
  const double = p.leaves === 2;
  if (!double && p.bayWidthMm > 1400) throw new TemplateError('bay_too_wide', `Baie de ${fmt(p.bayWidthMm)} mm : au-delà de 1,4 m, choisis deux vantaux.`, 'bayWidthMm');
  if (double && p.bayWidthMm > 3000) throw new TemplateError('bay_too_wide', `Baie de ${fmt(p.bayWidthMm)} mm : au-delà de 3 m, hors gabarit.`, 'bayWidthMm');

  const dorm = profile(library, p.dormantProfileId, ['angle', ...TUBES], 'Dormant', 'dormantProfileId');
  const a = faceWidth(dorm);
  const dW = p.bayWidthMm - 2 * p.layingGapMm;
  const dH = p.bayHeightMm - p.layingGapMm;
  const useful = dW - 2 * a - 2 * p.leafGapMm - (double ? p.centerGapMm : 0);
  const leafH = dH - a - p.leafGapMm - p.bottomGapMm;
  let mainW = useful;
  let secondW = 0;
  if (double) {
    if (p.mainLeafMm == null) {
      mainW = useful / 2;
      secondW = useful / 2;
    } else {
      requirePositive(p.mainLeafMm, 'mainLeafMm', "Largeur de l'ouvrant principal");
      mainW = p.mainLeafMm;
      secondW = useful - mainW;
      if (secondW < 250) throw new TemplateError('main_leaf_too_wide', `Ouvrant principal de ${fmt(mainW)} mm : il reste ${fmt(secondW)} mm pour le semi-fixe, moins de 250 mm.`, 'mainLeafMm');
    }
  }
  if (mainW < 300 || leafH < 500) throw new TemplateError('bay_too_small', `Baie de ${fmt(p.bayWidthMm)} × ${fmt(p.bayHeightMm)} mm : trop petite pour une porte.`, 'bayWidthMm');

  const leafProf = profile(library, p.leafProfileId, TUBES, 'Ouvrant', 'leafProfileId');
  const barProf = ['bars', 'rails'].includes(p.infill) ? profile(library, p.barProfileId, BAR_FAMILIES, p.infill === 'bars' ? 'Barreau' : 'Lisse', 'barProfileId') : null;
  const opts = { H: leafH, frameProf: leafProf, joint: 'stilesThrough', nRails: p.nRails, nStiles: 0, infill: p.infill, barProf, maxGapMm: p.maxGapMm, sheetThicknessMm: p.sheetThicknessMm };
  const equal = double && Math.abs(mainW - secondW) < 0.5;
  const main = filledFrame({ ...opts, W: mainW, what: equal ? 'Ouvrants (2 vantaux)' : 'Ouvrant' });
  const second = double && !equal ? filledFrame({ ...opts, W: secondW, what: 'Semi-fixe', prefix: 'S' }) : null;
  const mainParts = timesLeaves(main, equal ? 2 : 1);

  const parts = [
    piece('D1', 'Dormant : montant, onglet 45° en tête', dorm.id, Math.round(dH), 2),
    piece('D2', 'Dormant : traverse haute, onglets 45°', dorm.id, Math.round(dW), 1),
    ...mainParts.parts,
    ...(second ? second.parts : []),
  ];
  const sheets = [...mainParts.sheets, ...(second ? second.sheets : [])];
  if (double) {
    const ast = profile(library, p.astragalProfileId, ['flat_bar'], 'Battement', 'astragalProfileId');
    parts.push(piece('BT1', "Battement sur l'ouvrant principal", ast.id, Math.round(leafH), 1));
  }
  checkPieceLengths(parts);

  const hingesPerLeaf = leafH > 1500 ? 3 : 2;
  const bought = [
    { mark: 'PA1', key: 'door_hinge', label: 'Paumelle à souder', qty: hingesPerLeaf * p.leaves },
    { mark: 'SE1', key: 'door_lock', label: 'Serrure à larder avec béquille et gâche', qty: 1 },
  ];
  if (double) bought.push({ mark: 'VE1', key: 'flush_bolt', label: 'Verrou à larder (haut et bas du semi-fixe)', qty: 2 });

  const checks = [];
  if (mainW < 900) checks.push(check('passage_narrow', null, `Ouvrant${double ? ' principal' : ''} de ${fmt(mainW)} mm de large, sous 900 mm : à vérifier si l'accès doit être praticable en fauteuil`, 'alert'));
  if (leafH < 2000) checks.push(check('passage_low', null, `Hauteur d'ouvrant de ${fmt(leafH)} mm, sous 2000 mm : à vérifier`, 'alert'));
  checks.push(check('miter_as_straight', null, 'Onglets du dormant cotés à la pointe : le débit les compte comme des coupes droites', 'note'));
  checks.push(check('provisional_rules', null, "Jeux et feuillure : règles provisoires, à confirmer avec la façon de faire de l'atelier", 'note'));

  const x0 = p.layingGapMm + a + p.leafGapMm;
  const leafGeo = (fr, x) => ({ x, widthMm: fr.widthMm, frame: fr.frame, bars: fr.bars, sheet: fr.sheet, faceMm: fr.faceMm });
  const leavesGeo = [leafGeo(main, x0)];
  if (double) leavesGeo.push(leafGeo(second ?? main, x0 + mainW + p.centerGapMm));

  return finish({
    type: 'door', params: p, parts, bought, sheets, checks,
    geometry: {
      kind: 'door', bayWidthMm: p.bayWidthMm, bayHeightMm: p.bayHeightMm, layingGapMm: p.layingGapMm,
      dormant: { widthMm: dW, heightMm: dH, faceMm: a }, leafGapMm: p.leafGapMm, bottomGapMm: p.bottomGapMm,
      centerGapMm: p.centerGapMm, leaves: p.leaves, equalLeaves: !second,
      leafWidthMm: mainW, secondLeafWidthMm: secondW, leafHeightMm: leafH, faceMm: main.faceMm,
      frame: main.frame, bars: main.bars, sheet: p.infill === 'sheet', hinges: hingesPerLeaf, leavesGeo,
    },
  });
}
