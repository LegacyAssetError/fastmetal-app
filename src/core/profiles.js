// Bibliothèque de profils : identifiants, recherche, contrôle du fichier.
//
// Code pur : les fonctions reçoivent les données de la bibliothèque
// (le contenu de data/profiles.json déjà lu) et ne lisent aucun fichier.
//
// Schéma du fichier : docs/DONNEES_PROFILS.md.

import { profileWeight, DENSITY } from './weights.js';

/**
 * Familles reconnues, dans l'ordre d'affichage. Les cotes attendues pour
 * chacune sont décrites dans src/core/weights.js (profileWeight).
 */
export const FAMILIES = Object.freeze([
  'flat_bar',
  'square_bar',
  'round_bar',
  'round_tube',
  'square_tube',
  'rect_tube',
  'precision_square_tube',
  'precision_rect_tube',
  'angle',
  'upn',
  'ipe',
  'hea',
]);

// Format des identifiants : famille_cotes, cotes séparées par « x »,
// point décimal. Ex. precision_square_tube_20x20x1.5, round_tube_26.9x2.
const ID_PATTERN = /^[a-z_]+_\d+(\.\d+)?(x\d+(\.\d+)?)*$/;

/**
 * Identifiant stable d'un profil, construit à partir de sa famille et de ses cotes.
 * Règle (DECISIONS.md, 20/11/2026) : un identifiant publié ne change plus et
 * n'est jamais réutilisé pour un autre profil.
 *   plat, cotes b × t            → flat_bar_40x5
 *   carré plein a                → square_bar_12
 *   rond plein d                 → round_bar_12
 *   tube rond d × t              → round_tube_26.9x2
 *   tube carré b × b × t         → square_tube_40x40x2 (les deux côtés écrits)
 *   tube rect b × h × t          → rect_tube_60x40x3
 *   cornière a × b × t           → angle_40x40x4 (les rayons n'y figurent pas)
 *   UPN, IPE, HEA                → upn_100, ipe_120, hea_140 (désignation commerciale)
 */
export function profileId(family, dims) {
  const parts = idDimensions(family, dims);
  return `${family}_${parts.join('x')}`;
}

function idDimensions(family, d) {
  switch (family) {
    case 'flat_bar': return [d.b, d.t];
    case 'square_bar': return [d.a];
    case 'round_bar': return [d.d];
    case 'round_tube': return [d.d, d.t];
    case 'square_tube':
    case 'precision_square_tube': return [d.b, d.b, d.t];
    case 'rect_tube':
    case 'precision_rect_tube': return [d.b, d.h, d.t];
    case 'angle': return [d.a, d.b ?? d.a, d.t];
    case 'upn':
    case 'ipe':
    case 'hea': return [d.n];
    default:
      throw new RangeError(`Famille de profil inconnue : « ${family} ».`);
  }
}

/**
 * Périmètre extérieur de la section en mm, compté à angles vifs.
 * Sert à la surface à peindre ou thermolaquer (v0.2).
 *   plat           2(b + t)
 *   carré plein    4a
 *   rond, tube rond π d
 *   tube carré/rect 2(b + h)  (les angles arrondis sont ignorés : la valeur est
 *                              un peu trop forte, du côté prudent pour la peinture)
 *   cornière       2(a + b)   (faces extérieures a + b, faces intérieures
 *                              (a − t) + (b − t), et les deux bouts d'aile t)
 *   UPN, IPE, HEA  2h + 4b − 2tw (contour à angles vifs, congés ignorés)
 * Géométrie simple, sans norme.
 */
export function outerPerimeter(family, d) {
  switch (family) {
    case 'flat_bar': return 2 * (d.b + d.t);
    case 'square_bar': return 4 * d.a;
    case 'round_bar':
    case 'round_tube': return Math.PI * d.d;
    case 'square_tube':
    case 'precision_square_tube': return 4 * d.b;
    case 'rect_tube':
    case 'precision_rect_tube': return 2 * (d.b + d.h);
    case 'angle': return 2 * (d.a + (d.b ?? d.a));
    case 'upn':
    case 'ipe':
    case 'hea': return 2 * d.h + 4 * d.b - 2 * d.tw;
    default:
      throw new RangeError(`Famille de profil inconnue : « ${family} ».`);
  }
}

/**
 * Retrouve un profil par son identifiant. Lève une erreur en français si
 * l'identifiant n'existe pas dans la bibliothèque.
 */
export function getProfile(library, id) {
  const profile = library.profiles.find((p) => p.id === id);
  if (!profile) {
    throw new RangeError(`Profil inconnu : « ${id} ».`);
  }
  return profile;
}

/** Liste des profils d'une famille, dans l'ordre du fichier. */
export function listByFamily(library, family) {
  if (!FAMILIES.includes(family)) {
    throw new RangeError(`Famille de profil inconnue : « ${family} ».`);
  }
  return library.profiles.filter((p) => p.family === family);
}

// Écart relatif toléré entre le poids du fichier et le poids recalculé.
// Le fichier est généré par le même calcul : seul un écart d'arrondi machine
// est admis. Tout écart réel signale un fichier édité à la main ou périmé.
const WEIGHT_EPSILON = 1e-9;

function isPositiveNumber(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function sameValue(a, b) {
  return Math.abs(a - b) <= WEIGHT_EPSILON * Math.abs(b);
}

/**
 * Contrôle complet du fichier de bibliothèque. Renvoie la liste des erreurs
 * trouvées (messages en français) ; une liste vide veut dire que le fichier est sain.
 * Vérifie : structure, identifiants uniques et cohérents avec les cotes,
 * famille connue, poids et aire égaux au calcul de weights.js, périmètre,
 * longueurs de barres, libellé, norme, champs de prix (vides ou valides).
 */
export function validateLibrary(library) {
  const errors = [];
  if (!library || typeof library !== 'object') {
    return ['Bibliothèque de profils absente ou illisible.'];
  }
  if (typeof library.version !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(library.version)) {
    errors.push('Version de la bibliothèque absente ou mal formée (attendu AAAA-MM-JJ).');
  }
  if (!library.density || library.density.steel !== DENSITY.steel) {
    errors.push(`Masse volumique de l'acier absente ou différente de ${DENSITY.steel}.`);
  }
  if (!Array.isArray(library.profiles) || library.profiles.length === 0) {
    errors.push('La bibliothèque ne contient aucun profil.');
    return errors;
  }

  const seen = new Set();
  for (const [index, p] of library.profiles.entries()) {
    const where = `Profil n° ${index + 1} (${p?.id ?? 'sans identifiant'})`;
    if (!p || typeof p !== 'object') {
      errors.push(`${where} : entrée illisible.`);
      continue;
    }
    if (typeof p.id !== 'string' || !ID_PATTERN.test(p.id)) {
      errors.push(`${where} : identifiant mal formé.`);
    } else if (seen.has(p.id)) {
      errors.push(`${where} : identifiant en double.`);
    }
    seen.add(p.id);

    if (!FAMILIES.includes(p.family)) {
      errors.push(`${where} : famille inconnue « ${p.family} ».`);
      continue;
    }

    let expected;
    try {
      if (p.id !== profileId(p.family, p.dims)) {
        errors.push(`${where} : l'identifiant ne correspond pas aux cotes (attendu ${profileId(p.family, p.dims)}).`);
      }
      expected = profileWeight(p.family, p.dims, DENSITY.steel);
    } catch (e) {
      errors.push(`${where} : cotes invalides (${e.message})`);
      continue;
    }
    if (!isPositiveNumber(p.kgPerM) || !sameValue(p.kgPerM, expected.kgPerM)) {
      errors.push(`${where} : poids ${p.kgPerM} kg/m différent du calcul (${expected.kgPerM}).`);
    }
    if (!isPositiveNumber(p.areaMm2) || !sameValue(p.areaMm2, expected.areaMm2)) {
      errors.push(`${where} : aire ${p.areaMm2} mm² différente du calcul (${expected.areaMm2}).`);
    }
    if (!isPositiveNumber(p.perimeterMm) || !sameValue(p.perimeterMm, outerPerimeter(p.family, p.dims))) {
      errors.push(`${where} : périmètre absent ou différent du calcul.`);
    }
    if (!Array.isArray(p.stockLengthsMm) || p.stockLengthsMm.length === 0
        || !p.stockLengthsMm.every((l) => Number.isInteger(l) && l > 0)) {
      errors.push(`${where} : longueurs de barre absentes ou invalides.`);
    }
    if (typeof p.label?.fr !== 'string' || p.label.fr.trim() === '') {
      errors.push(`${where} : libellé français absent.`);
    }
    if (typeof p.material !== 'string' || p.material === '') {
      errors.push(`${where} : nuance d'acier absente.`);
    }
    if (typeof p.norm !== 'string' || p.norm === '') {
      errors.push(`${where} : norme absente.`);
    }
    // Champs de prix : vides (null) tant que les coefficients ne sont pas
    // recalculés (session 6), sinon un coefficient positif et une fiabilité de 1 à 3.
    if (p.priceCoef !== null && !isPositiveNumber(p.priceCoef)) {
      errors.push(`${where} : coefficient de prix invalide.`);
    }
    if (p.priceReliability !== null && ![1, 2, 3].includes(p.priceReliability)) {
      errors.push(`${where} : indice de fiabilité du prix invalide (attendu 1, 2, 3 ou vide).`);
    }
  }
  return errors;
}
