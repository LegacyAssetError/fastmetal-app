// Développé d'une gueule de loup, à tracer au mètre sur le tube.
//
// Code pur. Cas traité : un tube rond (le piquage, Ø d) vient buter sur un tube
// ou un rond plein (le support, Ø D), axes concourants et perpendiculaires :
// poteau sous la main courante, sous-lisse entre deux poteaux.
//
// Méthode d'atelier : on trace sur l'extérieur du piquage, puis on coupe en
// suivant le support (comme une scie cloche du Ø du support). La pièce porte
// alors sur toute son épaisseur. C'est la règle qui donne les longueurs de coupe
// « à la pointe » du gabarit garde-corps (GABARIT_GARDE_CORPS.md) :
//   pointes à √(R² − r²) de l'axe du support, soit sur l'axe à diamètres égaux.
//
// Formule (R = D ÷ 2, r = d ÷ 2, φ angle autour du piquage compté depuis une pointe) :
//   profondeur sous la ligne des pointes  p(φ) = √(R² − r² cos² φ) − √(R² − r²)
//   p = 0 aux pointes (φ = 0° et 180°), maxi R − √(R² − r²) aux creux (90° et 270°).
// Le tour du piquage, π d, est partagé en N divisions égales : 16, ou 8 sur un petit
// tube (repères à moins de 8 mm, trop serrés pour tracer vite au mètre) :
// repère n à n × π d ÷ N le long de la bande, profondeur p(n × 360° ÷ N).
// Géométrie pure, aucune norme.

export class FishmouthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'FishmouthError';
    this.code = code;
  }
}

/** 16 repères, ou 8 quand ils tomberaient à moins de 8 mm l'un de l'autre. */
export function autoDivisions(d) {
  return (Math.PI * d) / 16 >= 8 ? 16 : 8;
}

/** Arrondi au demi-millimètre : ce qu'on lit sur un mètre. */
export const halfMm = (x) => Math.round(x * 2) / 2;

/**
 * @param {object} p
 * @param {number} p.branchDiameterMm Ø extérieur du tube à couper (piquage)
 * @param {number} p.mainDiameterMm   Ø extérieur du tube ou du rond d'appui (support)
 * @param {number} [p.divisions]      nombre de repères sur le tour, multiple de 4 ;
 *                                     par défaut 16, ou 8 si les repères tombent à moins de 8 mm
 * @returns {{ branchDiameterMm, mainDiameterMm, divisions, circumferenceMm, stepMm,
 *   depthMaxMm, tipFromAxisMm, points: { n, positionMm, depthMm, kind }[] }}
 *   points de 0 à N (le dernier ferme le tour sur le premier) ; kind : 'tip' (pointe),
 *   'valley' (creux) ou null.
 */
export function fishmouth({ branchDiameterMm, mainDiameterMm, divisions = autoDivisions(branchDiameterMm) }) {
  const d = branchDiameterMm;
  const D = mainDiameterMm;
  const ok = (x) => typeof x === 'number' && Number.isFinite(x) && x > 0;
  if (!ok(d) || !ok(D)) throw new FishmouthError('invalid_diameter', 'Diamètres invalides.');
  if (d > D + 1e-9) {
    throw new FishmouthError('branch_too_big', `Tube de Ø${d} sur Ø${D} : le tube coupé est plus gros que son appui, pas de gueule de loup simple.`);
  }
  if (!(Number.isInteger(divisions) && divisions >= 4 && divisions % 4 === 0)) {
    throw new FishmouthError('invalid_divisions', 'Le nombre de divisions doit être un multiple de 4.');
  }
  const R = D / 2;
  const r = d / 2;
  const tip = Math.sqrt(Math.max(0, R * R - r * r));
  const circumferenceMm = Math.PI * d;
  const stepMm = circumferenceMm / divisions;
  const points = [];
  for (let n = 0; n <= divisions; n++) {
    const phi = (2 * Math.PI * n) / divisions;
    const c = Math.cos(phi);
    const depth = Math.sqrt(Math.max(0, R * R - r * r * c * c)) - tip;
    const q = n % (divisions / 2);
    const kind = q === 0 ? 'tip' : q === divisions / 4 ? 'valley' : null;
    points.push({ n: n % divisions, positionMm: n * stepMm, depthMm: Math.max(0, depth), kind });
  }
  return {
    branchDiameterMm: d,
    mainDiameterMm: D,
    divisions,
    circumferenceMm,
    stepMm,
    depthMaxMm: R - tip,
    tipFromAxisMm: tip,
    points,
  };
}

/** Profondeurs du premier quart (repères 0 à N ÷ 4) : le reste du tour les répète en miroir. */
export function quarterDepths(fm) {
  return fm.points.slice(0, fm.divisions / 4 + 1).map((p) => p.depthMm);
}
