// Le résultat mis en texte, pour l'envoyer à l'atelier (WhatsApp, SMS, e-mail).
//
// Code pur. Texte court, lisible sur un téléphone : cotes, liste de pièces,
// pièces achetées, barres à acheter et plan de coupe, points à vérifier.
// Pas de prix ni de marge : l'atelier n'en a pas besoin (ECRANS.md, « Partage »).

import { fmtNumber, fmtEur, cutsLine } from './format.js';
import { fishmouth, quarterDepths, halfMm } from './fishmouth.js';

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
    } else if (c.mode === 'cut') {
      lines.push(`${c.label} : à commander coupé — ${c.parts.map((p) => `${p.qty} × ${fmtNumber(p.lengthMm)} (${p.mark})`).join(', ')}`);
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

const TYPE_TITLE = { guardrail: 'GARDE-CORPS', gate: 'PORTILLON', door: 'PORTE', frame: 'CADRE', parts: 'PIÈCES AU DÉTAIL' };
const itemTitle = (it) => {
  const p = it.result?.params ?? {};
  if (it.type === 'gate' && p.leaves === 2) return 'PORTAIL 2 VANTAUX';
  if (it.type === 'door' && p.leaves === 2) return 'PORTE 2 VANTAUX';
  return TYPE_TITLE[it.type] ?? it.type;
};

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
    return `passage ${fmtNumber(p.openingMm)}, ${p.leaves === 2 ? '2 vantaux' : 'vantail'} ${fmtNumber(g.leafWidthMm)} × ${fmtNumber(p.heightMm)}, garde au sol ${fmtNumber(p.groundGapMm)}${q}`;
  }
  if (r.type === 'door') {
    const leaves = p.leaves === 2
      ? `ouvrants ${fmtNumber(g.leafWidthMm)} et ${fmtNumber(g.secondLeafWidthMm)}`
      : `ouvrant ${fmtNumber(g.leafWidthMm)}`;
    return `baie ${fmtNumber(p.bayWidthMm)} × ${fmtNumber(p.bayHeightMm)}, ${leaves} × ${fmtNumber(g.leafHeightMm)}${q}`;
  }
  if (r.type === 'parts') return `${r.parts.length + r.sheets.length} ligne${r.parts.length + r.sheets.length > 1 ? 's' : ''}${q}`;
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
    const title = `${it.letter} — ${itemTitle(it)}${it.name ? ` « ${it.name} »` : ''}`;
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
    // Gueules de loup : de quoi tracer au mètre sans ouvrir l'appli.
    for (const f of it.result.fishmouths ?? []) {
      const fm = fishmouth({ branchDiameterMm: f.branchDiameterMm, mainDiameterMm: f.mainDiameterMm });
      const mark = project.items.length > 1 ? `${it.letter}-${f.mark}` : f.mark;
      const q = quarterDepths(fm).map((d) => fmtNumber(halfMm(d))).join(' / ');
      lines.push(`Gueule de loup ${mark} (Ø${fmtNumber(f.branchDiameterMm)} sur Ø${fmtNumber(f.mainDiameterMm)}) : creux ${fmtNumber(halfMm(fm.depthMaxMm))} mm sous le trait (à la meuleuse) ; tracé précis : tour ${fmtNumber(halfMm(fm.circumferenceMm))} en ${fm.divisions} repères de ${fmtNumber(Math.round(fm.stepMm * 10) / 10)} ; profondeurs sous le trait, de la pointe au creux : ${q}, puis en miroir`);
    }
  }

  lines.push('', 'DÉBIT (barres de 6 m, trait 3, affranchissement 5)');
  for (const c of project.cutting) {
    if (c.mode === 'new') {
      lines.push(`${c.label} : ${c.newBars.barCount} barre${c.newBars.barCount > 1 ? 's' : ''}`);
      c.newBars.bars.forEach((bar, i) => {
        lines.push(`  barre ${i + 1} : ${cutsLine(bar.cuts, ' + ')} — reste ${fmtNumber(bar.offcutMm)}`);
      });
    } else if (c.mode === 'cut') {
      lines.push(`${c.label} : à commander coupé — ${c.parts.map((p) => `${p.qty} × ${fmtNumber(p.lengthMm)} (${p.mark})`).join(', ')}`);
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

/**
 * Le chiffrage en texte, pour préparer un devis (à ne pas envoyer à l'atelier).
 * @param {object} project résultat de computeProject
 * @param {object} pricing résultat de computePricing
 * @param {object} [options] { name, version, titles: { [lettre]: titre } }
 */
export function priceReport(project, pricing, { name = '', version = '', titles = {} } = {}) {
  const t = pricing.totals;
  const lines = [`CHIFFRAGE ${name || 'sans nom'}`];
  // Les montants par ouvrage sont une répartition : leur somme peut différer du total de
  // quelques centimes, et les lignes libres n'y sont pas.
  if (pricing.items.length > 1) lines.push('Répartition indicative par ouvrage (hors lignes libres) :');
  for (const it of pricing.items) {
    const h = pricing.labor.find((x) => x.item === it.letter)?.hours ?? 0;
    const pi = project.items.find((x) => x.letter === it.letter);
    lines.push(`${it.letter} — ${titles[it.letter] ?? itemTitle(pi ?? it)}${it.name ? ` « ${it.name} »` : ''} : ${fmtEur(it.ht)} HT${it.perMeter != null ? ` (${fmtEur(it.perMeter)} le mètre)` : ''}, ${fmtNumber(h, 1)} h`);
  }
  lines.push('', 'DÉTAIL');
  for (const m of pricing.material) lines.push(`${m.label} : ${fmtNumber(m.kg, 1)} kg × coef. ${fmtNumber(m.coef, 2)} = ${fmtEur(m.amount)}`);
  for (const sh of pricing.sheets) lines.push(`Tôle ${sh.mark} : ${fmtNumber(sh.kg, 1)} kg = ${fmtEur(sh.amount)}`);
  for (const b of pricing.bought) lines.push(`${b.qty} × ${b.label} : ${b.unitPrice == null ? 'prix à saisir' : fmtEur(b.amount)}`);
  lines.push(`Matière ${fmtEur(t.material)} · achats ${fmtEur(t.bought)} · main-d'œuvre ${fmtNumber(t.hours, 1)} h ${fmtEur(t.labor)}`);
  for (const e of pricing.extras) lines.push(`${e.label} : ${fmtEur(e.amount)}`);
  lines.push(`Coût de revient ${fmtEur(t.cost)} · marge ${fmtEur(t.margin)}`);
  lines.push('', `TOTAL ${fmtEur(t.ht)} HT · TVA ${fmtNumber(t.vatPct)} % ${fmtEur(t.vat)} · ${fmtEur(t.ttc)} TTC`);
  if (!pricing.complete) lines.push('Chiffrage incomplet : des prix ou des heures manquent.');
  lines.push('', `FastMetal${version ? ` ${version}` : ''} — estimation, hors traitement de surface, fixations et pose sauf lignes ajoutées.`);
  return lines.join('\n');
}
