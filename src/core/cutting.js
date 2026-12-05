// Optimisation de barres (débit) : combien de barres acheter et comment les couper.
//
// Code pur : la même entrée donne toujours le même plan de coupe, sur tous les
// téléphones (DECISIONS.md, 21/11/2026). Aucun tirage au hasard, aucun tri qui
// dépende de la langue du système.
//
// Spécification : docs/OPTIMISATION_DEBIT.md. Contrat de sortie : docs/ARCHITECTURE.md.
// v0.1 : coupes droites seulement, une seule longueur de barre par calcul.
//
// Modèle de consommation (DECISIONS.md, 21/11/2026) :
//   - chaque barre perd l'affranchissement T au début ;
//   - chaque pièce consomme sa cote + un trait de scie k, même la dernière ;
//   - chute de la barre = L − T − Σ (cote + k).
// Exemple de la spécification : 1 pièce de 1000 sur 6000 → chute 6000 − 5 − 1003 = 4992.
// Géométrie simple, pas de norme.

/** Réglages par défaut (OPTIMISATION_DEBIT.md). Modifiables par l'utilisateur. */
export const DEFAULT_CUTTING_SETTINGS = Object.freeze({
  kerfMm: 3,          // trait de scie
  trimMm: 5,          // affranchissement en début de barre
  usableOffcutMm: 300, // seuil de chute réutilisable
  wasteAllowancePct: 15, // forfait de chute auquel on compare le débit réel (bilan)
});

/**
 * Façon de répartir la chute quand plusieurs plans demandent le même nombre de barres.
 *   concentrate : regrouper la chute sur le moins de barres possible (par défaut) ;
 *   spread      : l'étaler sur toutes les barres.
 */
export const OFFCUT_STRATEGIES = Object.freeze(['concentrate', 'spread']);

// Tolérance de comparaison des longueurs (mm), pour les cotes à décimales.
const EPS = 1e-6;
// Garde-fou : nombre maximal de passes d'amélioration (jamais atteint en pratique).
const MAX_PASSES = 10000;

/** Erreur de débit, avec un code lisible par l'écran et un message en français. */
export class CuttingError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'CuttingError';
    this.code = code;
    Object.assign(this, details);
  }
}

/**
 * Longueur la plus grande qu'une pièce peut avoir pour tenir dans une barre :
 *   L − T − k  (6000 − 5 − 3 = 5992 mm avec les réglages par défaut).
 */
export function maxPartLength(stockLengthMm, settings = DEFAULT_CUTTING_SETTINGS) {
  return stockLengthMm - settings.trimMm - settings.kerfMm;
}

/**
 * Minimum théorique de barres (borne inférieure). Aucun plan ne peut faire mieux.
 * On prend la plus forte de deux bornes simples :
 *   - ⌈ Σ (cote + k) ÷ (L − T) ⌉ : la longueur consommée ne rentre pas dans moins de barres ;
 *   - le nombre de pièces qui consomment plus de la moitié de L − T : deux d'entre
 *     elles ne tiennent jamais dans la même barre.
 * Si le plan trouvé atteint cette borne, il est optimal.
 */
export function lowerBound(consumedLengths, capacityMm) {
  if (consumedLengths.length === 0) return 0;
  const total = consumedLengths.reduce((s, c) => s + c, 0);
  const byLength = Math.ceil(total / capacityMm - EPS);
  const byHalves = consumedLengths.filter((c) => c > capacityMm / 2 + EPS).length;
  return Math.max(byLength, byHalves);
}

/**
 * Débit d'un profil.
 *
 * @param {object} input
 * @param {string} [input.profileId]   identifiant du profil (repris dans le résultat)
 * @param {number} input.stockLengthMm longueur de barre commerciale (6000 ou 12000)
 * @param {Array}  input.parts         pièces : { mark, lengthMm, qty, cutStart?, cutEnd?, profileId? }
 * @param {object} [input.settings]    { kerfMm, trimMm, usableOffcutMm }
 * @param {string} [input.offcutStrategy] 'concentrate' (par défaut) ou 'spread'
 * @returns le résultat décrit dans ARCHITECTURE.md : barres, borne, chute, taux de chute.
 *
 * Méthode (OPTIMISATION_DEBIT.md) :
 *   1. pièces triées de la plus longue à la plus courte, chacune placée dans la
 *      première barre où elle tient (First Fit Decreasing) ;
 *   2. échanges simples entre barres (déplacer une pièce, échanger deux pièces)
 *      qui regroupent la chute ; quand une barre se vide, elle disparaît ;
 *   3. si la chute doit être étalée, mêmes échanges dans l'autre sens, sans
 *      changer le nombre de barres.
 * Les étapes 2 et 3 jugent un plan par la somme des carrés des chutes :
 * plus elle est grande, plus la chute est regroupée.
 */
export function cutProfile({
  profileId = null,
  stockLengthMm,
  parts,
  settings = DEFAULT_CUTTING_SETTINGS,
  offcutStrategy = 'concentrate',
}) {
  checkSettings(stockLengthMm, settings, offcutStrategy);
  const capacity = stockLengthMm - settings.trimMm;
  const items = expandParts(parts, profileId, stockLengthMm, settings);

  let bars = firstFitDecreasing(items, capacity);
  bars = improve(bars, capacity, +1);
  if (offcutStrategy === 'spread') {
    bars = improve(bars, capacity, -1);
  }

  const outBars = bars
    .map((bar) => {
      const cuts = [...bar.items].sort(compareItems);
      // Recalculée depuis les pièces, pour ne pas cumuler d'arrondis.
      const offcutMm = capacity - cuts.reduce((s, it) => s + it.consumed, 0);
      return {
        cuts: cuts.map((it) => ({ mark: it.mark, lengthMm: it.lengthMm })),
        offcutMm,
        offcutUsable: offcutMm >= settings.usableOffcutMm - EPS,
        sortKey: cuts,
      };
    })
    .sort(compareBars)
    .map(({ sortKey, ...bar }) => bar);

  const usefulMm = items.reduce((s, it) => s + it.lengthMm, 0);
  const purchasedMm = outBars.length * stockLengthMm;
  const bound = lowerBound(items.map((it) => it.consumed), capacity);
  return {
    profileId,
    stockLengthMm,
    barCount: outBars.length,
    lowerBound: bound,
    isOptimal: outBars.length === bound,
    bars: outBars,
    reusableOffcuts: groupReusableOffcuts(outBars),
    usefulMm,
    purchasedMm,
    // Taux de chute en % (DECISIONS.md, 21/11/2026) :
    // (longueur achetée − longueur des pièces) ÷ longueur achetée × 100.
    // Traits de scie, affranchissements et chutes réutilisables comptent comme chute.
    wastePct: purchasedMm === 0 ? 0 : ((purchasedMm - usefulMm) / purchasedMm) * 100,
  };
}

/**
 * Bilan en poids d'un débit (OPTIMISATION_DEBIT.md, « Sorties », point 3).
 *   poids acheté = longueur achetée (m) × kg/m       (barres entières)
 *   poids utile  = longueur des pièces (m) × kg/m    (sans les traits de scie)
 *   chute        = poids acheté − poids utile
 *   forfait      = poids utile × (1 + forfait % ÷ 100)
 *   écart        = forfait − poids acheté
 * Un écart positif veut dire que le forfait aurait fait payer au client plus
 * de matière que l'atelier n'en achète ; négatif, que le devis au forfait
 * aurait été en dessous de la matière réellement achetée.
 * Le kg/m vient de la bibliothèque de profils (calcul normatif, weights.js).
 */
export function cuttingSummary(result, kgPerM, wasteAllowancePct = DEFAULT_CUTTING_SETTINGS.wasteAllowancePct) {
  if (!(typeof kgPerM === 'number' && Number.isFinite(kgPerM) && kgPerM > 0)) {
    throw new CuttingError('invalid_weight', `Poids linéaire invalide : « ${kgPerM} ».`);
  }
  if (!isNonNegative(wasteAllowancePct)) {
    throw new CuttingError('invalid_settings', `Forfait de chute invalide : « ${wasteAllowancePct} ».`);
  }
  const purchasedKg = (result.purchasedMm / 1000) * kgPerM;
  const usefulKg = (result.usefulMm / 1000) * kgPerM;
  const allowanceKg = usefulKg * (1 + wasteAllowancePct / 100);
  return {
    purchasedKg,
    usefulKg,
    wasteKg: purchasedKg - usefulKg,
    wastePct: result.wastePct,
    wasteAllowancePct,
    allowanceKg,
    allowanceGapKg: allowanceKg - purchasedKg,
  };
}

/**
 * Débit dans « Mes chutes » : les pièces d'un profil sont prises dans les bouts
 * que l'utilisateur a sous la main pour ce chantier, au lieu de barres neuves
 * (OPTIMISATION_DEBIT.md, source de la matière ; DECISIONS.md, 21 et 22/11/2026).
 *
 * Une chute suit les mêmes règles qu'une barre neuve : affranchissement T au
 * début, cote + trait de scie k pour chaque pièce. La matière comptée est tout
 * ce qui disparaît du bout :
 *   consommé = T + Σ (cote + k)       (4 platines de 100 : 5 + 4 × 103 = 417 mm)
 *   reste    = longueur du bout − consommé
 *
 * @param {object} input
 * @param {string} [input.profileId]
 * @param {Array}  input.offcuts  bouts disponibles : { lengthMm, qty }
 * @param {Array}  input.parts    pièces, même format que cutProfile
 * @param {object} [input.settings] { kerfMm, trimMm, usableOffcutMm }
 * @returns {{ profileId, bins, unusedOffcuts, unplaced, allPlaced, usefulMm, consumedMm }}
 *
 * Méthode : pièces de la plus longue à la plus courte. Chacune va dans le bout
 * déjà entamé où il reste le moins de place (Best Fit) ; sinon on entame le plus
 * petit bout où elle tient. Les grands bouts restent ainsi pour plus tard. Une pièce qui ne tient nulle part est rendue dans `unplaced` : l'écran
 * dit à l'utilisateur d'ajouter un bout ou de repasser en barre neuve.
 */
export function cutFromOffcuts({ profileId = null, offcuts, parts, settings = DEFAULT_CUTTING_SETTINGS }) {
  checkCutSettings(settings);
  const stock = expandOffcuts(offcuts);
  // Aucune longueur maxi a priori : une pièce trop longue est seulement « non placée ».
  const items = expandParts(parts, profileId, Infinity, settings).sort(compareItems);

  const bins = [];              // bouts entamés : { lengthMm, used, items }
  const free = stock;          // longueurs des bouts libres, du plus court au plus long
  const unplacedItems = [];
  for (const item of items) {
    let best = null;
    for (const bin of bins) {
      const room = bin.lengthMm - bin.used - item.consumed;
      if (room >= -EPS && (best === null || room < best.room - EPS)) best = { bin, room };
    }
    if (best) {
      best.bin.items.push(item);
      best.bin.used += item.consumed;
      continue;
    }
    const k = free.findIndex((len) => len - settings.trimMm - item.consumed >= -EPS);
    if (k === -1) {
      unplacedItems.push(item);
      continue;
    }
    bins.push({ lengthMm: free[k], used: settings.trimMm + item.consumed, items: [item] });
    free.splice(k, 1);
  }

  const outBins = bins
    .map((bin) => {
      const cuts = [...bin.items].sort(compareItems);
      const consumedMm = settings.trimMm + cuts.reduce((s, it) => s + it.consumed, 0);
      const remainingMm = bin.lengthMm - consumedMm;
      return {
        offcutLengthMm: bin.lengthMm,
        cuts: cuts.map((it) => ({ mark: it.mark, lengthMm: it.lengthMm })),
        consumedMm,
        remainingMm,
        remainingUsable: remainingMm >= settings.usableOffcutMm - EPS,
        sortKey: cuts,
      };
    })
    .sort((a, b) => b.offcutLengthMm - a.offcutLengthMm || compareBars({ offcutMm: 0, sortKey: a.sortKey }, { offcutMm: 0, sortKey: b.sortKey }))
    .map(({ sortKey, ...bin }) => bin);

  const unplaced = [];
  for (const it of unplacedItems) {
    const row = unplaced.find((u) => u.mark === it.mark && u.lengthMm === it.lengthMm);
    if (row) row.qty++;
    else unplaced.push({ mark: it.mark, lengthMm: it.lengthMm, qty: 1 });
  }

  return {
    profileId,
    bins: outBins,
    unusedOffcuts: groupLengths(free),
    unplaced,
    allPlaced: unplaced.length === 0,
    usefulMm: items.filter((it) => !unplacedItems.includes(it)).reduce((s, it) => s + it.lengthMm, 0),
    consumedMm: outBins.reduce((s, b) => s + b.consumedMm, 0),
  };
}

/**
 * Bilan en poids d'un débit dans les chutes. Pas de barre achetée : on compte
 * la matière consommée (affranchissements, pièces, traits), au prix normal du kg.
 *   poids consommé = longueur consommée (m) × kg/m
 *   poids utile    = longueur des pièces placées (m) × kg/m
 */
export function offcutSummary(result, kgPerM) {
  if (!(typeof kgPerM === 'number' && Number.isFinite(kgPerM) && kgPerM > 0)) {
    throw new CuttingError('invalid_weight', `Poids linéaire invalide : « ${kgPerM} ».`);
  }
  const consumedKg = (result.consumedMm / 1000) * kgPerM;
  const usefulKg = (result.usefulMm / 1000) * kgPerM;
  return { consumedKg, usefulKg, wasteKg: consumedKg - usefulKg };
}

// Liste des bouts saisis, un élément par bout, du plus court au plus long.
function expandOffcuts(offcuts) {
  if (!Array.isArray(offcuts)) {
    throw new CuttingError('invalid_offcut', 'Liste de chutes absente.');
  }
  const out = [];
  offcuts.forEach((o, line) => {
    if (!(typeof o?.lengthMm === 'number' && Number.isFinite(o.lengthMm) && o.lengthMm > 0)) {
      throw new CuttingError('invalid_offcut', `Chute ligne ${line + 1} : longueur invalide « ${o?.lengthMm} ».`);
    }
    if (!(Number.isInteger(o.qty) && o.qty > 0)) {
      throw new CuttingError('invalid_offcut', `Chute ligne ${line + 1} : nombre invalide « ${o?.qty} ».`);
    }
    for (let n = 0; n < o.qty; n++) out.push(o.lengthMm);
  });
  return out.sort((a, b) => a - b);
}

// [1200, 400, 400] → [{ lengthMm: 1200, count: 1 }, { lengthMm: 400, count: 2 }]
function groupLengths(lengths) {
  const counts = new Map();
  for (const len of lengths) counts.set(len, (counts.get(len) ?? 0) + 1);
  return [...counts].map(([lengthMm, count]) => ({ lengthMm, count })).sort((a, b) => b.lengthMm - a.lengthMm);
}

// Chutes réutilisables (au-dessus du seuil), regroupées par longueur, de la
// plus longue à la plus courte : [{ lengthMm: 1200, count: 2 }, …].
// Elles sont listées pour l'atelier ; elles ne baissent pas le taux de chute.
function groupReusableOffcuts(bars) {
  const counts = new Map();
  for (const bar of bars) {
    if (bar.offcutUsable) counts.set(bar.offcutMm, (counts.get(bar.offcutMm) ?? 0) + 1);
  }
  return [...counts]
    .map(([lengthMm, count]) => ({ lengthMm, count }))
    .sort((a, b) => b.lengthMm - a.lengthMm);
}

// ---------------------------------------------------------------------------
// Contrôle des entrées

function isNonNegative(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function checkSettings(stockLengthMm, settings, offcutStrategy) {
  if (!(typeof stockLengthMm === 'number' && Number.isFinite(stockLengthMm) && stockLengthMm > 0)) {
    throw new CuttingError('invalid_stock_length', `Longueur de barre invalide : « ${stockLengthMm} ».`);
  }
  checkCutSettings(settings);
  if (maxPartLength(stockLengthMm, settings) <= 0) {
    throw new CuttingError(
      'invalid_settings',
      `Trait de scie et affranchissement plus longs que la barre (${stockLengthMm} mm).`,
    );
  }
  if (!OFFCUT_STRATEGIES.includes(offcutStrategy)) {
    throw new CuttingError('invalid_settings', `Répartition de la chute inconnue : « ${offcutStrategy} ».`);
  }
}

function checkCutSettings(settings) {
  for (const key of ['kerfMm', 'trimMm', 'usableOffcutMm']) {
    if (!isNonNegative(settings?.[key])) {
      throw new CuttingError('invalid_settings', `Réglage de débit invalide : ${key} = « ${settings?.[key]} ».`);
    }
  }
}

// Une ligne de la liste de pièces devient autant d'éléments que sa quantité.
function expandParts(parts, profileId, stockLengthMm, settings) {
  if (!Array.isArray(parts)) {
    throw new CuttingError('invalid_part', 'Liste de pièces absente.');
  }
  const max = maxPartLength(stockLengthMm, settings);
  const items = [];
  parts.forEach((part, line) => {
    const where = `Pièce ${part?.mark ?? `ligne ${line + 1}`}`;
    if (typeof part?.mark !== 'string' || part.mark.trim() === '') {
      throw new CuttingError('invalid_part', `${where} : repère absent.`);
    }
    if (profileId !== null && part.profileId !== undefined && part.profileId !== profileId) {
      throw new CuttingError(
        'invalid_part',
        `${where} : profil ${part.profileId}, alors que le débit porte sur ${profileId}.`,
      );
    }
    if (!(typeof part.lengthMm === 'number' && Number.isFinite(part.lengthMm) && part.lengthMm > 0)) {
      throw new CuttingError('invalid_part', `${where} : longueur invalide « ${part.lengthMm} ».`);
    }
    if (!(Number.isInteger(part.qty) && part.qty > 0)) {
      throw new CuttingError('invalid_part', `${where} : quantité invalide « ${part.qty} ».`);
    }
    for (const cut of [part.cutStart, part.cutEnd]) {
      if (cut !== undefined && cut?.type !== 'straight') {
        throw new CuttingError(
          'miter_not_supported',
          `${where} : seules les coupes droites sont gérées pour l'instant (onglets prévus en v0.3).`,
        );
      }
    }
    if (part.lengthMm > max + EPS) {
      throw new CuttingError(
        'part_too_long',
        `${where} (${part.lengthMm} mm) : pièce trop longue, à abouter ? `
          + `Au plus ${max} mm sur une barre de ${stockLengthMm} mm.`,
        { mark: part.mark, lengthMm: part.lengthMm, maxLengthMm: max },
      );
    }
    for (let n = 0; n < part.qty; n++) {
      items.push({
        mark: part.mark,
        lengthMm: part.lengthMm,
        consumed: part.lengthMm + settings.kerfMm,
        line,
      });
    }
  });
  return items;
}

// ---------------------------------------------------------------------------
// Ordres de tri : totaux et indépendants de la langue du téléphone.

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Pièces : de la plus longue à la plus courte, puis par repère, puis par ligne saisie.
function compareItems(a, b) {
  return b.lengthMm - a.lengthMm || compareText(a.mark, b.mark) || a.line - b.line;
}

// Barres : la plus pleine d'abord, puis par contenu, pour un ordre toujours identique.
function compareBars(a, b) {
  const byOffcut = a.offcutMm - b.offcutMm;
  if (Math.abs(byOffcut) > EPS) return byOffcut;
  const n = Math.min(a.sortKey.length, b.sortKey.length);
  for (let i = 0; i < n; i++) {
    const c = compareItems(a.sortKey[i], b.sortKey[i]);
    if (c !== 0) return c;
  }
  return a.sortKey.length - b.sortKey.length;
}

// ---------------------------------------------------------------------------
// Algorithme

// First Fit Decreasing : chaque pièce, de la plus longue à la plus courte,
// va dans la première barre où elle tient, sinon dans une nouvelle barre.
function firstFitDecreasing(items, capacity) {
  const bars = [];
  for (const item of [...items].sort(compareItems)) {
    const bar = bars.find((b) => b.used + item.consumed <= capacity + EPS);
    if (bar) {
      bar.items.push(item);
      bar.used += item.consumed;
    } else {
      bars.push({ items: [item], used: item.consumed });
    }
  }
  return bars;
}

/**
 * Échanges simples entre barres. Un plan est jugé par S = Σ chute².
 * direction +1 : on ne garde que les échanges qui font monter S (chute regroupée,
 * des barres se vident) ; direction −1 : ceux qui font baisser S (chute étalée).
 * Chaque échange retenu améliore S strictement : la recherche s'arrête forcément.
 * Les barres vidées sont retirées ; aucune barre n'est jamais ajoutée.
 */
function improve(inputBars, capacity, direction) {
  const bars = inputBars.map((b) => ({ items: [...b.items], used: b.used }));
  const gain = (oldA, newA, oldB, newB) =>
    direction * (newA * newA + newB * newB - oldA * oldA - oldB * oldB);

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false;
    for (let i = 0; i < bars.length; i++) {
      for (let j = 0; j < bars.length; j++) {
        if (i === j) continue;
        if (moveOrSwap(bars[i], bars[j], capacity, gain)) changed = true;
      }
    }
    // Retirer les barres vidées.
    for (let i = bars.length - 1; i >= 0; i--) {
      if (bars[i].items.length === 0) bars.splice(i, 1);
    }
    if (!changed) break;
  }
  return bars;
}

// Essaie de déplacer une pièce de A vers B, puis d'échanger une pièce de A
// contre une pièce de B. Applique le premier mouvement qui améliore le plan.
function moveOrSwap(a, b, capacity, gain) {
  const offA = capacity - a.used;
  const offB = capacity - b.used;
  for (let p = 0; p < a.items.length; p++) {
    const x = a.items[p].consumed;
    // Déplacement : x passe de A à B.
    if (x <= offB + EPS && gain(offA, offA + x, offB, offB - x) > EPS) {
      b.items.push(a.items[p]);
      a.items.splice(p, 1);
      a.used -= x;
      b.used += x;
      return true;
    }
    // Échange : x (de A) contre y (de B).
    for (let q = 0; q < b.items.length; q++) {
      const y = b.items[q].consumed;
      const d = x - y; // A s'allège de d, B s'alourdit de d
      if (Math.abs(d) <= EPS) continue;
      if (d > offB + EPS || -d > offA + EPS) continue;
      if (gain(offA, offA + d, offB, offB - d) > EPS) {
        const itemA = a.items[p];
        a.items[p] = b.items[q];
        b.items[q] = itemA;
        a.used -= d;
        b.used += d;
        return true;
      }
    }
  }
  return false;
}
