// Gabarit « cadre » : cadre soudé rectangulaire, avec ou sans divisions et
// remplissage (barreaux ou tôle). Sert aussi de vantail au portillon et à la porte.
//
// Code pur. Règles provisoires : docs/GABARITS_MENUISERIE.md (05/12/2026).

import {
  TemplateError, check, requirePositive, profile, faceWidth, sheet, fmt,
  weldedFrame, balusterLayout, groupByLength, checkPieceLengths, piece, JOINT_LABEL,
} from './common.js';

const TUBES = ['square_tube', 'rect_tube', 'precision_square_tube', 'precision_rect_tube'];
export const INFILLS = Object.freeze(['none', 'bars', 'sheet']);

export const FRAME_DEFAULTS = Object.freeze({
  widthMm: null,
  heightMm: null,
  profileId: 'precision_square_tube_40x40x2',
  joint: 'miter',
  nRails: 0,
  nStiles: 0,
  infill: 'none',
  barProfileId: 'square_bar_14',
  maxGapMm: 110,
  sheetThicknessMm: 2,
  quantity: 1,
});

/**
 * Vantail ou cadre rempli : cadre soudé + barreaux ou tôle.
 * Repères : M montants, T traverses, MI montants intermédiaires, TI traverses
 * intermédiaires, B barreaux, TO tôle.
 *   barreaux : verticaux, coupés entre traverses, même vide dans chaque ouverture ;
 *   tôle : une face, posée en applique sur le cadre, aux cotes extérieures W × H.
 */
export function filledFrame({ W, H, frameProf, joint, nRails, nStiles, infill, barProf, maxGapMm, sheetThicknessMm, what = 'Cadre' }) {
  if (!INFILLS.includes(infill)) throw new TemplateError('invalid_infill', `Remplissage inconnu : « ${infill} ».`);
  const w = faceWidth(frameProf);
  const frame = weldedFrame({ W, H, w, joint, nRails, nStiles });
  const miter = joint === 'miter';
  const parts = [
    piece('M1', `${what} : montant${miter ? ', onglets 45°' : ''}`, frameProf.id, frame.cuts.stile.lengthMm, 2),
    piece('T1', `${what} : traverse${miter ? ', onglets 45°' : ''}`, frameProf.id, frame.cuts.rail.lengthMm, 2),
  ];
  if (frame.cuts.midStile) parts.push(piece('MI1', `${what} : montant intermédiaire`, frameProf.id, frame.cuts.midStile.lengthMm, frame.cuts.midStile.qty));
  if (frame.cuts.midRail) parts.push(piece('TI1', `${what} : traverse intermédiaire`, frameProf.id, frame.cuts.midRail.lengthMm, frame.cuts.midRail.qty));

  const sheets = [];
  let bars = null;
  if (infill === 'bars') {
    requirePositive(maxGapMm, 'maxGapMm', 'Vide maxi entre barreaux');
    const b = faceWidth(barProf);
    const layout = balusterLayout(frame.columnWidthMm, b, maxGapMm);
    const perOpening = layout.count;
    bars = { ...layout, widthMm: b, lengthMm: frame.rowHeightMm, profileId: barProf.id };
    if (perOpening > 0) {
      parts.push(...groupByLength('B', `${what} : barreau`, barProf.id, [{ lengthMm: Math.round(frame.rowHeightMm), qty: perOpening * frame.openings.length }]));
    }
  } else if (infill === 'sheet') {
    requirePositive(sheetThicknessMm, 'sheetThicknessMm', 'Épaisseur de tôle');
    sheets.push(sheet('TO1', `${what} : tôle ${fmt(sheetThicknessMm)} mm, une face, en applique`, W, H, sheetThicknessMm, 1));
  }
  // Les cotes intermédiaires peuvent tomber au dixième : on coupe au mm le plus proche.
  for (const p of parts) p.lengthMm = Math.round(p.lengthMm);
  return { frame, parts, sheets, bars, faceMm: w, joint };
}

/**
 * Cadre seul.
 * @param {object} params voir FRAME_DEFAULTS
 * @param {object} library bibliothèque de profils
 */
export function computeFrame(params, library) {
  const p = { ...FRAME_DEFAULTS, ...stripUndefined(params) };
  requirePositive(p.widthMm, 'widthMm', 'Largeur');
  requirePositive(p.heightMm, 'heightMm', 'Hauteur');
  if (!(Number.isInteger(p.quantity) && p.quantity > 0)) throw new TemplateError('invalid_quantity', `Nombre invalide : « ${p.quantity} ».`, 'quantity');
  const frameProf = profile(library, p.profileId, TUBES, 'Cadre', 'profileId');
  const barProf = p.infill === 'bars' ? profile(library, p.barProfileId, ['square_bar', 'round_bar'], 'Barreau', 'barProfileId') : null;
  const r = filledFrame({
    W: p.widthMm, H: p.heightMm, frameProf, joint: p.joint, nRails: p.nRails, nStiles: p.nStiles,
    infill: p.infill, barProf, maxGapMm: p.maxGapMm, sheetThicknessMm: p.sheetThicknessMm,
  });
  checkPieceLengths(r.parts);

  const checks = [];
  if (p.joint === 'miter') {
    checks.push(check('miter_as_straight', null, 'Onglets cotés à la pointe : le débit les compte comme des coupes droites, au plus prudent', 'note'));
  }
  if (r.bars && r.bars.gapMm > 110 + 1e-6) {
    checks.push(check('gap_too_wide', 'NF P01-012', `Vide entre barreaux de ${fmt(r.bars.gapMm)} mm : au-dessus de 110 mm, à vérifier si le cadre protège d'une chute`, 'note'));
  }
  return finish({
    type: 'frame', params: p, parts: r.parts, bought: [], sheets: r.sheets, checks,
    geometry: {
      kind: 'frame', widthMm: p.widthMm, heightMm: p.heightMm, faceMm: r.faceMm, joint: p.joint,
      jointLabel: JOINT_LABEL[p.joint], frame: r.frame, bars: r.bars, sheet: p.infill === 'sheet',
      origin: { x: 0, y: 0 },
    },
  });
}

export function stripUndefined(o) {
  return Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined));
}

/** Ouvrages identiques : quantités multipliées (pièces, tôles, pièces achetées). */
export function finish(result) {
  const q = result.params.quantity ?? 1;
  for (const x of [...result.parts, ...result.bought]) x.qty *= q;
  for (const s of result.sheets) {
    s.qty *= q;
    s.kg = s.kgEach * s.qty;
  }
  return result;
}
