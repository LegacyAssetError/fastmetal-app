// Écrans Prix et Réglages. Rendu en HTML, sans calcul : le prix vient de
// computePricing (src/core/pricing.js), les réglages de settings-store.js.

import { fmtNumber, fmtKg, fmtEur, esc } from '../core/format.js';
import { FORMS } from './forms.js';

const btn = (act, label, { cls = 'btn', extra = '' } = {}) => `<button type="button" class="${cls}" data-act="${act}"${extra}>${label}</button>`;
// Valeur saisie réaffichée à la française : 1.4 → « 1,4 ».
const numVal = (v) => (v == null ? '' : String(v).replace('.', ','));
const stars = (n) => (n ? '★'.repeat(n) + '☆'.repeat(3 - n) : '');

/** Champ numérique de réglage, enregistré quand on quitte le champ. */
function settingField(key, label, value, { unit = '€', placeholder = '', hint = '' } = {}) {
  return `<div class="field"><label for="s-${key}">${label}</label>
    <div class="row"><input id="s-${key}" data-setting="${key}" type="text" inputmode="decimal" autocomplete="off" value="${numVal(value)}" placeholder="${placeholder}">
    ${unit ? `<span class="unit">${unit}</span>` : ''}</div>${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;
}

function seg(key, current, options, label) {
  return `<div class="seg${options.length > 2 ? ` seg${options.length}` : ''}" role="group" aria-label="${label}">${options.map(([val, text]) => `<button type="button" data-act="setting" data-key="${key}" data-val="${val}" aria-pressed="${String(current) === String(val)}">${text}</button>`).join('')}</div>`;
}

const MISSING_TEXT = {
  basePricePerKg: 'ton prix du fer plat au kg',
  hourlyRate: 'ton taux horaire',
  hours: "les heures de chaque ouvrage",
  boughtPrices: 'le prix des pièces achetées',
  offcuts: "des pièces qui ne passent pas dans tes chutes (leur matière n'est pas comptée)",
  margin: 'une marge valable (coefficient entre 1 et 5, ou pourcentage de 0 à 400)',
};

// ---------------------------------------------------------------------------
// Prix

export function renderPrix({ state, project, pricing, settings }) {
  if (!state.items.length || !project.items.some((x) => x.ok)) {
    return `<section><p class="hint">Aucun ouvrage complet : rien à chiffrer pour l'instant.</p>
      ${btn('goto', 'Aller au chantier', { cls: 'btn primary', extra: ' data-val="chantier"' })}</section>`;
  }
  const t = pricing.totals;
  const ttc = settings.display === 'ttc';
  let html = '';

  if (pricing.missing.includes('basePricePerKg')) {
    html += `<section class="card setup"><h2>Pour chiffrer, une seule fois</h2>
      ${settingField('basePricePerKg', 'Ton prix du fer plat, au kg', settings.basePricePerKg, { unit: '€ HT/kg', placeholder: 'ex. 1,40', hint: "Le prix payé chez ton fournisseur. Les autres profils en découlent par un coefficient (tube, cornière, UPN…)." })}
      ${settingField('hourlyRate', 'Ton taux horaire', settings.hourlyRate, { unit: '€ HT/h', placeholder: 'ex. 55' })}
      ${settingField('margin', 'Ta marge', settings.margin, { unit: settings.marginMode === 'coef' ? '×' : '%', placeholder: settings.marginMode === 'coef' ? 'ex. 1,3' : 'ex. 25' })}
      <p class="hint">Gardés sur ce téléphone. Rien n'est envoyé.</p></section>`;
  }

  const noBase = pricing.missing.includes('basePricePerKg');
  const money = (x) => (noBase ? '—' : fmtEur(x));
  const big = ttc ? t.ttc : t.ht;
  const todo = pricing.missing.filter((m) => m !== 'basePricePerKg').map((m) => MISSING_TEXT[m]);
  html += noBase ? '<section data-live="total"><p class="hint">Le prix s’affiche dès que ton prix du fer plat est saisi.</p></section>' : `<section data-live="total"><div class="total price"><span>${todo.length ? 'Prix incomplet' : 'Prix estimé du chantier'}</span><b>${fmtEur(big)} ${ttc ? 'TTC' : 'HT'}</b>
      <span>${ttc ? `dont TVA ${fmtNumber(t.vatPct)} % : ${fmtEur(t.vat)} · HT ${fmtEur(t.ht)}` : `TTC ${fmtEur(t.ttc)} (TVA ${fmtNumber(t.vatPct)} %)`}</span>
      ${todo.length ? `<span class="bad">Il manque ${todo.join(', ')}.</span>` : ''}</div>
    <p class="hint">Estimation matière, pièces achetées et main-d'œuvre${pricing.extras.length ? ', avec les lignes ajoutées' : ''}. Hors traitement de surface, fixations et pose, sauf s'ils sont ajoutés en lignes libres.</p></section>`;
  // Réglages et copie juste sous le prix, sans descendre toute la page.
  html += `<div class="two-btns">${btn('goto', 'Mes réglages', { cls: 'btn primary', extra: ' data-val="reglages"' })}${btn('sharePrice', 'Copier le chiffrage')}</div>
    <p class="hint" id="share-msg">Le chiffrage détaillé en texte, pour ton devis. Le texte envoyé à l'atelier, lui, reste sans prix.</p>`;

  // Heures et part de chaque ouvrage.
  html += '<section><h2>Heures par ouvrage</h2>';
  for (const pi of project.items) {
    const it = state.items.find((x) => x.id === pi.id);
    const form = FORMS[it.type];
    if (!pi.ok) {
      html += `<div class="card price-item"><div class="card-head"><span><span class="badge">${pi.letter}</span> ${esc(form.title(it.ui))}</span><span class="hint">à compléter</span></div></div>`;
      continue;
    }
    const share = pricing.items.find((x) => x.letter === pi.letter);
    const h = it.hours ?? null;
    html += `<div class="card price-item">
      <div class="card-head"><span><span class="badge">${pi.letter}</span> ${esc(form.title(it.ui))}</span><b class="kg" data-live="share-${pi.letter}">${money(share.ht)}</b></div>
      <div class="line" data-live="pm-${pi.letter}">${share.perMeter != null && !noBase ? `soit ${fmtEur(share.perMeter)} HT le mètre` : ''}</div>
      <div class="row hours"><input data-hours="${it.id}" type="text" inputmode="decimal" autocomplete="off" value="${numVal(h)}" placeholder="0" aria-label="Heures de l'ouvrage ${pi.letter}">
        <span class="unit">h</span>
        <button type="button" class="step" data-act="hours" data-id="${it.id}" data-delta="-0.5" aria-label="Moins une demi-heure">−½</button>
        <button type="button" class="step" data-act="hours" data-id="${it.id}" data-delta="0.5" aria-label="Plus une demi-heure">+½</button></div>
    </div>`;
  }
  html += '<p class="hint">Atelier et pose compris, comme tu les comptes. Le montant de chaque ouvrage est une répartition indicative : le débit est commun.</p></section>';

  // Lignes libres.
  const extras = state.extras ?? [];
  html += `<section><h2>Lignes libres</h2>${extras.map((e, i) => `<div class="stockrow extra">
      <input type="text" data-extra="${i}" data-k="label" value="${esc(e.label ?? '')}" placeholder="libellé" aria-label="Libellé de la ligne ${i + 1}">
      <input type="text" inputmode="decimal" autocomplete="off" data-extra="${i}" data-k="amount" value="${numVal(e.amount)}" placeholder="€" aria-label="Montant de la ligne ${i + 1} en euros HT">
      <span>€</span>
      <button type="button" class="del" data-act="delextra" data-i="${i}" aria-label="Retirer cette ligne">✕</button></div>`).join('')}
    <div class="chips">${['Pose', 'Galvanisation', 'Thermolaquage', 'Déplacement', 'Autre'].map((l) => `<button type="button" class="chip-btn wide" data-act="addextra" data-val="${l === 'Autre' ? '' : l}">+ ${l}</button>`).join('')}</div>
    <p class="hint">Montants HT. Ils entrent dans la marge si elle porte sur tout.</p></section>`;

  // Pièces achetées : prix unitaire saisi une fois, gardé pour les chantiers suivants.
  if (pricing.bought.length) {
    html += `<section><h2>Pièces achetées</h2>${pricing.bought.map((b, i) => `<div class="card bought-row">
        <div class="card-head"><span>${esc(b.label)}</span><b>× ${b.qty}</b></div>
        <div class="row"><input data-bprice="${esc(b.key)}" type="text" inputmode="decimal" autocomplete="off" value="${numVal(b.unitPrice)}" placeholder="prix pièce" aria-label="Prix unitaire HT : ${esc(b.label)}">
        <span class="unit">€ HT/pièce</span></div>
        <div data-live="bst-${i}">${b.unitPrice == null ? '<div class="line miss">Prix à saisir</div>' : `<div class="line">${fmtEur(b.amount)}</div>`}</div></div>`).join('')}
      <p class="hint">Prix gardés pour les prochains chantiers.</p></section>`;
  }

  // Détail du calcul.
  const rows = pricing.material.map((m) => `<tr><td>${esc(m.label)}<br><small>${fmtKg(m.kg)} · coef. ${fmtNumber(m.coef, 2)} ${stars(m.reliability)}</small></td><td class="num">${fmtEur(m.amount)}</td></tr>`).join('')
    + pricing.sheets.map((s) => `<tr><td>Tôle ${esc(s.mark)}<br><small>${fmtKg(s.kg)} · coef. ${fmtNumber(s.coef, 2)}</small></td><td class="num">${fmtEur(s.amount)}</td></tr>`).join('');
  const marginLabel = settings.marginMode === 'coef' ? `× ${fmtNumber(t.marginFactor, 2)}` : `${fmtNumber((t.marginFactor - 1) * 100, 1)} %`;
  // Détail replié : il se met à jour à l'intérieur sans refermer le bloc.
  html += `<section><details class="fine-settings"><summary>Détail du calcul</summary><div data-live="detail">`;
  html += noBase ? '' : `<div class="table-wrap"><table><tbody>
      ${rows}
      <tr class="sub"><td>Matière</td><td class="num">${fmtEur(t.material)}</td></tr>
      <tr class="sub"><td>Pièces achetées</td><td class="num">${fmtEur(t.bought)}</td></tr>
      <tr class="sub"><td>Main-d'œuvre<br><small>${fmtNumber(t.hours, 1)} h × ${settings.hourlyRate != null ? fmtEur(settings.hourlyRate) : '?'}</small></td><td class="num">${fmtEur(t.labor)}</td></tr>
      ${pricing.extras.map((e) => `<tr class="sub"><td>${esc(e.label)}</td><td class="num">${fmtEur(e.amount)}</td></tr>`).join('')}
      <tr class="sub"><td>Coût de revient</td><td class="num">${fmtEur(t.cost)}</td></tr>
      <tr class="sub"><td>Marge ${marginLabel}${settings.marginOn === 'material' ? '<br><small>sur matière et achats</small>' : ''}</td><td class="num">${fmtEur(t.margin)}</td></tr>
      <tr class="sum"><td>Prix HT</td><td class="num">${fmtEur(t.ht)}</td></tr>
      <tr class="sub"><td>TVA ${fmtNumber(t.vatPct)} %</td><td class="num">${fmtEur(t.vat)}</td></tr>
      <tr class="sum"><td>Prix TTC</td><td class="num">${fmtEur(t.ttc)}</td></tr>
    </tbody></table></div>
    <p class="hint">Matière comptée en barres entières achetées (ou en chutes prises). Coefficients par famille : fer plat = 1 ; ★★★ fiable, ★ indicatif.</p>`;
  html += '</div></details></section>';
  return html;
}

// ---------------------------------------------------------------------------
// Réglages

const COEF_FAMILIES = [
  ['flat_bar', 'Fer plat (référence)'],
  ['square_bar', 'Carré plein'],
  ['round_bar', 'Rond plein'],
  ['round_tube', 'Tube rond'],
  ['square_tube', 'Tube carré construction'],
  ['rect_tube', 'Tube rect construction'],
  ['precision_square_tube', 'Tube carré serrurerie'],
  ['precision_rect_tube', 'Tube rect serrurerie'],
  ['angle', 'Cornière égale'],
  ['angle_unequal', 'Cornière inégale'],
  ['upn', 'UPN'],
  ['ipe', 'IPE'],
  ['hea', 'HEA'],
];

export function renderReglages({ settings, library }) {
  const libCoef = (fam) => {
    const p = library.profiles.find((x) => (fam === 'angle_unequal' ? x.family === 'angle' && x.dims.a !== x.dims.b : x.family === fam && (fam !== 'angle' || x.dims.a === x.dims.b)));
    return p ? [p.priceCoef, p.priceReliability] : [1, 1];
  };
  let html = `<section><h2>Mes prix</h2>
    ${settingField('basePricePerKg', 'Prix du fer plat, au kg', settings.basePricePerKg, { unit: '€ HT/kg', placeholder: 'ex. 1,40', hint: 'Prix payé chez ton fournisseur, remise comprise.' })}
    ${settingField('hourlyRate', 'Taux horaire', settings.hourlyRate, { unit: '€ HT/h', placeholder: 'ex. 55' })}</section>
  <section><h2>Marge</h2>
    ${seg('marginMode', settings.marginMode, [['pct', 'En %'], ['coef', 'En coefficient']], 'Façon de dire la marge')}
    ${settingField('margin', settings.marginMode === 'coef' ? 'Coefficient' : 'Marge', settings.margin, { unit: settings.marginMode === 'coef' ? '×' : '%', placeholder: settings.marginMode === 'coef' ? 'ex. 1,3' : 'ex. 25' })}
    <h3>Elle porte sur</h3>
    ${seg('marginOn', settings.marginOn, [['all', 'Tout'], ['material', 'Matière et achats']], 'Ce que la marge majore')}
    <p class="hint">« Matière et achats » : le taux horaire est déjà un prix de vente.</p></section>
  <section><h2>TVA et affichage</h2>
    ${seg('vatPct', settings.vatPct, [[20, '20 %'], [10, '10 %'], [5.5, '5,5 %'], [0, '0 %']], 'Taux de TVA')}
    <p class="hint">10 % ou 5,5 % : travaux chez un particulier, selon les cas, à vérifier.</p>
    <h3>Gros chiffre de l'écran Prix</h3>
    ${seg('display', settings.display, [['ht', 'HT (pros)'], ['ttc', 'TTC (particuliers)']], 'Affichage du prix')}</section>
  <section><details class="fine-settings"><summary>Coefficients par famille</summary><div class="fine-body">
    <p class="hint">Prix d'un profil au kg = prix du fer plat × coefficient. Valeurs de mars 2026 (médianes d'un négoce du Sud) : corrige celles qui ne collent pas avec ton fournisseur. Vide = valeur d'origine.</p>
    ${COEF_FAMILIES.map(([fam, label]) => {
      const [c, r] = libCoef(fam);
      const v = settings.coefOverrides?.[fam];
      return `<div class="field"><label for="c-${fam}">${label} <small>${fmtNumber(c, 2)} ${stars(r)}</small></label>
        <div class="row"><input id="c-${fam}" data-coef="${fam}" type="text" inputmode="decimal" autocomplete="off" value="${numVal(v)}" placeholder="${fmtNumber(c, 2)}"><span class="unit">×</span></div></div>`;
    }).join('')}
    ${settingField('sheetCoef', 'Tôle', settings.sheetCoef, { unit: '×', hint: 'Pas de donnée sur les tôles : 1 par défaut, à régler.' })}
  </div></details></section>
  ${btn('goto', 'Retour au prix', { cls: 'btn primary', extra: ' data-val="prix"' })}`;
  return html;
}
