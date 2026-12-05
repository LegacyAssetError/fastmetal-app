// Calcul des poids linéaires des profils acier.
//
// Règle du projet : le poids vient toujours du calcul à partir des dimensions
// et de la norme, jamais d'un catalogue fournisseur (voir docs/DONNEES_PROFILS.md).
//
// Unités : dimensions en mm, aires en mm², masse volumique en kg/dm³,
// poids linéaire en kg/m.
//
// Formule générale :
//   poids (kg/m) = aire (mm²) × masse volumique (kg/dm³) / 1000
// (1 m de profil = aire × 1000 mm de long = aire × 10⁻³ dm³ par mm² ; d'où le / 1000.)

/** Masses volumiques en kg/dm³. Acier S235/S275/S355 : 7,85. Inox 304/316 : 7,90 (v1.0). */
export const DENSITY = Object.freeze({
  steel: 7.85,
  stainless: 7.9,
});

// ---------------------------------------------------------------------------
// Contrôles des cotes saisies
// ---------------------------------------------------------------------------

function assertPositive(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`Cote invalide : ${name} doit être un nombre strictement positif (reçu : ${value}).`);
  }
}

// ---------------------------------------------------------------------------
// Aires de section (mm²)
// ---------------------------------------------------------------------------

/**
 * Plat a × e (largeur × épaisseur).
 * Formule : A = a × e.
 * Norme de référence pour les dimensions : EN 10058 (plats laminés à chaud).
 * Les arrondis d'arêtes sont négligés, comme dans les tableaux de la norme.
 */
export function flatBarArea(width, thickness) {
  assertPositive(width, 'la largeur');
  assertPositive(thickness, "l'épaisseur");
  return width * thickness;
}

/**
 * Carré plein de côté a.
 * Formule : A = a².
 * Norme de référence : EN 10059 (carrés laminés à chaud).
 */
export function squareBarArea(side) {
  assertPositive(side, 'le côté');
  return side * side;
}

/**
 * Rond plein de diamètre D.
 * Formule : A = π × D² / 4.
 * Norme de référence : EN 10060 (ronds laminés à chaud).
 */
export function roundBarArea(diameter) {
  assertPositive(diameter, 'le diamètre');
  return (Math.PI * diameter * diameter) / 4;
}

/**
 * Tube rond de diamètre extérieur D et d'épaisseur t.
 * Formule : A = π × (D − t) × t
 * (c'est exactement π/4 × (D² − (D − 2t)²), écrit plus simplement).
 * Norme : EN 10219-2 (formé à froid) et EN 10210-2 (fini à chaud), même formule.
 */
export function roundTubeArea(diameter, thickness) {
  assertPositive(diameter, 'le diamètre');
  assertPositive(thickness, "l'épaisseur");
  if (2 * thickness >= diameter) {
    throw new RangeError(`Tube rond ${diameter}×${thickness} impossible : l'épaisseur doit être inférieure à la moitié du diamètre.`);
  }
  return Math.PI * (diameter - thickness) * thickness;
}

/**
 * Rayon extérieur d'angle ro d'un tube de CONSTRUCTION carré ou rectangulaire
 * formé à froid. Règle EN 10219-2 (valeur utilisée pour calculer les
 * caractéristiques de section) :
 *   ro = 2 t     si t ≤ 6 mm
 *   ro = 2,5 t   si 6 < t ≤ 10 mm
 *   ro = 3 t     si t > 10 mm
 * Le rayon intérieur vaut ri = ro − t.
 */
export function coldFormedOuterRadius(thickness) {
  assertPositive(thickness, "l'épaisseur");
  if (thickness <= 6) return 2 * thickness;
  if (thickness <= 10) return 2.5 * thickness;
  return 3 * thickness;
}

/**
 * Rayon extérieur d'angle ro d'un tube de PRÉCISION (serrurerie, EN 10305-5).
 *   ro = 0,5 t   si t ≤ 2,5 mm (angle intérieur vif : ri = 0)
 *   ro = 1,75 t  si t > 2,5 mm (ri = ro − t = 0,75 t)
 * Source : règle retrouvée dans les tableaux de poids des fabricants et négoces
 * de tubes de précision (Marcegaglia, Klöckner, REKAG) : elle reproduit leurs
 * valeurs à 0,1 % près de 10×10×1,5 à 40×40×4. Le texte de l'EN 10305-5 n'a pas
 * pu être consulté (norme payante, refondue en 2024 dans l'EN 10305-3).
 */
export function precisionTubeOuterRadius(thickness) {
  assertPositive(thickness, "l'épaisseur");
  return thickness <= 2.5 ? 0.5 * thickness : 1.75 * thickness;
}

/**
 * Aire commune aux deux familles de tubes carrés et rectangulaires :
 *   A = 2t(B + H − 2t) − (4 − π)(ro² − ri²)
 * Le premier terme est la section à angles vifs, le second retire la matière
 * qui manque dans les quatre angles arrondis. ri ne descend pas sous 0.
 */
function hollowRectArea(width, height, thickness, ro) {
  const ri = Math.max(ro - thickness, 0);
  if (2 * thickness >= Math.min(width, height) || 2 * ro > Math.min(width, height)) {
    throw new RangeError(`Tube ${width}×${height}×${thickness} impossible : l'épaisseur est trop forte pour ces dimensions.`);
  }
  return 2 * thickness * (width + height - 2 * thickness) - (4 - Math.PI) * (ro * ro - ri * ri);
}

/**
 * Tube de CONSTRUCTION carré ou rectangulaire B × H × t (EN 10219), toutes
 * épaisseurs. Pour un tube carré, B = H. Rayons : coldFormedOuterRadius.
 */
export function rectTubeArea(width, height, thickness) {
  assertPositive(width, 'la largeur');
  assertPositive(height, 'la hauteur');
  assertPositive(thickness, "l'épaisseur");
  return hollowRectArea(width, height, thickness, coldFormedOuterRadius(thickness));
}

/**
 * Tube de PRÉCISION (serrurerie) carré ou rectangulaire B × H × t (EN 10305-5).
 * Pour un tube carré, B = H. Rayons : precisionTubeOuterRadius.
 * À cote égale, il pèse plus lourd que le tube de construction
 * (20×20×2 : 1,124 kg/m contre 1,050), car ses angles sont plus vifs.
 * Décision du 20/11/2026 (docs/DECISIONS.md) : deux familles distinctes.
 */
export function precisionRectTubeArea(width, height, thickness) {
  assertPositive(width, 'la largeur');
  assertPositive(height, 'la hauteur');
  assertPositive(thickness, "l'épaisseur");
  return hollowRectArea(width, height, thickness, precisionTubeOuterRadius(thickness));
}

/**
 * Cornière à ailes égales ou inégales a × b × t, avec rayon de congé r1
 * (à la racine) et rayon d'extrémité d'aile r2.
 * Formule (méthode de calcul des tableaux EN 10056-1) :
 *   A = t(a + b − t) + (1 − π/4)(r1² − 2 r2²)
 * Le congé r1 ajoute de la matière, les deux arrondis r2 en bout d'aile en retirent.
 * r1 et r2 ne se devinent pas : ils viennent du tableau EN 10056-1 pour
 * chaque cornière (pour la plupart, r2 = r1 / 2).
 */
export function angleArea(legA, legB, thickness, rootRadius, toeRadius) {
  assertPositive(legA, "l'aile a");
  assertPositive(legB, "l'aile b");
  assertPositive(thickness, "l'épaisseur");
  if (typeof rootRadius !== 'number' || rootRadius < 0 || typeof toeRadius !== 'number' || toeRadius < 0) {
    throw new RangeError('Cornière : les rayons r1 et r2 (tableau EN 10056-1) sont obligatoires et positifs.');
  }
  if (thickness >= Math.min(legA, legB)) {
    throw new RangeError(`Cornière ${legA}×${legB}×${thickness} impossible : l'épaisseur dépasse une aile.`);
  }
  return thickness * (legA + legB - thickness) + (1 - Math.PI / 4) * (rootRadius ** 2 - 2 * toeRadius ** 2);
}

/**
 * Profilé en U à ailes inclinées (UPN), h × b, âme tw, aile tf, congé r1, arrondi d'aile r2.
 * Formule (EN 10365, tableaux de la norme) :
 *   A = h tw + 2 (b − tw)(tf − p tw / 2) + (1 − π/4)(r1² − r2²) × 2
 * L'épaisseur d'aile tf est mesurée à b/2 du dos (h ≤ 300) ; la face intérieure
 * de l'aile est inclinée de p = 8 % : l'aile moyenne vaut tf − p tw / 2.
 * Au-delà de h = 300, pente 5 % et tf mesurée au milieu de l'aile : aile moyenne = tf.
 * Les deux congés r1 ajoutent de la matière, les deux arrondis r2 en retirent.
 */
export function upnArea(h, b, tw, tf, r1, r2) {
  for (const [v, n] of [[h, 'la hauteur'], [b, "l'aile"], [tw, "l'âme"], [tf, "l'épaisseur d'aile"]]) assertPositive(v, n);
  if (typeof r1 !== 'number' || r1 < 0 || typeof r2 !== 'number' || r2 < 0) {
    throw new RangeError('UPN : les rayons r1 et r2 (tableau EN 10365) sont obligatoires et positifs.');
  }
  const meanFlange = h <= 300 ? tf - (0.08 * tw) / 2 : tf;
  return h * tw + 2 * (b - tw) * meanFlange + 2 * (1 - Math.PI / 4) * (r1 ** 2 - r2 ** 2);
}

/**
 * Poutrelle en I ou H à ailes parallèles (IPE, HEA), h × b, âme tw, aile tf, congé r.
 * Formule (EN 10365) : A = 2 b tf + (h − 2 tf) tw + (4 − π) r²
 * (quatre congés de rayon r entre âme et ailes).
 */
export function iBeamArea(h, b, tw, tf, r) {
  for (const [v, n] of [[h, 'la hauteur'], [b, "l'aile"], [tw, "l'âme"], [tf, "l'épaisseur d'aile"]]) assertPositive(v, n);
  if (typeof r !== 'number' || r < 0) throw new RangeError('Poutrelle : le rayon de congé r (tableau EN 10365) est obligatoire.');
  if (2 * tf >= h) throw new RangeError(`Poutrelle ${h}×${b} impossible : les ailes dépassent la hauteur.`);
  return 2 * b * tf + (h - 2 * tf) * tw + (4 - Math.PI) * r ** 2;
}

// ---------------------------------------------------------------------------
// Passage de l'aire au poids
// ---------------------------------------------------------------------------

/**
 * Poids linéaire en kg/m à partir de l'aire en mm².
 * Formule : kg/m = A (mm²) × ρ (kg/dm³) / 1000. Acier par défaut (7,85).
 */
export function kgPerMeter(areaMm2, density = DENSITY.steel) {
  assertPositive(areaMm2, "l'aire");
  assertPositive(density, 'la masse volumique');
  return (areaMm2 * density) / 1000;
}

// ---------------------------------------------------------------------------
// Point d'entrée unique par famille (utilisé par tools/ et l'interface)
// ---------------------------------------------------------------------------

/**
 * Familles reconnues et cotes attendues (noms des champs de `dims`) :
 *   flat_bar     { b, t }            plat largeur × épaisseur
 *   square_bar   { a }               carré plein
 *   round_bar    { d }               rond plein
 *   round_tube   { d, t }            tube rond
 *   square_tube            { b, t }     tube carré de construction (EN 10219)
 *   rect_tube              { b, h, t }  tube rectangulaire de construction (EN 10219)
 *   precision_square_tube  { b, t }     tube carré de précision, serrurerie (EN 10305-5)
 *   precision_rect_tube    { b, h, t }  tube rectangulaire de précision, serrurerie (EN 10305-5)
 *   angle        { a, b, t, r1, r2 } cornière (b = a si égale)
 *   upn          { n, h, b, tw, tf, r1, r2 }  U à ailes inclinées (n : désignation, UPN 100)
 *   ipe, hea     { n, h, b, tw, tf, r }       poutrelles I et H (n : désignation, HEA 140)
 */
const AREA_BY_FAMILY = {
  flat_bar: (d) => flatBarArea(d.b, d.t),
  square_bar: (d) => squareBarArea(d.a),
  round_bar: (d) => roundBarArea(d.d),
  round_tube: (d) => roundTubeArea(d.d, d.t),
  square_tube: (d) => rectTubeArea(d.b, d.b, d.t),
  rect_tube: (d) => rectTubeArea(d.b, d.h, d.t),
  precision_square_tube: (d) => precisionRectTubeArea(d.b, d.b, d.t),
  precision_rect_tube: (d) => precisionRectTubeArea(d.b, d.h, d.t),
  angle: (d) => angleArea(d.a, d.b ?? d.a, d.t, d.r1, d.r2),
  upn: (d) => upnArea(d.h, d.b, d.tw, d.tf, d.r1, d.r2),
  ipe: (d) => iBeamArea(d.h, d.b, d.tw, d.tf, d.r),
  hea: (d) => iBeamArea(d.h, d.b, d.tw, d.tf, d.r),
};

/**
 * Calcule l'aire et le poids linéaire d'un profil.
 * Exemple : profileWeight('square_tube', { b: 40, t: 2 })
 *   → { areaMm2: 293.7…, kgPerM: 2.305… }
 */
export function profileWeight(family, dims, density = DENSITY.steel) {
  const areaFn = AREA_BY_FAMILY[family];
  if (!areaFn) {
    throw new RangeError(`Famille de profil inconnue : « ${family} ».`);
  }
  if (!dims || typeof dims !== 'object') {
    throw new RangeError('Les cotes du profil sont manquantes.');
  }
  const areaMm2 = areaFn(dims);
  return { areaMm2, kgPerM: kgPerMeter(areaMm2, density) };
}
