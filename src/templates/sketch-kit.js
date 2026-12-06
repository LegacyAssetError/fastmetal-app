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
    flat: new Map(), // petites cotes écrites à plat, par abscisse de chaîne
    flatRight: -Infinity, // bord droit le plus loin atteint par ces petites cotes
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
      // stroke-width : liseré blanc (CSS paint-order) qui détache le texte des traits.
      out.push(`<text class="${cls}" x="${tx}" y="${ty}" font-size="${r1(size)}" text-anchor="${anchor}" stroke-width="${r1(size * 0.22)}"${tr}>${s}</text>`);
    },
    // Largeur approximative d'un texte, pour savoir s'il tient entre deux traits.
    width(s, size = fs) {
      return String(s).length * size * 0.56;
    },
    // Cote horizontale : ligne, deux traits obliques, texte au-dessus (rien s'il ne tient pas, sauf force).
    // ext : ordonnée du bord de l'objet, pour tirer les lignes de rappel jusqu'à la cote.
    hdim(xa, xb, y, label, { cls = 'sk-dim', size = fs * 0.85, force = false, ext = null } = {}) {
      if (ext !== null) for (const x of [xa, xb]) c.ext(x, ext, x, y + Math.sign(y - ext) * fs * 0.3);
      c.line(xa, y, xb, y, cls, sw * 0.7);
      c.tick(xa, y, cls);
      c.tick(xb, y, cls);
      if (label === null) return false;
      const textCls = cls === 'sk-dim' ? 'sk-text' : cls === 'sk-dim-aux' ? 'sk-aux-text' : 'sk-dim-text';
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
    // ext : abscisse du bord de l'objet, pour tirer les lignes de rappel jusqu'à la cote.
    vdim(ya, yb, x, label, { cls = 'sk-dim', size = fs * 0.85, force = false, ext = null } = {}) {
      if (ext !== null) for (const y of [ya, yb]) c.ext(ext, y, x + Math.sign(x - ext) * fs * 0.3, y);
      c.line(x, ya, x, yb, cls, sw * 0.7);
      c.tick(x, ya, cls);
      c.tick(x, yb, cls);
      if (label === null) return false;
      const textCls = cls === 'sk-dim' ? 'sk-text' : cls === 'sk-dim-aux' ? 'sk-aux-text' : 'sk-dim-text';
      if (force || c.width(label, size) < Math.abs(yb - ya) * 0.95) {
        c.text(x - size * 0.3, (ya + yb) / 2, label, { cls: textCls, size, rotate: true });
      } else {
        // Trop court pour écrire le long du trait : le texte se met à droite, à plat.
        // Deux petites cotes voisines (jeu de 5 puis 43) ne s'écrivent pas l'une sur l'autre :
        // la chaîne est tracée de bas en haut, la suivante remonte si besoin.
        const s = size * 0.9;
        let ty = (ya + yb) / 2 - size * 0.35;
        const prev = c.flat.get(r1(x));
        if (prev !== undefined && ty - prev < s * 1.05) ty = prev + s * 1.05;
        c.flat.set(r1(x), ty);
        c.text(x + size * 0.45, ty, label, { cls: textCls, size: s, anchor: 'start' });
        c.flatRight = Math.max(c.flatRight, x + size * 0.45 + c.width(label, s));
      }
      return true;
    },
    // Ligne de rappel : trait fin et clair, de l'objet à la cote.
    ext(xa, ya, xb, yb) {
      out.push(`<line class="sk-ext" x1="${X(xa)}" y1="${Y(ya)}" x2="${X(xb)}" y2="${Y(yb)}" stroke-width="${r1(sw * 0.45)}"/>`);
    },
    // Trait oblique d'extrémité de cote, à la façon des plans d'atelier.
    tick(x, y, cls) {
      const t = fs * 0.3;
      out.push(`<line class="${cls}" x1="${X(x - t)}" y1="${Y(y - t)}" x2="${X(x + t)}" y2="${Y(y + t)}" stroke-width="${r1(sw * 1.4)}" stroke-linecap="round"/>`);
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
    // sub : seconde ligne (la profondeur du creux), au-dessus ou en dessous de la mention.
    pastille(x, y, key, toX, toY, { label = 'gueule de loup', anchor = 'start', sub = null, subAbove = false } = {}) {
      const r = fs * 1.05;
      c.line(x, y, toX, toY, 'sk-fm-leader', sw * 1.2);
      out.push(`<g class="sk-fm" data-act="fishmouth" data-val="${key}" role="button" tabindex="0" aria-label="Développé de la gueule de loup ${key}">`
        + `<circle cx="${X(x)}" cy="${Y(y)}" r="${r1(r * 1.9)}" class="sk-fm-hit"/>`
        + `<circle cx="${X(x)}" cy="${Y(y)}" r="${r1(r)}" class="sk-fm-dot" stroke-width="${r1(sw)}"/>`
        + `<text x="${X(x)}" y="${Y(y - fs * 0.33)}" font-size="${r1(fs * 0.85)}" text-anchor="middle" class="sk-fm-text">GL</text></g>`);
      const dx = anchor === 'start' ? r + fs * 0.3 : -(r + fs * 0.3);
      c.text(x + dx, y - fs * 0.25, label, { cls: 'sk-fm-label', anchor, size: fs * 0.72 });
      if (sub) c.text(x + dx, y + (subAbove ? fs * 0.7 : -fs * 1.2), sub, { cls: 'sk-fm-key', anchor, size: fs * 0.85 });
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


/**
 * Taille de texte de référence (fs, en mm du dessin) pour qu'elle paraisse la même
 * sur tous les croquis, à l'écran d'un téléphone tenu en portrait : environ 14 px.
 * Le croquis occupe 335 px de large et au plus 585 px de haut (72 % de l'écran) ;
 * ses marges sont comptées en fs (mx en largeur, my en hauteur).
 *   largeur : fs × 335 ÷ (w + mx × fs) = px  →  fs = px × w ÷ (335 − px × mx)
 *   hauteur : fs × 585 ÷ (h + my × fs) = px  →  fs = px × h ÷ (585 − px × my)
 * Le dessin est réduit par la plus contraignante des deux : on garde la plus grande.
 */
export function fitFs({ w, h = 0, mx = 0, my = 0, px = 14 }) {
  const byW = (px * w) / Math.max(60, 335 - px * mx);
  const byH = (px * h) / Math.max(60, 585 - px * my);
  return Math.max(byW, byH, 1);
}

/** Cote au dixième, sans « ,0 » inutile : 10 ; 429,9 ; 60,3. */
export function fmt1(x) {
  return fmtNumber(Math.round(x * 10) / 10);
}

/** Coordonnées arrondies au dixième : texte SVG plus court, sans perte visible. */
export function r1(x) {
  return Math.round(x * 10) / 10;
}
