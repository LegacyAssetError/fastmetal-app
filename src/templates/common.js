// Outils communs aux gabarits (cadre, portillon, porte) : erreurs, pièces,
// contrôles, lecture des profils, arrondis, cadre soudé et remplissage.
//
// Code pur. Les règles de montage sont provisoires et décrites dans
// docs/GABARITS_MENUISERIE.md : à corriger en atelier.

import { getProfile } from '../core/profiles.js';
import { maxPartLength, DEFAULT_CUTTING_SETTINGS } from '../core/cutting.js';

/** Erreur de saisie d'un gabarit, avec un code et un message en français. */
export class TemplateError extends Error {
  constructor(code, message, field = null) {
    super(message);
    this.name = 'TemplateError';
    this.code = code;
    this.field = field;
  }
}

export const EPS = 1e-6;
export const MAX_PIECE_MM = maxPartLength(6000, DEFAULT_CUTTING_SETTINGS);
/** Ouvrages identiques au plus : au-delà, c'est presque toujours une faute de frappe (une cote tapée dans le mauvais champ). */
export const MAX_QUANTITY = 200;

/** Contrôle commun du nombre d'ouvrages identiques. */
export function checkQuantity(q) {
  if (!(Number.isInteger(q) && q > 0)) throw new TemplateError('invalid_quantity', `Nombre d'ouvrages : saisis un nombre entier, 1 ou plus (« ${q ?? ''} » ne convient pas).`, 'quantity');
  if (q > MAX_QUANTITY) throw new TemplateError('invalid_quantity', `${q} ouvrages identiques : plus de ${MAX_QUANTITY}, vérifie la saisie.`, 'quantity');
}
export const STEEL_DENSITY = 7.85; // kg/dm³ (DONNEES_PROFILS.md)

export const up = (x) => Math.ceil(x - EPS);
export const down = (x) => Math.floor(x + EPS);
export const positive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function piece(mark, label, profileId, lengthMm, qty, note = null) {
  const p = { mark, label, profileId, lengthMm, qty, cutStart: { type: 'straight' }, cutEnd: { type: 'straight' } };
  if (note) p.note = note;
  return p;
}

/** Contrôle indicatif. level : 'alert' (seuil dépassé) ou 'note' (rappel). Jamais « conforme ». */
export function check(code, norm, message, level = 'alert') {
  return { code, norm, message, level };
}

export function requirePositive(value, field, label) {
  // Message qui dit quoi faire, pas seulement ce qui ne va pas.
  if (!positive(value)) throw new TemplateError(`invalid_${field}`, value == null ? `Saisis : ${label.toLowerCase()} en mm.` : `${label} : saisis une cote en mm, plus grande que 0 (« ${value} » ne convient pas).`, field);
}

export function profile(library, id, families, role, field = null) {
  let prof;
  try {
    prof = getProfile(library, id);
  } catch {
    throw new TemplateError('unknown_profile', `${role} : profil inconnu « ${id} ».`, field);
  }
  if (!families.includes(prof.family)) {
    throw new TemplateError('wrong_profile', `${role} : le profil ${prof.label.fr} ne convient pas ici.`, field);
  }
  return prof;
}

/** Largeur vue en élévation d'un profil (face avant). */
export function faceWidth(prof) {
  const d = prof.dims;
  if (prof.family === 'round_tube' || prof.family === 'round_bar') return d.d;
  if (prof.family === 'square_bar') return d.a;
  if (prof.family === 'angle') return d.a;
  return d.b;
}

/** Tôle : poids = largeur × hauteur × épaisseur × 7,85 kg/dm³. */
export function sheet(mark, label, widthMm, heightMm, thicknessMm, qty) {
  const kgEach = (widthMm * heightMm * thicknessMm * STEEL_DENSITY) / 1e6;
  return { mark, label, widthMm, heightMm, thicknessMm, qty, kgEach, kg: kgEach * qty };
}

/** Nombre à la française pour les messages, sans dépendre de la langue du téléphone. */
export function fmt(x) {
  const r = Math.round(x * 10) / 10;
  const [int, dec] = Math.abs(r).toString().split('.');
  return (r < 0 ? '−' : '') + int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (dec ? ',' + dec : '');
}

export const JOINTS = Object.freeze(['miter', 'stilesThrough', 'railsThrough']);
export const JOINT_LABEL = {
  miter: 'onglets à 45°',
  stilesThrough: 'montants filants',
  railsThrough: 'traverses filantes',
};

/**
 * Cadre soudé rectangulaire, cotes extérieures W × H, profil de face w.
 * Assemblage :
 *   - miter         : montants = H, traverses = W, coupés d'onglet (cote à la pointe) ;
 *   - stilesThrough : montants = H, traverses = W − 2w entre montants ;
 *   - railsThrough  : traverses = W, montants = H − 2w entre traverses.
 * nRails traverses intermédiaires et nStiles montants intermédiaires, répartis
 * pour des ouvertures égales. Montants intermédiaires = H − 2w ; traverses
 * intermédiaires coupées entre montants : (W − 2w − nStiles × w) ÷ (nStiles + 1).
 * Géométrie simple, pas de norme.
 * @returns {{ members, openings, cuts }} membres (rectangles), ouvertures, longueurs de coupe
 */
export function weldedFrame({ W, H, w, joint, nRails = 0, nStiles = 0 }) {
  if (!JOINTS.includes(joint)) throw new TemplateError('invalid_joint', `Assemblage inconnu : « ${joint} ».`);
  if (!(Number.isInteger(nRails) && nRails >= 0 && Number.isInteger(nStiles) && nStiles >= 0)) {
    throw new TemplateError('invalid_division', 'Nombre de traverses ou de montants intermédiaires invalide.');
  }
  const innerW = W - 2 * w;
  const innerH = H - 2 * w;
  const colW = (innerW - nStiles * w) / (nStiles + 1);
  const rowH = (innerH - nRails * w) / (nRails + 1);
  if (!(colW >= 20 && rowH >= 20)) {
    throw new TemplateError('frame_too_small', `Cadre de ${fmt(W)} × ${fmt(H)} mm : trop petit pour ce profil et ces divisions.`);
  }
  const stile = joint === 'railsThrough' ? H - 2 * w : H;
  const rail = joint === 'stilesThrough' ? W - 2 * w : W;
  const members = [];
  // Montants et traverses extérieurs (x depuis la gauche, y depuis le bas).
  const sy = joint === 'railsThrough' ? w : 0;
  members.push({ role: 'stile', x: 0, y: sy, w, h: stile }, { role: 'stile', x: W - w, y: sy, w, h: stile });
  const rx = joint === 'stilesThrough' ? w : 0;
  members.push({ role: 'rail', x: rx, y: 0, w: rail, h: w }, { role: 'rail', x: rx, y: H - w, w: rail, h: w });
  const stileXs = [];
  for (let k = 1; k <= nStiles; k++) {
    const x = w + k * colW + (k - 1) * w;
    stileXs.push(x);
    members.push({ role: 'midStile', x, y: w, w, h: innerH });
  }
  const colX = [w, ...stileXs.map((x) => x + w)];
  const railYs = [];
  for (let k = 1; k <= nRails; k++) {
    const y = w + k * rowH + (k - 1) * w;
    railYs.push(y);
    for (const x of colX) members.push({ role: 'midRail', x, y, w: colW, h: w });
  }
  const rowY = [w, ...railYs.map((y) => y + w)];
  const openings = [];
  for (const y of rowY) for (const x of colX) openings.push({ x, y, w: colW, h: rowH });
  return {
    members,
    openings,
    columnWidthMm: colW,
    rowHeightMm: rowH,
    railYsMm: railYs,
    stileXsMm: stileXs,
    cuts: {
      stile: { lengthMm: stile, qty: 2 },
      rail: { lengthMm: rail, qty: 2 },
      midStile: nStiles ? { lengthMm: innerH, qty: nStiles } : null,
      midRail: nRails ? { lengthMm: colW, qty: nRails * (nStiles + 1) } : null,
    },
  };
}

/**
 * Barreaux verticaux dans une ouverture de largeur ow : même vide partout, jamais plus que g.
 *   n = ⌈(ow − g) ÷ (b + g)⌉ ; v = (ow − n b) ÷ (n + 1) ; x_k = k v + (k − 1) b
 * Même règle que le garde-corps bâtiment (GABARIT_GARDE_CORPS.md).
 */
export function balusterLayout(ow, b, g) {
  const n = Math.max(0, Math.ceil((ow - g) / (b + g) - EPS));
  const gap = (ow - n * b) / (n + 1);
  const xs = Array.from({ length: n }, (_, i) => (i + 1) * gap + i * b);
  return { count: n, gapMm: gap, xsMm: xs };
}

/** Lignes de pièces groupées par longueur : repères M1, M2… de la plus longue à la plus courte. */
export function groupByLength(prefix, label, profileId, items, note = null) {
  const byLen = new Map();
  for (const { lengthMm, qty } of items) byLen.set(lengthMm, (byLen.get(lengthMm) ?? 0) + qty);
  return [...byLen]
    .sort((a, b) => b[0] - a[0])
    .map(([len, qty], i) => piece(`${prefix}${i + 1}`, label, profileId, len, qty, note));
}

/** Contrôle commun : chaque pièce doit tenir dans une barre de 6 m. */
export function checkPieceLengths(parts) {
  for (const p of parts) {
    if (p.lengthMm > MAX_PIECE_MM) {
      throw new TemplateError('part_too_long', `${p.mark} (${p.label}) : ${fmt(p.lengthMm)} mm, plus long qu'une barre de 6 m.`);
    }
    if (!(p.lengthMm > 0)) throw new TemplateError('part_too_short', `${p.mark} (${p.label}) : longueur nulle, cotes trop petites.`);
  }
}
