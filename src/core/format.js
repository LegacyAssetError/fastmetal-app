// Affichage à la française, sans dépendre de la langue du téléphone.
// Code pur, utilisé par l'interface et par le croquis.
// 1234.5 → « 1 234,5 » ; les milliers sont séparés par une espace fine insécable.

const THIN = ' ';

/**
 * Nombre à la française.
 * @param {number} x
 * @param {number} [decimals] nombre de décimales fixé ; absent : jusqu'à 2, sans zéros inutiles
 */
export function fmtNumber(x, decimals) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return '—';
  let text;
  if (decimals === undefined) {
    const r = Math.round(x * 100) / 100;
    text = Math.abs(r).toString();
  } else {
    text = Math.abs(x).toFixed(decimals);
  }
  const negative = x < 0 && Number(text) !== 0;
  const [int, dec] = text.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, THIN);
  return (negative ? '−' : '') + grouped + (dec ? ',' + dec : '');
}

/** Longueur en mm : « 1 062 mm ». */
export function fmtMm(x, decimals) {
  return `${fmtNumber(x, decimals)} mm`;
}

/** Poids en kg, toujours avec 1 décimale : « 138,7 kg ». */
export function fmtKg(x) {
  return `${fmtNumber(x, 1)} kg`;
}

/** Pourcentage entier : « 34 % ». */
export function fmtPct(x) {
  return `${fmtNumber(x, 0)}${THIN}%`;
}

/** Montant en euros, toujours 2 décimales : « 1 234,50 € ». */
export function fmtEur(x) {
  return `${fmtNumber(x, 2)}${THIN}€`;
}

/** Échappe un texte pour l'insérer dans du HTML. */
export function esc(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Coupes d'une barre en une ligne, les pièces identiques qui se suivent regroupées :
 * [B1 1120, B1 1120, D-B1 340] → « B1 1 120 ×2 · D-B1 340 ».
 */
export function cutsLine(cuts, sep = ' · ') {
  const groups = [];
  for (const c of cuts) {
    const last = groups[groups.length - 1];
    if (last && last.mark === c.mark && last.lengthMm === c.lengthMm) last.n += 1;
    else groups.push({ mark: c.mark, lengthMm: c.lengthMm, n: 1 });
  }
  return groups.map((g) => `${g.mark} ${fmtNumber(g.lengthMm)}${g.n > 1 ? ` ×${g.n}` : ''}`).join(sep);
}
