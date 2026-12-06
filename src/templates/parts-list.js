// Gabarit « pièces au détail » : une liste libre de pièces droites (profil,
// longueur, quantité) et de tôles rectangulaires. Pour tout ce qui n'a pas de
// gabarit : support, potence, renfort, platines, goussets…
//
// Code pur. Aucune règle de montage : les cotes saisies sont les cotes de coupe.
// Les pièces entrent dans le débit commun du chantier comme les autres.

import { TemplateError, check, profile, sheet, fmt, piece, checkPieceLengths, positive, checkQuantity } from './common.js';
import { FAMILIES } from '../core/profiles.js';

export const PARTS_LIST_DEFAULTS = Object.freeze({
  rows: [],    // [{ profileId, lengthMm, qty, label }]
  plates: [],  // [{ widthMm, heightMm, thicknessMm, qty, label }]
  quantity: 1,
});

export function computePartsList(params, library) {
  const p = { ...PARTS_LIST_DEFAULTS, ...params };
  checkQuantity(p.quantity);
  const rows = (p.rows ?? []).filter((r) => r && (r.lengthMm != null || r.qty != null));
  const plates = (p.plates ?? []).filter((r) => r && (r.widthMm != null || r.heightMm != null));
  if (!rows.length && !plates.length) throw new TemplateError('invalid_rows', 'Ajoute au moins une pièce.', 'rows');

  // n : numéro de la ligne à l'écran (les lignes vides n'arrivent pas jusqu'ici).
  const parts = rows.map((r, i) => {
    const n = r.n ?? i + 1;
    if (!positive(r.lengthMm)) throw new TemplateError('invalid_row', `Pièce ${n} : longueur invalide.`, 'rows');
    if (!(Number.isInteger(r.qty) && r.qty > 0)) throw new TemplateError('invalid_row', `Pièce ${n} : quantité invalide.`, 'rows');
    const prof = profile(library, r.profileId, FAMILIES, `Pièce ${n}`, 'rows');
    return piece(`R${n}`, r.label?.trim() || prof.label.fr, prof.id, Math.round(r.lengthMm), r.qty);
  });
  checkPieceLengths(parts);

  const sheets = plates.map((t, i) => {
    const n = t.n ?? i + 1;
    if (!positive(t.widthMm) || !positive(t.heightMm) || !positive(t.thicknessMm)) throw new TemplateError('invalid_plate', `Tôle ${n} : cotes invalides.`, 'plates');
    // Plus grand qu'une grande feuille (3 × 1,5 m) ou plus épais que 100 mm : sans doute une saisie en m ou un zéro de trop.
    if (Math.max(t.widthMm, t.heightMm) > 6000 || t.thicknessMm > 100) throw new TemplateError('invalid_plate', `Tôle ${n} : ${fmt(t.widthMm)} × ${fmt(t.heightMm)} × ${fmt(t.thicknessMm)} mm, vérifie la saisie (en mm).`, 'plates');
    if (!(Number.isInteger(t.qty) && t.qty > 0)) throw new TemplateError('invalid_plate', `Tôle ${n} : quantité invalide.`, 'plates');
    return sheet(`TL${n}`, t.label?.trim() || `Tôle ${fmt(t.thicknessMm)} mm`, t.widthMm, t.heightMm, t.thicknessMm, t.qty);
  });

  const result = {
    type: 'parts', params: p, parts, bought: [], sheets,
    checks: [check('free_parts', null, 'Pièces au détail : cotes de coupe saisies telles quelles, sans contrôle de montage', 'note')],
    geometry: { kind: 'parts' },
  };
  for (const x of result.parts) x.qty *= p.quantity;
  for (const s of result.sheets) {
    s.qty *= p.quantity;
    s.kg = s.kgEach * s.qty;
  }
  return result;
}
