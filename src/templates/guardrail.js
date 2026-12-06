// Gabarit « garde-corps droit modulaire » : cotes saisies → pièces, géométrie, contrôles.
//
// Code pur, sans écran ni réseau. Spécification : docs/GABARIT_GARDE_CORPS.md.
// Contrat de sortie : docs/ARCHITECTURE.md (« Un gabarit », « Une pièce à débiter »,
// « Un contrôle indicatif »).
//
// Deux familles de calcul partagent la même ossature (poteaux, main courante, platines) :
//   - remplissage « barreaux » : le modèle bâtiment (règles du 21/11/2026) ;
//   - remplissage « lisses »   : le modèle industriel et « Créer soi-même »
//     (main courante, sous-lisses, plinthe, coudes ; valeurs du 05/12/2026).
// Les contrôles dépendent de l'usage (bâtiment ou industriel), pas de la forme.
// Ce sont des aides indicatives : chaque message finit par « à vérifier »,
// jamais par « conforme » (règle 6 de CLAUDE.md). Pas de calcul de structure.
//
// Toutes les cotes sont en mm. Les cotes des profils (diamètre, largeur,
// épaisseur) sont lues dans la bibliothèque de profils (data/profiles.json).

import { getProfile } from '../core/profiles.js';
import { maxPartLength, DEFAULT_CUTTING_SETTINGS } from '../core/cutting.js';

/** Erreur de saisie, avec un code pour l'écran et un message en français. */
export class GuardrailError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'GuardrailError';
    this.code = code;
  }
}

export const MODELS = Object.freeze(['industrial', 'building', 'custom']);
export const USES = Object.freeze(['industrial', 'building']);
export const CORNERS = Object.freeze(['elbow', 'fishmouth']);

// Pièce la plus longue qu'une barre de 6 m peut donner (6000 − 5 − 3 = 5992).
const MAX_PIECE_MM = maxPartLength(6000, DEFAULT_CUTTING_SETTINGS);
const MAX_LENGTH_MM = 30000;
const EPS = 1e-6;

/**
 * Valeurs de départ par modèle. L'utilisateur peut toutes les changer.
 * Industriel : atelier de Fred (05/12/2026). Bâtiment : règles provisoires du 21/11/2026.
 */
export const DEFAULTS = Object.freeze({
  industrial: Object.freeze({
    use: 'industrial',
    heightMm: 1100,
    maxSpacingMm: 1500,
    postProfileId: 'round_tube_60.3x3',     // poteaux et main courante, « 2 pouces »
    subRailProfileId: 'round_bar_20',       // null : pas de sous-lisse
    plinthProfileId: 'flat_bar_150x5',      // null : pas de plinthe
    plinthFloorGapMm: 10,
    maxRailGapMm: 500,                      // vide au-delà duquel on ajoute une sous-lisse
    corner: 'elbow',
    elbowRadiusMm: 76,                      // coude 3D Ø60,3, à vérifier sur la fiche fournisseur
    plateProfileId: 'flat_bar_100x8',
    plateLengthMm: 100,
    quantity: 1,
  }),
  building: Object.freeze({
    use: 'building',
    heightMm: 1000,
    maxSpacingMm: 1500,
    postProfileId: 'precision_square_tube_40x40x2',
    railProfileId: 'precision_rect_tube_40x20x2', // main courante et lisse basse, posées à plat
    balusterProfileId: 'square_bar_14',
    maxGapMm: 110,
    bottomGapMm: 50,                        // hauteur sous lisse basse
    plateProfileId: 'flat_bar_100x8',
    plateLengthMm: 100,
    quantity: 1,
  }),
});
// « Créer soi-même » part de l'ossature industrielle ; l'usage se choisit à part.
const CUSTOM_DEFAULTS = DEFAULTS.industrial;

/** Champs de l'écran de saisie (contrat « Un gabarit » de ARCHITECTURE.md). */
export const FIELDS = Object.freeze([
  { key: 'lengthMm', label: 'Longueur totale', unit: 'mm', required: true },
  { key: 'heightMm', label: 'Hauteur finie', unit: 'mm' },
  { key: 'maxSpacingMm', label: 'Entraxe maxi des poteaux', unit: 'mm' },
  { key: 'quantity', label: "Nombre d'ouvrages identiques", unit: '' },
]);

/**
 * Calcule un garde-corps.
 * @param {object} params  { model, lengthMm, ...réglages } ; les réglages absents prennent la valeur du modèle
 * @param {object} library bibliothèque de profils (data/profiles.json)
 * @returns {{ model, use, params, parts, bought, geometry, checks }}
 */
export function computeGuardrail(params, library) {
  const model = params?.model ?? 'industrial';
  if (!MODELS.includes(model)) throw new GuardrailError('invalid_model', `Modèle inconnu : « ${model} ».`);
  const base = model === 'building' ? DEFAULTS.building : model === 'custom' ? CUSTOM_DEFAULTS : DEFAULTS.industrial;
  const p = { ...base, ...stripUndefined(params), model };
  if (model === 'building') p.use = 'building';
  if (!USES.includes(p.use)) throw new GuardrailError('invalid_use', `Usage inconnu : « ${p.use} ».`);
  checkCommon(p);
  const result = model === 'building' ? computeBalusters(p, library) : computeRails(p, library);
  // Chaque pièce doit tenir dans une barre de 6 m et avoir une longueur : une hauteur
  // tapée avec un zéro de trop ne doit pas aller jusqu'au débit.
  for (const part of result.parts) {
    if (!(part.lengthMm > 0)) throw new GuardrailError('part_too_short', `${part.mark} (${part.label}) : longueur nulle ou négative, la longueur totale est trop petite.`);
    if (part.lengthMm > MAX_PIECE_MM) throw new GuardrailError('part_too_long', `${part.mark} (${part.label}) : ${fmt(part.lengthMm)} mm, plus long qu'une barre de 6 m. Vérifie la hauteur (en mm).`);
  }
  // Plusieurs ouvrages identiques : quantités multipliées, débit sur l'ensemble.
  for (const part of [...result.parts, ...result.bought]) part.qty *= p.quantity;
  return { model, use: p.use, params: p, ...result };
}

// ---------------------------------------------------------------------------
// Contrôle des saisies communes

function stripUndefined(o) {
  return Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined));
}

function positive(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function checkCommon(p) {
  if (!positive(p.lengthMm)) throw new GuardrailError('invalid_length', `Longueur invalide : « ${p.lengthMm} ».`);
  if (p.lengthMm > MAX_LENGTH_MM) {
    throw new GuardrailError('length_too_long', `Longueur de ${p.lengthMm} mm : plus de 30 m, vérifie la saisie (en mm, pas en m).`);
  }
  if (!positive(p.heightMm)) throw new GuardrailError('invalid_height', `Hauteur invalide : « ${p.heightMm} ».`);
  if (!positive(p.maxSpacingMm)) throw new GuardrailError('invalid_spacing', `Entraxe maxi invalide : « ${p.maxSpacingMm} ».`);
  if (!(Number.isInteger(p.quantity) && p.quantity > 0)) {
    throw new GuardrailError('invalid_quantity', `Nombre d'ouvrages : saisis un nombre entier, 1 ou plus (« ${p.quantity ?? ''} » ne convient pas).`);
  }
  // Au-delà, presque toujours une cote tapée dans le mauvais champ (et un calcul de plusieurs secondes).
  if (p.quantity > 200) throw new GuardrailError('invalid_quantity', `${p.quantity} ouvrages identiques : plus de 200, vérifie la saisie.`);
  if (!positive(p.plateLengthMm)) throw new GuardrailError('invalid_plate', `Platine invalide : « ${p.plateLengthMm} ».`);
}

function profile(library, id, families, role) {
  let prof;
  try {
    prof = getProfile(library, id);
  } catch {
    throw new GuardrailError('unknown_profile', `${role} : profil inconnu « ${id} ».`);
  }
  if (!families.includes(prof.family)) {
    throw new GuardrailError('wrong_profile', `${role} : le profil ${prof.label.fr} ne convient pas ici.`);
  }
  return prof;
}

// Arrondis au mm. « up » et « down » tolèrent les restes de calcul flottant.
const up = (x) => Math.ceil(x - EPS);
const down = (x) => Math.floor(x + EPS);

// ---------------------------------------------------------------------------
// Poteaux et main courante (communs)

/**
 * Poteaux répartis régulièrement, faces extérieures au nu des bouts :
 *   T = ⌈L ÷ e⌉ travées, N = T + 1 poteaux, entraxe réel E = (L − p) ÷ T
 * (p largeur ou diamètre du poteau). L ≤ e donne 2 poteaux.
 */
function layoutPosts(L, e, p) {
  if (!(L > 2 * p)) {
    throw new GuardrailError('length_too_short', `Longueur de ${L} mm : trop courte pour deux poteaux de ${p} mm.`);
  }
  if (!(e > p)) throw new GuardrailError('invalid_spacing', "Entraxe maxi plus petit que la largeur d'un poteau.");
  const T = Math.ceil(L / e - EPS);
  const E = (L - p) / T;
  const axes = Array.from({ length: T + 1 }, (_, i) => p / 2 + i * E);
  return { spans: T, posts: T + 1, spacingMm: E, postAxesMm: axes };
}

/**
 * Main courante posée entre x0 et x1 (cotes sur l'axe). Au-delà d'une barre
 * (5992 mm), elle est coupée en k tronçons aboutés sur l'axe d'un poteau,
 * les travées étant réparties au plus égal entre tronçons (règles du 21/11/2026).
 * Chaque tronçon est arrondi au mm ; le dernier prend le reste, pour que la somme
 * tombe juste.
 */
function splitHandrail(T, E, p, x0, x1) {
  const total = Math.round(x1 - x0);
  for (let k = Math.max(1, Math.ceil(total / MAX_PIECE_MM - EPS)); k <= T; k++) {
    const base = Math.floor(T / k);
    const extra = T % k;
    const lens = [];
    const joints = [];
    let acc = 0;
    let bays = 0;
    let from = x0;
    for (let i = 0; i < k; i++) {
      bays += base + (i < extra ? 1 : 0);
      const to = i === k - 1 ? x1 : p / 2 + bays * E;
      const len = i === k - 1 ? total - acc : Math.round(to - from);
      lens.push(len);
      acc += len;
      if (i < k - 1) joints.push(to);
      from = to;
    }
    if (lens.every((x) => x <= MAX_PIECE_MM)) return { lengthsMm: lens, jointsMm: joints, startMm: x0, endMm: x1 };
  }
  throw new GuardrailError('handrail_split', "Entraxe trop grand : la main courante ne peut pas s'abouter sur un poteau.");
}

// Repères MC1, MC2… : un numéro par longueur différente, de la plus longue à la plus courte.
function handrailParts(rail, profileId, what) {
  const byLength = new Map();
  for (const len of rail.lengthsMm) byLength.set(len, (byLength.get(len) ?? 0) + 1);
  const label = (rail.lengthsMm.length > 1 ? 'Main courante, tronçon' : 'Main courante') + what;
  return [...byLength]
    .sort((a, b) => b[0] - a[0])
    .map(([len, qty], i) => piece(`MC${i + 1}`, label, profileId, len, qty));
}

function piece(mark, label, profileId, lengthMm, qty) {
  return { mark, label, profileId, lengthMm, qty, cutStart: { type: 'straight' }, cutEnd: { type: 'straight' } };
}

function plateParts(p, library, posts) {
  const plate = profile(library, p.plateProfileId, ['flat_bar'], 'Platine');
  return {
    plate,
    part: piece('PL1', `Platine ${p.plateLengthMm}×${plate.dims.b}×${plate.dims.t}`, plate.id, p.plateLengthMm, posts),
  };
}

// ---------------------------------------------------------------------------
// Remplissage « barreaux » : modèle bâtiment (GABARIT_GARDE_CORPS.md, règles du 21/11/2026)

/**
 * Symboles : p largeur du poteau, hmc et hlb hauteurs de la main courante et de la
 * lisse basse (tube rect posé à plat), s hauteur sous lisse, b largeur du barreau,
 * g vide maxi, tpl épaisseur de platine.
 *   Lt = ⌊E − p⌋                         longueur libre entre poteaux (lisse basse)
 *   n  = ⌈(Lt − g) ÷ (b + g)⌉            barreaux par travée
 *   v  = (Lt − n b) ÷ (n + 1)            vide réel, ≤ g
 *   x_k = k v + (k − 1) b                traçage depuis le nu du poteau
 *   Lb = H − hmc − s − hlb               barreau
 *   Lp = H − hmc − tpl                   poteau, coiffé par la main courante
 * Exemple 4000 × 1000 : P1 972 × 4, MC1 4000, LB1 1280 × 3, B1 910 × 30, PL1 100 × 4.
 */
function computeBalusters(p, library) {
  const post = profile(library, p.postProfileId, ['square_tube', 'precision_square_tube'], 'Poteau');
  const rail = profile(library, p.railProfileId, ['rect_tube', 'precision_rect_tube'], 'Main courante');
  const bal = profile(library, p.balusterProfileId, ['square_bar', 'round_bar'], 'Barreau');
  const { plate, part: platePart } = plateParts(p, library, 0);
  const pw = post.dims.b;
  const hmc = rail.dims.h;
  const hlb = rail.dims.h;
  const b = bal.family === 'round_bar' ? bal.dims.d : bal.dims.a;
  const tpl = plate.dims.t;
  if (!positive(p.maxGapMm)) throw new GuardrailError('invalid_gap', `Vide maxi invalide : « ${p.maxGapMm} ».`);
  if (!(p.bottomGapMm >= 0)) throw new GuardrailError('invalid_gap', `Hauteur sous lisse invalide : « ${p.bottomGapMm} ».`);

  const L = p.lengthMm;
  const H = p.heightMm;
  const layout = layoutPosts(L, p.maxSpacingMm, pw);
  const Lt = down(layout.spacingMm - pw);
  // Cotes de coupe au mm, comme le reste (une hauteur saisie au dixième ne passe pas à la scie).
  const Lb = Math.round(H - hmc - p.bottomGapMm - hlb);
  if (Lb < 100) throw new GuardrailError('baluster_too_short', `Barreaux de ${Lb} mm : hauteur trop faible.`);
  const n = Math.max(0, Math.ceil((Lt - p.maxGapMm) / (b + p.maxGapMm) - EPS));
  const gap = (Lt - n * b) / (n + 1);
  const marksMm = Array.from({ length: n }, (_, i) => Math.round((i + 1) * gap + i * b));
  const Lp = Math.round(H - hmc - tpl);
  const handrail = splitHandrail(layout.spans, layout.spacingMm, pw, 0, L);

  platePart.qty = layout.posts;
  const parts = [
    piece('P1', 'Poteau', post.id, Lp, layout.posts),
    ...handrailParts(handrail, rail.id, ''),
    piece('LB1', 'Lisse basse', rail.id, Lt, layout.spans),
  ];
  if (n > 0) parts.push(piece('B1', 'Barreau', bal.id, Lb, n * layout.spans));
  parts.push(platePart);

  const checks = [];
  if (H < 1000) checks.push(check('height_low', 'NF P01-012', `Hauteur de ${H} mm, sous 1000 mm : à vérifier`));
  if (gap > 110 + EPS) {
    checks.push(check('gap_too_wide', 'NF P01-012', `Vide entre barreaux de ${fmt(gap)} mm, au-dessus de 110 mm : à vérifier`));
  }
  if (p.bottomGapMm > 110) {
    checks.push(check('bottom_gap_too_wide', 'NF P01-012', `Vide sous lisse de ${p.bottomGapMm} mm, au-dessus de 110 mm : à vérifier`));
  }
  checks.push(check('climbable_zone', 'NF P01-012', `Lisse basse à ${p.bottomGapMm} mm du sol : zone non escaladable à vérifier (révision 2024)`));
  railJointCheck(checks, handrail);
  plateCheck(checks, p.plateLengthMm, pw, L);

  return {
    parts,
    bought: [],
    fishmouths: [],
    geometry: {
      fill: 'balusters',
      lengthMm: L,
      heightMm: H,
      ...layout,
      handrail: { ...handrail, heightMm: hmc, widthMm: pw },
      post: { widthMm: pw, lengthMm: Lp },
      bottomRail: { bottomMm: p.bottomGapMm, heightMm: hlb, lengthMm: Lt },
      balusters: { perSpan: n, widthMm: b, gapMm: gap, lengthMm: Lb, marksMm },
      plate: { lengthMm: p.plateLengthMm, thicknessMm: tpl },
    },
    checks,
  };
}

// ---------------------------------------------------------------------------
// Remplissage « lisses » : modèle industriel et « Créer soi-même »

/**
 * Symboles : D diamètre du tube (poteaux et main courante), d diamètre de la
 * sous-lisse, R rayon du coude (à l'axe), hp hauteur de la plinthe, j jeu sous
 * plinthe, tpl épaisseur de platine, E entraxe réel.
 *   dessous de main courante = H − D ; dessus de plinthe = j + hp (0 sans plinthe)
 *   vide = (libre − n d) ÷ (n + 1) ; n sous-lisses, une de plus tant que vide > vide maxi
 *   poteau intermédiaire (gueule de loup jusqu'à l'axe) : Lp = H − tpl − D/2, au mm supérieur
 *   poteau d'extrémité sous coude :                       H − D/2 − R − tpl, au mm le plus proche
 *   main courante : L avec gueules de loup ; L − D − 2R entre deux coudes
 *   sous-lisse : rond plein coupé droit E − D, au mm inférieur (la face plate bute au milieu
 *                du poteau) ; tube en gueule de loup E − 2 √((D/2)² − (d/2)²), cote à la pointe,
 *                au mm supérieur
 *   plinthe : E − D, au mm inférieur
 * Exemple 4000 × 1100 (défauts) : P1 1062 × 2, P2 986 × 2, MC1 3788, SL1 1252 × 3,
 * PT1 1252 × 3, PL1 100 × 4, coudes × 2. Géométrie, pas de norme.
 */
function computeRails(p, library) {
  const post = profile(library, p.postProfileId, ['round_tube'], 'Poteau et main courante');
  const sub = p.subRailProfileId == null ? null : profile(library, p.subRailProfileId, ['round_bar', 'round_tube'], 'Sous-lisse');
  const plinth = p.plinthProfileId == null ? null : profile(library, p.plinthProfileId, ['flat_bar'], 'Plinthe');
  const { plate, part: platePart } = plateParts(p, library, 0);
  if (!CORNERS.includes(p.corner)) throw new GuardrailError('invalid_corner', `Angle inconnu : « ${p.corner} ».`);
  if (!positive(p.maxRailGapMm)) throw new GuardrailError('invalid_gap', `Vide maxi invalide : « ${p.maxRailGapMm} ».`);
  if (plinth && !(p.plinthFloorGapMm >= 0)) {
    throw new GuardrailError('invalid_gap', `Jeu sous plinthe invalide : « ${p.plinthFloorGapMm} ».`);
  }

  const L = p.lengthMm;
  const H = p.heightMm;
  const D = post.dims.d;
  const tpl = plate.dims.t;
  const elbow = p.corner === 'elbow';
  const R = p.elbowRadiusMm;
  if (elbow && !(positive(R) && R > D / 2)) {
    throw new GuardrailError('invalid_elbow', `Rayon de coude de ${R} mm : il doit dépasser ${fmt(D / 2)} mm (rayon du tube).`);
  }
  const layout = layoutPosts(L, p.maxSpacingMm, D);
  const E = layout.spacingMm;
  if (elbow && R > E) throw new GuardrailError('invalid_elbow', "Rayon du coude plus grand que l'entraxe des poteaux.");

  const top = H - D;
  const bottom = plinth ? p.plinthFloorGapMm + plinth.dims.b : 0;
  const d = sub ? sub.dims.d : 0;
  if (top - bottom - d < 50) {
    throw new GuardrailError('height_too_low', `Hauteur de ${H} mm : trop faible pour loger la plinthe et la sous-lisse.`);
  }
  let n = 0;
  if (sub) {
    n = 1;
    while ((top - bottom - n * d) / (n + 1) > p.maxRailGapMm + EPS) n++;
  }
  const gap = (top - bottom - n * d) / (n + 1);
  const subAxesMm = Array.from({ length: n }, (_, i) => bottom + (i + 1) * gap + i * d + d / 2);

  const Lp = up(H - tpl - D / 2);
  const LpEnd = elbow ? Math.round(H - D / 2 - R - tpl) : Lp;
  if (LpEnd < 100) throw new GuardrailError('height_too_low', `Poteau d'extrémité de ${LpEnd} mm : hauteur trop faible pour ce coude.`);
  const handrail = splitHandrail(layout.spans, E, D, elbow ? D / 2 + R : 0, elbow ? L - D / 2 - R : L);

  const parts = [];
  if (elbow) {
    if (layout.posts > 2) parts.push(piece('P1', 'Poteau intermédiaire, gueule de loup en tête', post.id, Lp, layout.posts - 2));
    parts.push(piece(layout.posts > 2 ? 'P2' : 'P1', "Poteau d'extrémité, coupe droite sous le coude", post.id, LpEnd, 2));
  } else {
    parts.push(piece('P1', 'Poteau, gueule de loup en tête', post.id, Lp, layout.posts));
  }
  parts.push(...handrailParts(handrail, post.id, elbow ? ', entre coudes' : ', gueules de loup sur les poteaux'));
  let subLength = null;
  if (sub) {
    const solid = sub.family === 'round_bar';
    // Rond plein coupé droit : sa face plate bute sur le poteau à D/2 de l'axe (au milieu
    // du bout) : E − D, au mm inférieur. Tube en gueule de loup : les pointes enveloppent
    // le poteau jusqu'à √((D/2)² − (d/2)²) de l'axe, cote à la pointe, au mm supérieur.
    subLength = solid ? down(E - D) : up(E - 2 * Math.sqrt((D / 2) ** 2 - (d / 2) ** 2));
    parts.push(piece('SL1', solid ? 'Sous-lisse, coupe droite' : 'Sous-lisse, gueule de loup aux 2 bouts', sub.id, subLength, n * layout.spans));
  }
  let plinthLength = null;
  if (plinth) {
    plinthLength = down(E - D);
    parts.push(piece('PT1', 'Plinthe', plinth.id, plinthLength, layout.spans));
  }
  platePart.qty = layout.posts;
  parts.push(platePart);

  const bought = elbow
    ? [{ mark: 'CD1', key: `elbow90_${D}_${R}`, label: `Coude à souder 90°, Ø${fmt(D)}, rayon ${fmt(R)}`, spec: { angleDeg: 90, diameterMm: D, radiusMm: R }, qty: 2 }]
    : [];

  const checks = [];
  if (p.use === 'industrial') {
    if (H < 1100) checks.push(check('height_low', 'ISO 14122-3', `Hauteur de ${H} mm, sous 1100 mm : à vérifier`));
    if (gap > 500 + EPS) checks.push(check('gap_too_wide', 'ISO 14122-3', `Vide de ${fmt(gap)} mm entre lisses, au-dessus de 500 mm : à vérifier`));
    if (!plinth) checks.push(check('plinth_missing', 'ISO 14122-3', 'Pas de plinthe : à vérifier (100 mm au moins en industriel)'));
    else {
      if (plinth.dims.b < 100) checks.push(check('plinth_low', 'ISO 14122-3', `Plinthe de ${plinth.dims.b} mm, sous 100 mm : à vérifier`));
      if (p.plinthFloorGapMm > 10) checks.push(check('plinth_gap', 'ISO 14122-3', `Jeu sous plinthe de ${p.plinthFloorGapMm} mm, au-dessus de 10 mm : à vérifier`));
    }
    if (E > 1500 + EPS) checks.push(check('spacing_wide', 'ISO 14122-3', `Entraxe réel de ${fmt(E)} mm, au-dessus de 1500 mm : à vérifier`));
    checks.push(check('norm_from_memory', 'ISO 14122-3', 'Seuils ISO 14122-3 repris de mémoire : à relire sur le texte'));
  } else {
    if (H < 1000) checks.push(check('height_low', 'NF P01-012', `Hauteur de ${H} mm, sous 1000 mm : à vérifier`));
    if (gap > 110 + EPS) checks.push(check('gap_too_wide', 'NF P01-012', `Vide de ${fmt(gap)} mm, au-dessus de 110 mm : à vérifier`));
    if (n > 0 || plinth) checks.push(check('climbable_zone', 'NF P01-012', 'Lisse horizontale : zone non escaladable à vérifier'));
  }
  if (elbow) checks.push(check('elbow_radius', null, `Rayon du coude de ${fmt(R)} mm : à vérifier sur la fiche du fournisseur`));
  railJointCheck(checks, handrail);
  plateCheck(checks, p.plateLengthMm, D, L);

  // Gueules de loup à tracer : tube rond qui bute sur un tube rond (src/core/fishmouth.js).
  // Pointes devant et derrière (hors du plan du garde-corps), creux dans le plan.
  const fishmouths = [];
  if (!elbow || layout.posts > 2) {
    fishmouths.push({ mark: 'P1', where: 'en tête', on: 'main courante', branchDiameterMm: D, mainDiameterMm: D, endsPerPiece: 1, cutLengthMm: Lp, valleys: 'côté travées' });
  }
  if (sub && sub.family === 'round_tube') {
    fishmouths.push({ mark: 'SL1', where: 'aux 2 bouts', on: 'poteau', branchDiameterMm: d, mainDiameterMm: D, endsPerPiece: 2, cutLengthMm: subLength, valleys: 'dessus et dessous' });
  }

  return {
    parts,
    bought,
    fishmouths,
    geometry: {
      fill: 'rails',
      lengthMm: L,
      heightMm: H,
      ...layout,
      tubeDiameterMm: D,
      corner: p.corner,
      elbowRadiusMm: elbow ? R : null,
      handrail,
      post: { lengthMm: Lp, endLengthMm: LpEnd },
      subRails: sub ? { count: n, diameterMm: d, axesMm: subAxesMm, lengthMm: subLength } : null,
      plinth: plinth ? { bottomMm: p.plinthFloorGapMm, heightMm: plinth.dims.b, lengthMm: plinthLength } : null,
      gapMm: gap,
      clearSpaceMm: { bottomMm: bottom, topMm: top },
      plate: { lengthMm: p.plateLengthMm, thicknessMm: tpl },
    },
    checks,
  };
}

// ---------------------------------------------------------------------------
// Contrôles et messages communs

// Rappels : messages toujours présents, qui ne signalent pas un écart de la saisie
// (seuils à relire, cote fournisseur à confirmer, simple information). Les autres
// contrôles sont des alertes : la saisie dépasse un seuil.
const NOTE_CODES = new Set(['norm_from_memory', 'elbow_radius', 'plate_overhang', 'handrail_joints', 'climbable_zone']);

function check(code, norm, message) {
  return { code, norm, message, level: NOTE_CODES.has(code) ? 'note' : 'alert' };
}

function railJointCheck(checks, handrail) {
  const k = handrail.lengthsMm.length;
  if (k > 1) checks.push(check('handrail_joints', null, `Main courante en ${k} tronçons aboutés sur poteau : à vérifier`));
}

function plateCheck(checks, plateLength, postWidth, L) {
  const over = (plateLength - postWidth) / 2;
  if (over > EPS) {
    checks.push(check('plate_overhang', null,
      `Platines : débordent de ${fmt(over)} mm à chaque bout, emprise au sol ${fmt(L + 2 * over)} mm : à vérifier`));
  }
}

// Nombre à la française pour les messages, sans dépendre de la langue du téléphone :
// 1313.2 → « 1 313,2 » ; 30 → « 30 » ; 19.85 → « 19,85 ».
function fmt(x) {
  const r = Math.round(x * 100) / 100;
  const [int, dec] = Math.abs(r).toString().split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (r < 0 ? '−' : '') + grouped + (dec ? ',' + dec : '');
}
