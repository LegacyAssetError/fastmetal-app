// Croquis coté du garde-corps, en élévation, sous forme de texte SVG.
//
// Code pur : la géométrie vient de computeGuardrail (guardrail.js), aucune cote
// n'est recalculée ici. Le texte SVG se teste sans navigateur. Les couleurs
// viennent des classes CSS sk-* (src/ui/styles.css).
// Première version (avancée de la session 10) : vue d'ensemble, sans détail de travée.

import { fmtNumber } from '../core/format.js';

/**
 * @param {object} guardrail résultat de computeGuardrail
 * @returns {string} élément <svg> complet
 */
export function guardrailSketch(guardrail) {
  const g = guardrail.geometry;
  const L = g.lengthMm;
  const H = g.heightMm;
  // Texte et traits proportionnés à l'ouvrage : environ 18 px sur un écran de téléphone en portrait.
  const fs = Math.max(1500, L) / 15;
  const sw = fs / 9;
  const pad = { l: fs * 2.7, r: fs * 0.8, t: fs * 3, b: fs * 3 };
  const W = pad.l + L + pad.r;
  const Ht = pad.t + H + pad.b;
  const X = (x) => r1(pad.l + x);
  const Y = (y) => r1(pad.t + H - y);
  const out = [];
  const rect = (x, y, w, h, cls, extra = '') =>
    out.push(`<rect class="${cls}" x="${X(x)}" y="${Y(y + h)}" width="${r1(w)}" height="${r1(h)}"${extra}/>`);
  const text = (x, y, s, cls = 'sk-text', anchor = 'middle', size = fs) =>
    out.push(`<text class="${cls}" x="${r1(x)}" y="${r1(y)}" font-size="${r1(size)}" text-anchor="${anchor}">${s}</text>`);

  // Sol fini
  out.push(`<line class="sk-floor" x1="${r1(pad.l - fs)}" y1="${Y(0)}" x2="${r1(W)}" y2="${Y(0)}" stroke-width="${r1(sw)}" stroke-dasharray="${r1(fs / 2)} ${r1(fs / 4)}"/>`);

  let P; // largeur du poteau
  if (g.fill === 'balusters') {
    P = g.post.widthMm;
    for (const ax of g.postAxesMm) {
      rect(ax - g.plate.lengthMm / 2, 0, g.plate.lengthMm, g.plate.thicknessMm, 'sk-plate');
      rect(ax - P / 2, g.plate.thicknessMm, P, g.post.lengthMm, 'sk-steel');
    }
    for (let t = 0; t < g.spans; t++) {
      const nu = g.postAxesMm[t] + P / 2;
      rect(nu, g.bottomRail.bottomMm, g.bottomRail.lengthMm, g.bottomRail.heightMm, 'sk-steel');
      const yb = g.bottomRail.bottomMm + g.bottomRail.heightMm;
      for (const m of g.balusters.marksMm) rect(nu + m, yb, g.balusters.widthMm, g.balusters.lengthMm, 'sk-fill');
    }
    rect(0, H - g.handrail.heightMm, L, g.handrail.heightMm, 'sk-steel');
    if (g.balusters.perSpan > 0) {
      const nu = g.postAxesMm[0] + P / 2;
      text(X(nu + g.bottomRail.lengthMm / 2), Y(H / 2), `vide ${fmtNumber(g.balusters.gapMm, 1)}`, 'sk-gap', 'middle', fs * 0.8);
    }
  } else {
    P = g.tubeDiameterMm;
    const clear = g.spacingMm - P;
    const elbow = g.corner === 'elbow';
    g.postAxesMm.forEach((ax, i) => {
      const end = i === 0 || i === g.postAxesMm.length - 1;
      rect(ax - g.plate.lengthMm / 2, 0, g.plate.lengthMm, g.plate.thicknessMm, 'sk-plate');
      rect(ax - P / 2, g.plate.thicknessMm, P, end ? g.post.endLengthMm : g.post.lengthMm, 'sk-steel');
    });
    for (let t = 0; t < g.spans; t++) {
      const nu = g.postAxesMm[t] + P / 2;
      if (g.subRails) {
        for (const a of g.subRails.axesMm) {
          rect(nu, a - g.subRails.diameterMm / 2, clear, g.subRails.diameterMm, 'sk-steel', ` rx="${r1(g.subRails.diameterMm / 2)}"`);
        }
      }
      if (g.plinth) rect(nu, g.plinth.bottomMm, clear, g.plinth.heightMm, 'sk-fill');
    }
    if (elbow) {
      const R = g.elbowRadiusMm;
      rect(g.handrail.startMm, H - P, g.handrail.endMm - g.handrail.startMm, P, 'sk-steel');
      // Coudes : quart de tore de rayon R à l'axe, centrés sous la main courante.
      const Ro = R + P / 2;
      const Ri = R - P / 2;
      const cy = H - P / 2 - R;
      const cl = P / 2 + R;
      const cr = L - P / 2 - R;
      out.push(`<path class="sk-elbow" d="M${X(cl - Ro)} ${Y(cy)} A${r1(Ro)} ${r1(Ro)} 0 0 1 ${X(cl)} ${Y(cy + Ro)} L${X(cl)} ${Y(cy + Ri)} A${r1(Ri)} ${r1(Ri)} 0 0 0 ${X(cl - Ri)} ${Y(cy)} Z"/>`);
      out.push(`<path class="sk-elbow" d="M${X(cr)} ${Y(cy + Ro)} A${r1(Ro)} ${r1(Ro)} 0 0 1 ${X(cr + Ro)} ${Y(cy)} L${X(cr + Ri)} ${Y(cy)} A${r1(Ri)} ${r1(Ri)} 0 0 0 ${X(cr)} ${Y(cy + Ri)} Z"/>`);
    } else {
      rect(0, H - P, L, P, 'sk-steel', ` rx="${r1(P / 2)}"`);
    }
    // Vides cotés dans la première travée.
    const nu = g.postAxesMm[0] + P / 2;
    const edges = [g.clearSpaceMm.bottomMm];
    for (const a of g.subRails?.axesMm ?? []) edges.push(a - g.subRails.diameterMm / 2, a + g.subRails.diameterMm / 2);
    edges.push(g.clearSpaceMm.topMm);
    for (let i = 0; i < edges.length; i += 2) {
      if (edges[i + 1] - edges[i] < fs * 1.2) continue;
      text(X(nu + clear / 2), Y((edges[i] + edges[i + 1]) / 2) + fs * 0.3, `vide ${fmtNumber(edges[i + 1] - edges[i], 1)}`, 'sk-gap', 'middle', fs * 0.8);
    }
  }

  // Joints de la main courante (aboutage sur poteau)
  for (const j of g.handrail.jointsMm) {
    out.push(`<line class="sk-joint" x1="${X(j)}" y1="${r1(Y(H) - fs * 0.6)}" x2="${X(j)}" y2="${r1(Y(H) + fs * 1.2)}" stroke-width="${r1(sw * 2)}"/>`);
  }

  // Cote de longueur totale
  const yL = Y(0) + fs * 2;
  dim(out, X(0), yL, X(L), yL, sw, fs);
  text((X(0) + X(L)) / 2, yL - fs * 0.35, `L = ${fmtNumber(L)}`);
  // Entraxe réel sur la première travée
  const yE = Y(H) - fs * 1.1;
  dim(out, X(P / 2), yE, X(P / 2 + g.spacingMm), yE, sw, fs, 'sk-dim-soft');
  text((X(P / 2) + X(P / 2 + g.spacingMm)) / 2, yE - fs * 0.35, `entraxe ${fmtNumber(g.spacingMm, 1)}`, 'sk-dim-text', 'middle', fs * 0.85);
  // Hauteur
  const xH = pad.l - fs * 1.1;
  dim(out, xH, Y(0), xH, Y(H), sw, fs);
  const yMid = r1((Y(0) + Y(H)) / 2);
  out.push(`<text class="sk-text" x="${r1(xH - fs * 0.35)}" y="${yMid}" font-size="${r1(fs)}" text-anchor="middle" transform="rotate(-90 ${r1(xH - fs * 0.35)} ${yMid})">H = ${fmtNumber(H)}</text>`);

  const what = g.fill === 'balusters'
    ? `${g.balusters.perSpan * g.spans} barreaux`
    : `${g.subRails ? g.subRails.count : 0} sous-lisse(s) par travée${g.plinth ? ', plinthe' : ''}`;
  return `<svg class="sketch" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(W)} ${r1(Ht)}" role="img" aria-label="Élévation : ${g.posts} poteaux, ${what}">${out.join('')}</svg>`;
}

// Ligne de cote avec deux traits d'extrémité.
function dim(out, x1, y1, x2, y2, sw, fs, cls = 'sk-dim') {
  out.push(`<line class="${cls}" x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke-width="${r1(sw)}"/>`);
  const horizontal = Math.abs(y1 - y2) < 1e-9;
  const t = fs * 0.35;
  for (const [x, y] of [[x1, y1], [x2, y2]]) {
    if (horizontal) out.push(`<line class="${cls}" x1="${r1(x)}" y1="${r1(y - t)}" x2="${r1(x)}" y2="${r1(y + t)}" stroke-width="${r1(sw)}"/>`);
    else out.push(`<line class="${cls}" x1="${r1(x - t)}" y1="${r1(y)}" x2="${r1(x + t)}" y2="${r1(y)}" stroke-width="${r1(sw)}"/>`);
  }
}

// Coordonnées arrondies au dixième : texte SVG plus court, sans perte visible.
function r1(x) {
  return Math.round(x * 10) / 10;
}
