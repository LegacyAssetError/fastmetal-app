// Briques de dessin des croquis cotés : coordonnées en mm, cotes, bulles de repère.
//
// Code pur : produit du texte SVG. Les couleurs viennent des classes CSS sk-*
// (src/ui/styles.css). Utilisé par guardrail-sketch.js et menuiserie-sketch.js.

import { fmtNumber } from '../core/format.js';

/** Toile de dessin : x vers la droite, y depuis le sol, en mm. */
export function canvas({ x0, x1, y0, y1, fs }) {
  const X = (x) => r1(x - x0);
  const Y = (y) => r1(y1 - y);
  const sw = fs / 9;
  const out = [];
  const c = {
    outside: false, // vrai : les cotes trop courtes s'écrivent à côté au lieu de disparaître
    fs,
    sw,
    X,
    Y,
    out,
    rect(x, y, w, h, cls, extra = '') {
      out.push(`<rect class="${cls}" x="${X(x)}" y="${Y(y + h)}" width="${r1(w)}" height="${r1(h)}"${extra}/>`);
    },
    line(xa, ya, xb, yb, cls, width = sw) {
      out.push(`<line class="${cls}" x1="${X(xa)}" y1="${Y(ya)}" x2="${X(xb)}" y2="${Y(yb)}" stroke-width="${r1(width)}"/>`);
    },
    text(x, y, s, { cls = 'sk-text', anchor = 'middle', size = fs, rotate = false } = {}) {
      const tx = X(x);
      const ty = Y(y);
      const tr = rotate ? ` transform="rotate(-90 ${tx} ${ty})"` : '';
      out.push(`<text class="${cls}" x="${tx}" y="${ty}" font-size="${r1(size)}" text-anchor="${anchor}"${tr}>${s}</text>`);
    },
    // Largeur approximative d'un texte, pour savoir s'il tient entre deux traits.
    width(s, size = fs) {
      return String(s).length * size * 0.56;
    },
    // Cote horizontale : ligne, deux traits obliques, texte au-dessus (rien s'il ne tient pas, sauf force).
    hdim(xa, xb, y, label, { cls = 'sk-dim', size = fs * 0.85, force = false } = {}) {
      c.line(xa, y, xb, y, cls);
      c.tick(xa, y, cls);
      c.tick(xb, y, cls);
      if (label === null) return false;
      const textCls = cls === 'sk-dim' ? 'sk-text' : 'sk-dim-text';
      if (force || c.width(label, size) < Math.abs(xb - xa) * 0.95) {
        c.text((xa + xb) / 2, y + size * 0.3, label, { cls: textCls, size });
        return true;
      }
      if (!c.outside) return false;
      // Trop court (un jeu de 10 mm) : le texte se met juste après le trait.
      c.text(Math.max(xa, xb) + size * 0.35, y + size * 0.3, label, { cls: textCls, size: size * 0.9, anchor: 'start' });
      return true;
    },
    // Cote verticale : texte tourné, à gauche de la ligne.
    vdim(ya, yb, x, label, { cls = 'sk-dim', size = fs * 0.85, force = false } = {}) {
      c.line(x, ya, x, yb, cls);
      c.tick(x, ya, cls);
      c.tick(x, yb, cls);
      if (label === null) return false;
      const textCls = cls === 'sk-dim' ? 'sk-text' : 'sk-dim-text';
      if (force || c.width(label, size) < Math.abs(yb - ya) * 0.95) {
        c.text(x - size * 0.3, (ya + yb) / 2, label, { cls: textCls, size, rotate: true });
      } else {
        // Trop court pour écrire le long du trait : le texte se met à droite, à plat.
        c.text(x + size * 0.45, (ya + yb) / 2 - size * 0.35, label, { cls: textCls, size: size * 0.9, anchor: 'start' });
      }
      return true;
    },
    // Trait oblique d'extrémité de cote, à la façon des plans d'atelier.
    tick(x, y, cls) {
      const t = fs * 0.28;
      out.push(`<line class="${cls}" x1="${X(x - t)}" y1="${Y(y - t)}" x2="${X(x + t)}" y2="${Y(y + t)}" stroke-width="${r1(sw)}"/>`);
    },
    // Bulle de repère : cercle blanc, repère au centre, trait vers la pièce (facultatif).
    bubble(x, y, mark, toX = null, toY = null, k = 1) {
      const big = mark.length > 2;
      const u = fs * k;
      if (toX !== null) c.line(x, y, toX, toY, 'sk-leader', sw * 0.8);
      out.push(`<circle class="sk-bubble" cx="${X(x)}" cy="${Y(y)}" r="${r1(u * (big ? 0.95 : 0.8))}" stroke-width="${r1(sw * k)}"/>`);
      c.text(x, y - u * 0.27, mark, { cls: 'sk-mark', size: u * (big ? 0.68 : 0.8) });
    },
    // Pastille « gueule de loup » : rond plein à toucher, qui ouvre le développé
    // (data-act lu par l'écran). Trait vers l'assemblage, mention écrite à côté.
    pastille(x, y, key, toX, toY, { label = 'gueule de loup', anchor = 'start' } = {}) {
      const r = fs * 1.05;
      c.line(x, y, toX, toY, 'sk-fm-leader', sw * 1.2);
      out.push(`<g class="sk-fm" data-act="fishmouth" data-val="${key}" role="button" tabindex="0" aria-label="Développé de la gueule de loup ${key}">`
        + `<circle cx="${X(x)}" cy="${Y(y)}" r="${r1(r * 1.9)}" class="sk-fm-hit"/>`
        + `<circle cx="${X(x)}" cy="${Y(y)}" r="${r1(r)}" class="sk-fm-dot" stroke-width="${r1(sw)}"/>`
        + `<text x="${X(x)}" y="${Y(y - fs * 0.33)}" font-size="${r1(fs * 0.85)}" text-anchor="middle" class="sk-fm-text">GL</text></g>`);
      const dx = anchor === 'start' ? r + fs * 0.3 : -(r + fs * 0.3);
      c.text(x + dx, y - fs * 0.25, label, { cls: 'sk-fm-label', anchor, size: fs * 0.72 });
    },
    floor(xa, xb) {
      out.push(`<line class="sk-floor" x1="${X(xa)}" y1="${Y(0)}" x2="${X(xb)}" y2="${Y(0)}" stroke-width="${r1(sw)}" stroke-dasharray="${r1(fs / 2)} ${r1(fs / 4)}"/>`);
    },
    svg(label) {
      return `<svg class="sketch" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(x1 - x0)} ${r1(y1 - y0)}" role="img" aria-label="${label}">${out.join('')}</svg>`;
    },
  };
  return c;
}


/** Cote au dixième, sans « ,0 » inutile : 10 ; 429,9 ; 60,3. */
export function fmt1(x) {
  return fmtNumber(Math.round(x * 10) / 10);
}

/** Coordonnées arrondies au dixième : texte SVG plus court, sans perte visible. */
export function r1(x) {
  return Math.round(x * 10) / 10;
}
