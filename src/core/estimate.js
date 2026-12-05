// Chaîne complète, sans le prix pour l'instant : gabarit → pièces → débit → poids.
//
// Code pur. Le prix (matière, main-d'œuvre, marge) s'ajoutera en session 6
// (docs/CHIFFRAGE.md). Contrat : docs/ARCHITECTURE.md, « Le résultat complet ».

import { computeGuardrail } from '../templates/guardrail.js';
import { getProfile } from './profiles.js';
import {
  cutProfile,
  cuttingSummary,
  cutFromOffcuts,
  offcutSummary,
  DEFAULT_CUTTING_SETTINGS,
} from './cutting.js';

/** En dessous de ce taux d'utilisation d'une barre neuve, l'appli propose « Mes chutes ». */
export const SUGGEST_OFFCUTS_BELOW_PCT = 25;

/**
 * Débit d'une liste de pièces, tous profils confondus.
 * @param {object} input
 * @param {Array}  input.parts         pièces (repère, profil, longueur, quantité)
 * @param {object} input.library       bibliothèque de profils
 * @param {object} [input.sources]     { [profileId]: { mode: 'new' | 'offcuts' | 'cut', offcuts: [{ lengthMm, qty }] } }
 * @param {object} [input.settings]    réglages du débit
 * @param {number} [input.stockLengthMm] longueur des barres neuves (6000 par défaut)
 * @returns {{ cutting, totals }}
 *
 * Pour chaque profil :
 *   - barre neuve : poids acheté = barres entières ;
 *   - mes chutes  : poids consommé = affranchissements + pièces + traits ;
 *   - à la coupe  : pièces commandées coupées chez le fournisseur, poids = pièces seules
 *                   (platines, petites longueurs : pas de barre entière à acheter).
 * totals.totalKg = Σ poids acheté (barres neuves) + Σ poids consommé (chutes) + Σ poids à la coupe.
 */
export function computeCutting({
  parts,
  library,
  sources = {},
  settings = DEFAULT_CUTTING_SETTINGS,
  stockLengthMm = 6000,
}) {
  // Pièces regroupées par profil, dans l'ordre de la liste de pièces.
  const byProfile = new Map();
  for (const part of parts) {
    if (!byProfile.has(part.profileId)) byProfile.set(part.profileId, []);
    byProfile.get(part.profileId).push(part);
  }

  const cutting = [...byProfile].map(([profileId, profParts]) => {
    const prof = getProfile(library, profileId);
    const source = sources[profileId];
    const mode = ['offcuts', 'cut'].includes(source?.mode) ? source.mode : 'new';
    const usefulKg = (profParts.reduce((t, p) => t + p.lengthMm * p.qty, 0) / 1000) * prof.kgPerM;
    // Toujours calculé : sert à la suggestion même quand on est en « Mes chutes ».
    const newBars = cutProfile({ profileId, stockLengthMm, parts: profParts, settings });
    const newSummary = cuttingSummary(newBars, prof.kgPerM, settings.wasteAllowancePct ?? 15);
    const usagePct = newBars.purchasedMm === 0 ? 0 : (newBars.usefulMm / newBars.purchasedMm) * 100;
    let offcuts = null;
    let offSummary = null;
    if (mode === 'offcuts') {
      offcuts = cutFromOffcuts({ profileId, offcuts: source.offcuts ?? [], parts: profParts, settings });
      offSummary = offcutSummary(offcuts, prof.kgPerM);
    }
    return {
      profileId,
      label: prof.label.fr,
      kgPerM: prof.kgPerM,
      parts: profParts,
      mode,
      newBars,
      newSummary,
      offcuts,
      offcutSummary: offSummary,
      usagePct,
      suggestOffcuts: mode === 'new' && usagePct < SUGGEST_OFFCUTS_BELOW_PCT,
      kg: mode === 'new' ? newSummary.purchasedKg : mode === 'cut' ? usefulKg : offSummary.consumedKg,
    };
  });

  const newRows = cutting.filter((c) => c.mode === 'new');
  const offRows = cutting.filter((c) => c.mode === 'offcuts');
  const cutRows = cutting.filter((c) => c.mode === 'cut');
  const totals = {
    barCount: newRows.reduce((s, c) => s + c.newBars.barCount, 0),
    newBarsKg: newRows.reduce((s, c) => s + c.newSummary.purchasedKg, 0),
    offcutsKg: offRows.reduce((s, c) => s + c.offcutSummary.consumedKg, 0),
    cutKg: cutRows.reduce((s, c) => s + c.kg, 0),
    usefulKg: cutting.reduce((s, c) => s + (c.parts.reduce((t, p) => t + p.lengthMm * p.qty, 0) / 1000) * c.kgPerM, 0),
    allPlaced: offRows.every((c) => c.offcuts.allPlaced),
  };
  totals.totalKg = totals.newBarsKg + totals.offcutsKg + totals.cutKg;
  return { cutting, totals };
}

/**
 * Un garde-corps seul (v0.1) : gabarit puis débit.
 * @returns {{ guardrail, cutting, totals }}
 */
export function computeEstimate({ params, library, sources = {}, settings = DEFAULT_CUTTING_SETTINGS, stockLengthMm = 6000 }) {
  const guardrail = computeGuardrail(params, library);
  const { cutting, totals } = computeCutting({ parts: guardrail.parts, library, sources, settings, stockLengthMm });
  return { guardrail, cutting, totals };
}
