// Prix estimatif d'un chantier : matière, pièces achetées, main-d'œuvre,
// lignes libres, marge, TVA.
//
// Code pur. Spécification : docs/CHIFFRAGE.md. Aucun prix n'est livré avec
// l'appli (règle 4 de CLAUDE.md) : le prix de base au kg, le taux horaire, la
// marge et le prix des pièces achetées viennent des réglages de l'utilisateur.
// Seuls les coefficients relatifs par famille (fer plat = 1) sont livrés, dans
// data/profiles.json.
//
// Calcul (CHIFFRAGE.md) :
//   matière d'un profil = poids compté × prix de base × coefficient de la famille
//     poids compté : barres entières achetées (barre neuve) ou matière consommée (mes chutes) ;
//   tôles             = poids × prix de base × coefficient tôle ;
//   achats            = Σ quantité × prix unitaire saisi ;
//   main-d'œuvre      = Σ heures des ouvrages × taux horaire ;
//   lignes libres     = Σ montants saisis (pose, galvanisation, déplacement…) ;
//   marge             : sur tout, ou sur matière et achats seulement ;
//                       en % (20 → × 1,20) ou en coefficient (1,3 → × 1,30) ;
//   TVA               = HT × taux ; TTC = HT + TVA.
// Chaque montant est arrondi au centime, et la ligne suivante part des valeurs arrondies.

/** Réglages de prix par défaut : rien n'est rempli, sauf ce qui n'est pas un prix. */
export const DEFAULT_PRICE_SETTINGS = Object.freeze({
  basePricePerKg: null,   // € HT par kg de fer plat
  hourlyRate: null,       // € HT de l'heure
  marginMode: 'pct',      // 'pct' (20 %) ou 'coef' (× 1,3)
  margin: null,           // valeur saisie, selon marginMode
  marginOn: 'all',        // 'all' (tout) ou 'material' (matière et achats)
  vatPct: 20,
  sheetCoef: 1,           // coefficient des tôles (sans donnée : 1, à régler)
  coefOverrides: {},      // { famille: coefficient } corrigé par l'utilisateur
  boughtPrices: {},       // { clé de pièce achetée: prix unitaire € HT }
});

// Arrondi au centime, au plus proche (moitié vers le haut en valeur absolue) : toPrecision(12)
// efface les erreurs de virgule flottante (10,075 × 100 = 1007,4999…).
export const cents = (x) => Math.sign(x) * Math.round(Number((Math.abs(x) * 100).toPrecision(12))) / 100;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Famille de prix d'un profil : la cornière inégale a son propre coefficient. */
export function priceFamily(prof) {
  if (prof.family === 'angle' && prof.dims.a !== prof.dims.b) return 'angle_unequal';
  return prof.family;
}

/** Coefficient d'un profil : celui des réglages s'il est corrigé, sinon celui de la bibliothèque. */
export function profileCoef(prof, settings) {
  const o = num(settings.coefOverrides?.[priceFamily(prof)]);
  return o !== null && o > 0 ? o : prof.priceCoef ?? 1;
}

/** Clé de prix d'une pièce achetée (les mêmes pièces d'un ouvrage à l'autre partagent leur prix). */
export const boughtKey = (b) => b.key ?? b.label;

/** Multiplicateur de marge : 20 % → 1,2 ; coefficient 1,3 → 1,3. */
export function marginFactor(settings) {
  const m = num(settings.margin);
  if (m === null) return 1;
  const k = settings.marginMode === 'coef' ? m : 1 + m / 100;
  // Marge hors bornes (coefficient sous 1 ou au-dessus de 5, « 25 » tapé en coefficient,
  // pourcentage négatif) : pas de marge, et le prix est signalé incomplet.
  return k >= 1 && k <= 5 ? k : 1;
}

/** Vrai si la marge saisie est hors bornes (voir marginFactor). */
export function marginOutOfRange(settings) {
  const m = num(settings.margin);
  if (m === null) return false;
  const k = settings.marginMode === 'coef' ? m : 1 + m / 100;
  return !(k >= 1 && k <= 5);
}

/**
 * @param {object} input
 * @param {object} input.project  résultat de computeProject
 * @param {object} input.library  bibliothèque de profils
 * @param {object} [input.settings] réglages de prix (DEFAULT_PRICE_SETTINGS)
 * @param {object} [input.hours]  { [lettre d'ouvrage]: heures }
 * @param {Array}  [input.extras] [{ label, amount }] lignes libres du chantier
 * @returns {object} lignes, totaux, répartition par ouvrage, ce qui manque
 */
export function computePricing({ project, library, settings = DEFAULT_PRICE_SETTINGS, hours = {}, extras = [] }) {
  const s = { ...DEFAULT_PRICE_SETTINGS, ...settings };
  const base = num(s.basePricePerKg);
  // Taux horaire nul ou négatif : comme non saisi.
  const rawRate = num(s.hourlyRate);
  const rate = rawRate !== null && rawRate > 0 ? rawRate : null;
  const missing = [];
  if (base === null || base <= 0) missing.push('basePricePerKg');
  // Pièces qui ne passent pas dans les chutes saisies : leur matière n'est pas comptée.
  if (project.totals?.allPlaced === false) missing.push('offcuts');
  if (marginOutOfRange(s)) missing.push('margin');
  const byId = new Map(library.profiles.map((p) => [p.id, p]));
  const okItems = project.items.filter((x) => x.ok);
  const letters = okItems.map((x) => x.letter);
  const share = Object.fromEntries(letters.map((l) => [l, { material: 0, bought: 0, labor: 0 }]));

  // Matière : une ligne par profil, répartie entre les ouvrages au prorata des
  // longueurs de pièces (répartition indicative, le débit étant commun).
  const material = project.cutting.map((c) => {
    const prof = byId.get(c.profileId);
    const coef = profileCoef(prof, s);
    const amount = base === null ? 0 : cents(c.kg * base * coef);
    const total = c.parts.reduce((t, p) => t + p.lengthMm * p.qty, 0);
    for (const p of c.parts) if (share[p.item]) share[p.item].material += total ? (amount * p.lengthMm * p.qty) / total : 0;
    return { profileId: c.profileId, label: c.label, kg: c.kg, coef, reliability: prof.priceReliability, family: priceFamily(prof), amount };
  });
  const sheets = project.sheets.map((sh) => {
    const amount = base === null ? 0 : cents(sh.kg * base * s.sheetCoef);
    if (share[sh.item]) share[sh.item].material += amount;
    return { mark: sh.mark, label: sh.label, kg: sh.kg, coef: s.sheetCoef, amount };
  });

  // Pièces achetées : regroupées par clé, prix unitaire saisi une fois.
  const boughtMap = new Map();
  for (const b of project.bought) {
    const key = boughtKey(b);
    const row = boughtMap.get(key) ?? { key, label: b.label, qty: 0, unitPrice: num(s.boughtPrices?.[key]), amount: 0 };
    row.qty += b.qty;
    boughtMap.set(key, row);
    if (row.unitPrice !== null && share[b.item]) share[b.item].bought += b.qty * row.unitPrice;
  }
  const bought = [...boughtMap.values()].map((r) => ({ ...r, amount: r.unitPrice === null ? 0 : cents(r.qty * r.unitPrice) }));
  if (bought.some((b) => b.unitPrice === null)) missing.push('boughtPrices');

  // Main-d'œuvre : heures saisies par ouvrage.
  const labor = letters.map((l) => {
    const h = Math.max(0, num(hours[l]) ?? 0);
    const amount = rate === null ? 0 : cents(h * rate);
    share[l].labor = amount;
    return { item: l, hours: h, amount };
  });
  const totalHours = labor.reduce((t, x) => t + x.hours, 0);
  if (totalHours > 0 && (rate === null || rate <= 0)) missing.push('hourlyRate');
  if (totalHours === 0 && okItems.length) missing.push('hours');

  const extraRows = extras
    .filter((e) => num(e.amount) !== null && e.amount !== 0)
    .map((e) => ({ label: e.label || 'Ligne libre', amount: cents(e.amount) }));

  const sum = (rows) => cents(rows.reduce((t, r) => t + r.amount, 0));
  const materialTotal = cents(sum(material) + sum(sheets));
  const boughtTotal = sum(bought);
  const laborTotal = sum(labor);
  const extrasTotal = sum(extraRows);
  const cost = cents(materialTotal + boughtTotal + laborTotal + extrasTotal);
  const k = marginFactor(s);
  const marginBase = s.marginOn === 'material' ? cents(materialTotal + boughtTotal) : cost;
  const marginAmount = cents(marginBase * (k - 1));
  const ht = cents(cost + marginAmount);
  const vat = cents((ht * (num(s.vatPct) ?? 0)) / 100);
  const ttc = cents(ht + vat);

  // Répartition indicative par ouvrage : coût propre + part de la marge ; les
  // lignes libres, propres au chantier, ne sont pas réparties.
  const items = okItems.map((it) => {
    const sh = share[it.letter];
    const own = sh.material + sh.bought + sh.labor;
    const ownMarginBase = s.marginOn === 'material' ? sh.material + sh.bought : own;
    const itemHt = cents(own + ownMarginBase * (k - 1));
    const out = { letter: it.letter, type: it.type, name: it.name, ht: itemHt };
    // Garde-corps : prix au mètre, pour comparer au prix habituel.
    if (it.type === 'guardrail') {
      const meters = (it.result.params.lengthMm * (it.result.params.quantity ?? 1)) / 1000;
      out.perMeter = meters > 0 ? cents(itemHt / meters) : null;
    }
    return out;
  });

  return {
    complete: missing.length === 0,
    missing,
    material, sheets, bought, labor, extras: extraRows,
    totals: {
      material: materialTotal, bought: boughtTotal, labor: laborTotal, hours: totalHours, extras: extrasTotal,
      cost, marginFactor: k, margin: marginAmount, ht, vatPct: num(s.vatPct) ?? 0, vat, ttc,
    },
    items,
  };
}
