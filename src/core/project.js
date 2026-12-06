// Un chantier : plusieurs ouvrages (garde-corps, portillon, porte, cadre…),
// un seul débit pour l'ensemble.
//
// Code pur. Chaque ouvrage reçoit une lettre (A, B, C…). Quand le chantier en
// compte plusieurs, ses repères sont préfixés par sa lettre (A-P1, B-M1) pour
// qu'on retrouve chaque pièce à l'atelier. Les pièces de même profil, tous
// ouvrages confondus, sont coupées dans les mêmes barres : c'est l'intérêt de
// chiffrer le chantier entier plutôt qu'ouvrage par ouvrage.
// Un ouvrage dont la saisie est incomplète ou fausse est signalé et laissé hors débit.

import { TEMPLATES } from '../templates/registry.js';
import { computeCutting } from './estimate.js';
import { DEFAULT_CUTTING_SETTINGS } from './cutting.js';

/** A, B, …, Z, AA, AB… */
export function itemLetter(index) {
  let n = index;
  let s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

/**
 * @param {object} input
 * @param {Array}  input.items   [{ id, type, name, params }]
 * @param {object} input.library bibliothèque de profils
 * @param {object} [input.sources] source de matière par profil (voir computeCutting)
 * @returns {{ items, parts, bought, sheets, cutting, totals }}
 */
export function computeProject({ items, library, sources = {}, settings = DEFAULT_CUTTING_SETTINGS }) {
  const multi = items.length > 1;
  const outItems = items.map((item, i) => {
    const letter = itemLetter(i);
    const tpl = TEMPLATES[item.type];
    if (!tpl) return { ...item, letter, ok: false, error: { message: `Type d'ouvrage inconnu : « ${item.type} ».` } };
    try {
      const result = tpl.compute(item.params ?? {}, library);
      return { ...item, letter, ok: true, result };
    } catch (e) {
      if (!e?.code) throw e;
      return { ...item, letter, ok: false, error: { code: e.code, message: e.message, field: e.field ?? null } };
    }
  });

  const prefix = (letter, mark) => (multi ? `${letter}-${mark}` : mark);
  const parts = [];
  const bought = [];
  const sheets = [];
  for (const it of outItems.filter((x) => x.ok)) {
    for (const p of it.result.parts) parts.push({ ...p, mark: prefix(it.letter, p.mark), item: it.letter });
    for (const b of it.result.bought) bought.push({ ...b, mark: prefix(it.letter, b.mark), item: it.letter });
    for (const s of it.result.sheets) sheets.push({ ...s, mark: prefix(it.letter, s.mark), item: it.letter });
  }

  // Filet : une pièce qui ne passe pas au débit ne doit pas bloquer tout le chantier.
  let cutting;
  let totals;
  let error = null;
  try {
    ({ cutting, totals } = computeCutting({ parts, library, sources, settings }));
  } catch (e) {
    if (!e?.code) throw e;
    error = { code: e.code, message: e.message };
    ({ cutting, totals } = computeCutting({ parts: [], library, sources: {}, settings }));
  }
  totals.sheetsKg = sheets.reduce((s, x) => s + x.kg, 0);
  totals.grandTotalKg = totals.totalKg + totals.sheetsKg;
  totals.itemCount = outItems.length;
  totals.okCount = outItems.filter((x) => x.ok).length;
  totals.pieceCount = parts.reduce((s, p) => s + p.qty, 0);
  totals.alertCount = outItems.filter((x) => x.ok).reduce((s, x) => s + x.result.checks.filter((c) => c.level === 'alert').length, 0);
  return { items: outItems, parts, bought, sheets, cutting, totals, error };
}
