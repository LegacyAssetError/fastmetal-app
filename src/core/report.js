// Le résultat mis en texte, pour l'envoyer à l'atelier (WhatsApp, SMS, e-mail).
//
// Code pur. Texte court, lisible sur un téléphone : cotes, liste de pièces,
// pièces achetées, barres à acheter et plan de coupe, points à vérifier.
// Pas de prix ni de marge : l'atelier n'en a pas besoin (ECRANS.md, « Partage »).

import { fmtNumber, cutsLine } from './format.js';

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
        lines.push(`  barre ${i + 1} : ${cutsLine(bar.cuts, ' + ')} — reste ${fmtNumber(bar.offcutMm)}`);
      });
    } else {
      lines.push(`${c.label} : dans les chutes`);
      for (const bin of c.offcuts.bins) {
        lines.push(`  bout de ${fmtNumber(bin.offcutLengthMm)} : ${cutsLine(bin.cuts, ' + ')} — reste ${fmtNumber(bin.remainingMm)}`);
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

const TYPE_TITLE = { guardrail: 'GARDE-CORPS', gate: 'PORTILLON', door: 'PORTE', frame: 'CADRE' };

// Ligne de résumé d'un ouvrage, selon son type.
function itemSummary(it) {
  const r = it.result;
  const g = r.geometry;
  const p = r.params;
  const q = p.quantity > 1 ? ` — ${p.quantity} identiques` : '';
  if (r.type === 'guardrail') {
    return `${fmtNumber(p.lengthMm)} × ${fmtNumber(p.heightMm)} mm, ${g.posts} poteaux, entraxe ${fmtNumber(g.spacingMm, 1)}${q}`;
  }
  if (r.type === 'gate') {
    return `passage ${fmtNumber(p.openingMm)}, vantail ${fmtNumber(g.leafWidthMm)} × ${fmtNumber(p.heightMm)}, garde au sol ${fmtNumber(p.groundGapMm)}${q}`;
  }
  if (r.type === 'door') {
    return `baie ${fmtNumber(p.bayWidthMm)} × ${fmtNumber(p.bayHeightMm)}, ouvrant ${fmtNumber(g.leafWidthMm)} × ${fmtNumber(g.leafHeightMm)}${q}`;
  }
  return `${fmtNumber(p.widthMm)} × ${fmtNumber(p.heightMm)} mm${q}`;
}

/**
 * Le chantier complet en texte pour l'atelier : un bloc par ouvrage (pièces,
 * pièces achetées), puis le débit commun, les tôles et les alertes. Sans prix.
 * @param {object} project résultat de computeProject
 * @param {object} [options] { name, version }
 */
export function projectReport(project, { name = '', version = '' } = {}) {
  const lines = [];
  lines.push(`CHANTIER ${name || 'sans nom'} — ${project.items.length} ouvrage${project.items.length > 1 ? 's' : ''}`);
  for (const it of project.items) {
    lines.push('');
    const title = `${it.letter} — ${TYPE_TITLE[it.type] ?? it.type}${it.name ? ` « ${it.name} »` : ''}`;
    if (!it.ok) {
      lines.push(`${title} : saisie incomplète (${it.error.message})`);
      continue;
    }
    lines.push(title, itemSummary(it));
    for (const p of project.parts.filter((x) => x.item === it.letter)) {
      lines.push(`${p.mark} — ${p.qty} × ${fmtNumber(p.lengthMm)} mm — ${p.label}`);
    }
    for (const s of project.sheets.filter((x) => x.item === it.letter)) {
      lines.push(`${s.mark} — ${s.qty} × tôle ${fmtNumber(s.widthMm)} × ${fmtNumber(s.heightMm)} × ${fmtNumber(s.thicknessMm)} mm`);
    }
    for (const b of project.bought.filter((x) => x.item === it.letter)) lines.push(`${b.mark} — ${b.qty} × ${b.label} (achat)`);
  }

  lines.push('', 'DÉBIT (barres de 6 m, trait 3, affranchissement 5)');
  for (const c of project.cutting) {
    if (c.mode === 'new') {
      lines.push(`${c.label} : ${c.newBars.barCount} barre${c.newBars.barCount > 1 ? 's' : ''}`);
      c.newBars.bars.forEach((bar, i) => {
        lines.push(`  barre ${i + 1} : ${cutsLine(bar.cuts, ' + ')} — reste ${fmtNumber(bar.offcutMm)}`);
      });
    } else {
      lines.push(`${c.label} : dans les chutes`);
      for (const bin of c.offcuts.bins) {
        lines.push(`  bout de ${fmtNumber(bin.offcutLengthMm)} : ${cutsLine(bin.cuts, ' + ')} — reste ${fmtNumber(bin.remainingMm)}`);
      }
      for (const u of c.offcuts.unplaced) lines.push(`  NE PASSE PAS : ${u.qty} × ${u.mark} ${fmtNumber(u.lengthMm)}`);
    }
  }
  if (project.sheets.length) {
    lines.push('', 'TÔLES (à débiter dans une feuille)');
    for (const s of project.sheets) lines.push(`${s.mark} — ${s.qty} × ${fmtNumber(s.widthMm)} × ${fmtNumber(s.heightMm)} × ${fmtNumber(s.thicknessMm)} mm — ${fmtNumber(s.kg, 1)} kg`);
  }
  const t = project.totals;
  lines.push('', `Matière : ${fmtNumber(t.totalKg, 1)} kg de barres${t.sheetsKg ? ` + ${fmtNumber(t.sheetsKg, 1)} kg de tôle` : ''}`);
  const alerts = project.items.filter((x) => x.ok).flatMap((x) => x.result.checks.filter((c) => c.level === 'alert').map((c) => `${x.letter} : ${c.message}`));
  if (alerts.length) {
    lines.push('', 'À VÉRIFIER');
    for (const a of alerts) lines.push(`- ${a}`);
  }
  lines.push('', `FastMetal${version ? ` ${version}` : ''} — calcul indicatif, cotes à vérifier avant fabrication.`);
  return lines.join('\n');
}
