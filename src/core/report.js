// Le résultat mis en texte, pour l'envoyer à l'atelier (WhatsApp, SMS, e-mail).
//
// Code pur. Texte court, lisible sur un téléphone : cotes, liste de pièces,
// pièces achetées, barres à acheter et plan de coupe, points à vérifier.
// Pas de prix ni de marge : l'atelier n'en a pas besoin (ECRANS.md, « Partage »).

import { fmtNumber } from './format.js';

const MODEL = { industrial: 'industriel', building: 'bâtiment', custom: 'composé' };

/**
 * @param {object} estimate résultat de computeEstimate
 * @param {object} [options] { version }
 * @returns {string}
 */
export function workshopReport(estimate, { version = '' } = {}) {
  const g = estimate.guardrail;
  const geo = g.geometry;
  const p = g.params;
  const lines = [];
  lines.push(`GARDE-CORPS ${MODEL[g.model].toUpperCase()} ${fmtNumber(p.lengthMm)} × ${fmtNumber(p.heightMm)} mm${p.quantity > 1 ? ` — ${p.quantity} ouvrages` : ''}`);
  lines.push(`${geo.spans} travée${geo.spans > 1 ? 's' : ''}, ${geo.posts} poteaux, entraxe ${fmtNumber(geo.spacingMm, 1)} mm`);
  if (geo.fill === 'rails') {
    if (geo.subRails) lines.push(`Sous-lisse : axe${geo.subRails.count > 1 ? 's' : ''} à ${geo.subRails.axesMm.map((a) => fmtNumber(a, 1)).join(' et ')} mm du sol`);
    if (geo.plinth) lines.push(`Plinthe : dessous à ${fmtNumber(geo.plinth.bottomMm)} mm du sol`);
    lines.push(`Vides entre lisses : ${fmtNumber(geo.gapMm, 1)} mm`);
    if (geo.corner === 'elbow') lines.push(`Coudes 90° de rayon ${fmtNumber(geo.elbowRadiusMm)} aux extrémités`);
  } else {
    lines.push(`${geo.balusters.perSpan} barreaux par travée, vide ${fmtNumber(geo.balusters.gapMm, 1)} mm`);
    lines.push(`Traçage depuis le nu du poteau : ${geo.balusters.marksMm.map((m) => fmtNumber(m)).join(' / ')}`);
  }

  lines.push('', 'PIÈCES À COUPER');
  for (const part of g.parts) {
    lines.push(`${part.mark} — ${part.qty} × ${fmtNumber(part.lengthMm)} mm — ${part.label}`);
  }
  if (g.bought.length) {
    lines.push('', 'PIÈCES ACHETÉES');
    for (const b of g.bought) lines.push(`${b.mark} — ${b.qty} × ${b.label}`);
  }

  lines.push('', 'DÉBIT (barres de 6 m, trait 3, affranchissement 5)');
  for (const c of estimate.cutting) {
    if (c.mode === 'new') {
      lines.push(`${c.label} : ${c.newBars.barCount} barre${c.newBars.barCount > 1 ? 's' : ''}`);
      c.newBars.bars.forEach((bar, i) => {
        lines.push(`  barre ${i + 1} : ${bar.cuts.map((x) => `${x.mark} ${fmtNumber(x.lengthMm)}`).join(' + ')} — reste ${fmtNumber(bar.offcutMm)}`);
      });
    } else {
      lines.push(`${c.label} : dans les chutes`);
      for (const bin of c.offcuts.bins) {
        lines.push(`  bout de ${fmtNumber(bin.offcutLengthMm)} : ${bin.cuts.map((x) => `${x.mark} ${fmtNumber(x.lengthMm)}`).join(' + ')} — reste ${fmtNumber(bin.remainingMm)}`);
      }
      for (const u of c.offcuts.unplaced) lines.push(`  NE PASSE PAS : ${u.qty} × ${u.mark} ${fmtNumber(u.lengthMm)}`);
    }
  }
  lines.push(`Matière : ${fmtNumber(estimate.totals.totalKg, 1)} kg achetés ou pris en chutes`);

  const alerts = g.checks.filter((c) => c.level === 'alert');
  if (alerts.length) {
    lines.push('', 'À VÉRIFIER');
    for (const c of alerts) lines.push(`- ${c.message}`);
  }
  lines.push('', `FastMetal${version ? ` ${version}` : ''} — calcul indicatif, cotes à vérifier avant fabrication.`);
  return lines.join('\n');
}
