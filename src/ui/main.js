// Démarrage, état et navigation de l'appli.
//
// Un seul état : le chantier en cours (nom, ouvrages, source de matière par profil).
// Chaque saisie relance le calcul du chantier entier (quelques ms) et met à jour
// le bandeau. Rien n'est calculé ici : src/core et src/templates font les calculs,
// views.js et forms.js l'affichage.

import { computeProject } from '../core/project.js';
import { computePricing } from '../core/pricing.js';
import { projectReport, priceReport } from '../core/report.js';
import { esc, fmtNumber, fmtEur } from '../core/format.js';
import { FORMS, decodeVal, setLibrary } from './forms.js';
import { renderChantier, renderOuvrage, renderCroquis, renderDebit, itemError } from './views.js';
import { renderPrix, renderReglages } from './price-views.js';
import { APP_VERSION } from './version.js';
import { loadDraft, saveDraft } from '../storage/draft-store.js';
import { loadSettings, saveSettings } from '../storage/settings-store.js';

const TABS = ['chantier', 'ouvrage', 'croquis', 'debit', 'prix', 'reglages'];
const SCREENS = { chantier: renderChantier, ouvrage: renderOuvrage, croquis: renderCroquis, debit: renderDebit, prix: renderPrix, reglages: renderReglages };

let library = null;
let state = loadState();
let tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'chantier';
let project = null;
let settings = loadSettings();
let pricing = null;
let confirm = null; // suppression ou remise à zéro en attente d'un second appui

// ---------------------------------------------------------------------------
// État mémorisé

function newId() {
  return `o${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

function emptyState() {
  return { v: 2, name: '', items: [], sel: null, sources: {}, extras: [] };
}

// La v0.1 gardait un seul garde-corps à plat : on le reprend comme premier ouvrage.
function loadState() {
  const saved = loadDraft();
  if (!saved) return emptyState();
  if (saved.v === 2) {
    // Chantier mémorisé relu avec méfiance : un ouvrage de type inconnu ou abîmé est écarté.
    const s = { ...emptyState(), ...saved };
    s.items = (Array.isArray(s.items) ? s.items : []).filter((it) => it && FORMS[it.type] && it.ui && typeof it.ui === 'object');
    if (!s.sources || typeof s.sources !== 'object') s.sources = {};
    if (!Array.isArray(s.extras)) s.extras = [];
    if (!s.items.some((it) => it.id === s.sel)) s.sel = s.items[0]?.id ?? null;
    return s;
  }
  // Chantier enregistré par une version plus récente : on repart d'un chantier vide.
  if (typeof saved.v === 'number' && saved.v > 2) return emptyState();
  const { sources = {}, ...ui } = saved;
  const s = emptyState();
  if (ui.lengthMm) {
    const id = newId();
    s.items.push({ id, type: 'guardrail', name: '', ui: { ...FORMS.guardrail.defaults(), ...ui } });
    s.sel = id;
  }
  s.sources = sources;
  return s;
}

const saveState = () => saveDraft(state);
const selected = () => state.items.find((it) => it.id === state.sel) ?? state.items[0] ?? null;

// ---------------------------------------------------------------------------
// Calcul

// Les lignes de chutes incomplètes restent à l'écran mais ne partent pas au calcul.
function cleanSources() {
  const out = {};
  for (const [id, s] of Object.entries(state.sources)) {
    out[id] = { mode: s.mode, offcuts: (s.offcuts ?? []).filter((o) => o.lengthMm > 0 && o.qty > 0) };
  }
  return out;
}

function recompute() {
  const items = state.items.map((it) => ({ id: it.id, type: it.type, name: it.name, params: FORMS[it.type].toParams(it.ui) }));
  project = computeProject({ items, library, sources: cleanSources() });
  const hours = {};
  project.items.forEach((pi, i) => { hours[pi.letter] = state.items[i].hours ?? 0; });
  pricing = computePricing({ project, library, settings, hours, extras: state.extras ?? [] });
}

// ---------------------------------------------------------------------------
// Bandeau

function renderSummary() {
  const el = document.getElementById('summary');
  const t = project.totals;
  if (!state.items.length) {
    el.innerHTML = '<span>Chantier vide</span>';
    return;
  }
  const todo = t.itemCount - t.okCount;
  el.innerHTML = `<span><b>${t.itemCount}</b> ouvrage${t.itemCount > 1 ? 's' : ''}</span>`
    + `<span><b>${t.pieceCount}</b> pièces</span>`
    + `<span><b>${fmtNumber(t.grandTotalKg, 1)}</b> kg</span>`
    + (t.okCount && !pricing.missing.includes('basePricePerKg') ? `<span><b>${fmtEur(settings.display === 'ttc' ? pricing.totals.ttc : pricing.totals.ht)}</b> ${settings.display === 'ttc' ? 'TTC' : 'HT'}${pricing.missing.length ? ' <span class="warn-count">incomplet</span>' : ''}</span>` : '')
    + (t.alertCount ? `<span class="warn-count">${t.alertCount} à vérifier</span>` : '')
    + (todo ? `<span class="warn-count">${todo} à compléter</span>` : '');
}

// ---------------------------------------------------------------------------
// Rendu et navigation

// Filet : une erreur de calcul imprévue affiche un message et un moyen d'en sortir,
// jamais un écran blanc.
function showFailure(e) {
  console.error(e);
  document.getElementById('summary').innerHTML = '<span class="warn-count">Calcul impossible</span>';
  document.getElementById('screen').innerHTML = `<section><p class="miss">Le calcul de ce chantier a échoué : ${esc(e?.message ?? String(e))}</p>
    <p class="hint">Reviens à la saisie et corrige la dernière cote, ou efface le chantier.</p>
    <div class="two-btns"><button type="button" class="btn primary" data-act="goto" data-val="ouvrage">Revoir la saisie</button>
    <button type="button" class="btn orange" data-act="reset">${confirm === 'reset' ? 'Confirmer : tout effacer' : 'Effacer ce chantier'}</button></div></section>`;
}

function render({ focus = false } = {}) {
  const screen = document.getElementById('screen');
  try {
    recompute();
    renderSummary();
    screen.innerHTML = screenHtml();
  } catch (e) {
    // L'écran Ouvrage reste utilisable pour corriger la cote fautive.
    if (tab === 'ouvrage') {
      try { screen.innerHTML = screenHtml(); } catch { showFailure(e); }
    } else showFailure(e);
  }
  const current = tab === 'reglages' ? 'prix' : tab;
  document.querySelectorAll('.tabbar button').forEach((b) => {
    if (b.dataset.tab === current) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (focus) screen.focus({ preventScroll: true });
}

function screenHtml() {
  return SCREENS[tab]({ state, project, library, item: selected(), confirm, pricing, settings });
}

// Prix et réglages pendant la frappe : seuls les montants (zones data-live) sont
// redessinés, pour ne pas perdre le champ en cours ni le bouton qu'on va toucher.
function liveRefresh() {
  try { recompute(); } catch { render(); return; }
  renderSummary();
  const fresh = document.createElement('div');
  fresh.innerHTML = screenHtml();
  document.querySelectorAll('#screen [data-live]').forEach((el) => {
    const next = fresh.querySelector(`[data-live="${el.dataset.live}"]`);
    if (next && next.innerHTML !== el.innerHTML) el.innerHTML = next.innerHTML;
  });
}

function goto(next, { push = true } = {}) {
  if (!TABS.includes(next)) return;
  tab = next;
  confirm = null;
  // Bouton Retour d'Android : revient à l'écran précédent.
  if (push && location.hash.slice(1) !== next) history.pushState({ tab: next }, '', `#${next}`);
  render({ focus: true });
  window.scrollTo(0, 0);
}

// Pendant la frappe : messages sous les champs et bandeau, sans redessiner le formulaire.
function refreshLight() {
  try { recompute(); } catch { render(); return; }
  renderSummary();
  const item = selected();
  if (!item) return;
  const err = itemError(item, project.items[state.items.indexOf(item)]);
  document.querySelectorAll('input[data-field]').forEach((input) => {
    const key = input.dataset.field;
    const msg = err && err.field === key && !err.soft ? err.message : '';
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    const box = document.getElementById(`e-${key}`);
    if (box) box.textContent = msg;
    const tip = document.getElementById(`t-${key}`);
    if (tip) {
      const soft = err && err.field === key && err.soft ? err.message : '';
      tip.textContent = soft;
      tip.hidden = !soft;
    }
  });
  const free = document.getElementById('e-free');
  if (free) free.textContent = err && !err.soft ? err.message : '';
  const title = document.querySelector('.item-title h2');
  if (title) title.textContent = FORMS[item.type].title(item.ui);
}

// Retour visible sur le bouton lui-même pendant deux secondes.
function flashButton(id, text) {
  const b = document.getElementById(id);
  if (!b) return;
  const old = b.textContent;
  b.textContent = text;
  setTimeout(() => { if (b.isConnected) b.textContent = old; }, 2000);
}

// Croquis agrandi : plein écran, tourné d'un quart de tour quand le téléphone est en portrait.
function openZoom(svg) {
  const layer = document.createElement('div');
  layer.className = `zoom-layer${window.innerHeight > window.innerWidth ? ' turned' : ''}`;
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-label', 'Croquis agrandi, touche pour fermer');
  layer.innerHTML = `<button type="button" class="btn zoom-close">Fermer</button>${svg.outerHTML}`;
  layer.addEventListener('click', () => layer.remove());
  document.body.appendChild(layer);
}

// Le bouton touché reste sous le doigt après un nouveau rendu (pas de saut d'écran).
function anchorOf(b) {
  const keys = ['act', 'id', 'val', 'key', 'delta', 'profile', 'i', 'kind', 'step'];
  const sel = keys.filter((k) => b.dataset[k] !== undefined).map((k) => `[data-${k}="${CSS.escape(b.dataset[k])}"]`).join('');
  return sel ? { sel: `#screen button${sel}`, top: b.getBoundingClientRect().top } : null;
}
function keepAnchor(anchor) {
  if (!anchor) return;
  const el = document.querySelector(anchor.sel);
  if (el) window.scrollBy(0, el.getBoundingClientRect().top - anchor.top);
}

async function share(kind = 'workshop') {
  const titles = Object.fromEntries(project.items.map((pi, i) => [pi.letter, FORMS[state.items[i].type].title(state.items[i].ui)]));
  const text = kind === 'price'
    ? priceReport(project, pricing, { name: state.name, version: APP_VERSION, titles })
    : projectReport(project, { name: state.name, version: APP_VERSION });
  if (kind === 'price') {
    // Le chiffrage n'est pas fait pour être envoyé : on le copie.
    const msg = document.getElementById('share-msg');
    try {
      await navigator.clipboard.writeText(text);
      if (msg) { msg.textContent = 'Chiffrage copié : colle-le dans ton devis ou tes notes.'; msg.className = 'fine'; }
    } catch {
      if (msg) msg.textContent = 'Copie impossible sur cet appareil.';
    }
    return;
  }
  const msg = document.getElementById('share-msg');
  try {
    if (navigator.share) {
      await navigator.share({ title: `Chantier ${state.name || 'FastMetal'}`, text });
      return;
    }
    await navigator.clipboard.writeText(text);
    if (msg) { msg.textContent = 'Texte copié : colle-le dans ton message.'; msg.className = 'fine'; }
    flashButton('share-btn', 'Copié ✓');
  } catch (e) {
    if (e?.name === 'AbortError') return; // partage annulé
    if (msg) msg.textContent = 'Partage impossible sur cet appareil.';
  }
}

// ---------------------------------------------------------------------------
// Actions

function addItem(type, preset = '') {
  const id = newId();
  state.items.push({ id, type, name: '', ui: { ...FORMS[type].defaults(), ...(FORMS[type].presets?.[preset] ?? {}) } });
  state.sel = id;
  saveState();
  goto('ouvrage');
  // Le curseur dans la cote principale : on tape tout de suite.
  const main = document.getElementById(`f-${FORMS[type].mainField}`) ?? document.querySelector('#screen input[data-row][data-k="lengthMm"]');
  main?.focus();
}

function duplicate(id) {
  const i = state.items.findIndex((it) => it.id === id);
  if (i < 0) return;
  const copy = structuredClone(state.items[i]);
  copy.id = newId();
  copy.name = copy.name ? `${copy.name} (copie)` : '';
  state.items.splice(i + 1, 0, copy);
  state.sel = copy.id;
}

function onClick(e) {
  // Boutons, et pastilles « gueule de loup » dessinées dans les croquis (SVG).
  const b = e.target.closest('button, [data-act="fishmouth"]');
  if (!b) {
    const svg = e.target.closest('.sketch-wrap')?.querySelector('svg');
    if (svg) openZoom(svg);
    return;
  }
  if (b.disabled) return;
  const item = selected();
  const anchor = anchorOf(b);
  if (b.dataset.step && item) {
    const key = b.dataset.step;
    const min = Number(b.dataset.min ?? 0);
    const base = Number(item.ui[key]) || 0;
    item.ui[key] = Math.max(min, base + Number(b.dataset.delta));
    saveState();
    render();
    keepAnchor(anchor);
    return;
  }
  const { act, val, id } = b.dataset;
  if (!act) return;
  if (act !== 'del' && act !== 'reset') confirm = null;
  switch (act) {
    case 'goto': return goto(val);
    case 'share': return share();
    case 'sharePrice': return share('price');
    case 'hours': {
      const it = state.items.find((x) => x.id === id);
      if (!it) return;
      it.hours = Math.max(0, Math.round(((it.hours ?? 0) + Number(b.dataset.delta)) * 2) / 2);
      break;
    }
    case 'addrow': {
      if (!item) return;
      const kind = b.dataset.kind;
      const list = (item.ui[kind] ??= []);
      const last = list[list.length - 1];
      list.push(kind === 'rows'
        ? { profileId: last?.profileId ?? 'flat_bar_40x5', lengthMm: null, qty: 1, label: '' }
        : { widthMm: null, heightMm: null, thicknessMm: last?.thicknessMm ?? 8, qty: 1, label: '' });
      break;
    }
    case 'delrow': if (item) item.ui[b.dataset.kind].splice(Number(b.dataset.i), 1); break;
    case 'addextra': (state.extras ??= []).push({ label: val, amount: null }); break;
    case 'delextra': state.extras.splice(Number(b.dataset.i), 1); break;
    case 'setting': {
      const k = b.dataset.key;
      // Changer la façon de dire la marge garde la même marge : 25 % ↔ × 1,25.
      if (k === 'marginMode' && val !== settings.marginMode && typeof settings.margin === 'number') {
        settings.margin = val === 'coef' ? Math.round((1 + settings.margin / 100) * 1000) / 1000 : Math.round((settings.margin - 1) * 1000) / 10;
      }
      settings[k] = k === 'vatPct' ? Number(val) : val;
      saveSettings(settings);
      break;
    }
    case 'add': return addItem(b.dataset.type, b.dataset.preset);
    case 'open': state.sel = id; saveState(); return goto('ouvrage');
    case 'sketch': state.sel = id; saveState(); return goto('croquis');
    case 'select': state.sel = id; break;
    case 'toSketch': {
      const wrap = document.querySelector('#screen .sketch-wrap');
      const head = document.querySelector('header')?.offsetHeight ?? 0;
      if (wrap) window.scrollTo({ top: wrap.getBoundingClientRect().top + window.scrollY - head - 8, behavior: 'smooth' });
      return;
    }
    case 'fishmouth': {
      // Ouvre (ou ferme) le développé sous le croquis, et l'amène à l'écran.
      const key = `${item?.id}:${val}`;
      state.fm = state.fm === key ? null : key;
      saveState();
      render();
      const el = state.fm && document.getElementById(`fm-${val}`);
      if (el) {
        // Sous le bandeau fixe du haut, pas derrière.
        const head = document.querySelector('header')?.offsetHeight ?? 0;
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - head - 8, behavior: 'smooth' });
      }
      return;
    }
    case 'dup': duplicate(id); break;
    case 'del':
      if (confirm !== `del:${id}`) { confirm = `del:${id}`; break; }
      state.items = state.items.filter((it) => it.id !== id);
      if (state.sel === id) state.sel = state.items[0]?.id ?? null;
      confirm = null;
      break;
    case 'reset':
      if (confirm !== 'reset') { confirm = 'reset'; break; }
      state = emptyState();
      confirm = null;
      break;
    case 'set': {
      if (!item) return;
      const key = b.dataset.key;
      item.ui[key] = decodeVal(val);
      FORMS[item.type].onSet?.(item.ui, key);
      break;
    }
    case 'mode': {
      const pid = b.dataset.profile;
      const src = state.sources[pid] ?? { mode: 'new', offcuts: [] };
      src.mode = val;
      if (val === 'offcuts' && src.offcuts.length === 0) src.offcuts.push({ lengthMm: null, qty: 1 });
      state.sources[pid] = src;
      break;
    }
    case 'addoff': state.sources[b.dataset.profile].offcuts.push({ lengthMm: null, qty: 1 }); break;
    case 'deloff': state.sources[b.dataset.profile].offcuts.splice(Number(b.dataset.i), 1); break;
    default: return;
  }
  saveState();
  render();
  keepAnchor(anchor);
  focusNew(act, b);
}

// Après un ajout, le curseur va dans le champ à remplir.
function focusNew(act, b) {
  const pick = {
    addrow: () => [...document.querySelectorAll(`#screen input[data-${b.dataset.kind === 'plates' ? 'plate' : 'row'}][data-k="${b.dataset.kind === 'plates' ? 'widthMm' : 'lengthMm'}"]`)].pop(),
    addoff: () => [...document.querySelectorAll(`#screen input[data-off="${CSS.escape(b.dataset.profile)}"][data-k="lengthMm"]`)].pop(),
    addextra: () => [...document.querySelectorAll('#screen input[data-extra][data-k="amount"]')].pop(),
    mode: () => (b.dataset.val === 'offcuts' ? document.querySelector(`#screen input[data-off="${CSS.escape(b.dataset.profile)}"][data-k="lengthMm"]`) : null),
  }[act];
  const el = pick?.();
  if (el && el.value === '') el.focus();
}

// Saisie numérique tolérante : « 1,40 » comme « 1.40 » ; vide = rien.
function readNumber(text) {
  // Espaces de milliers (« 1 200 », espaces fines comprises) retirés ; virgule décimale acceptée.
  const t = String(text).trim().replace(/[\s\u202f\u00a0]/g, '').replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function onInput(e) {
  const t = e.target;
  const item = selected();
  if (t.matches('input[data-field]') && item) {
    item.ui[t.dataset.field] = t.value.trim() === '' ? null : Number(t.value.replace(',', '.'));
    saveState();
    refreshLight();
  } else if (t.matches('input[data-itemname]') && item) {
    item.name = t.value;
    saveState();
  } else if (t.matches('input[data-project="name"]')) {
    state.name = t.value;
    saveState();
  } else if (t.matches('[data-row], [data-plate]') && item) {
    const kind = t.dataset.row !== undefined ? 'rows' : 'plates';
    const row = item.ui[kind]?.[Number(t.dataset.row ?? t.dataset.plate)];
    if (!row) return;
    const k = t.dataset.k;
    row[k] = k === 'label' || k === 'profileId' ? t.value : readNumber(t.value);
    if (k === 'qty' && row.qty != null) row.qty = Math.floor(row.qty);
    saveState();
    refreshLight();
  } else if (t.matches('input[data-hours]')) {
    const it = state.items.find((x) => x.id === t.dataset.hours);
    if (it) it.hours = readNumber(t.value);
    saveState();
    liveRefresh();
  } else if (t.matches('input[data-extra]')) {
    const row = state.extras?.[Number(t.dataset.extra)];
    if (!row) return;
    row[t.dataset.k] = t.dataset.k === 'amount' ? readNumber(t.value) : t.value;
    saveState();
    liveRefresh();
  } else if (t.matches('input[data-setting]')) {
    settings[t.dataset.setting] = readNumber(t.value);
    if (t.dataset.setting === 'sheetCoef' && !(settings.sheetCoef > 0)) settings.sheetCoef = 1;
    saveSettings(settings);
    liveRefresh();
  } else if (t.matches('input[data-bprice]')) {
    const v = readNumber(t.value);
    if (v === null) delete settings.boughtPrices[t.dataset.bprice];
    else settings.boughtPrices[t.dataset.bprice] = v;
    saveSettings(settings);
    liveRefresh();
  } else if (t.matches('input[data-coef]')) {
    const v = readNumber(t.value);
    if (v === null || v <= 0) delete settings.coefOverrides[t.dataset.coef];
    else settings.coefOverrides[t.dataset.coef] = v;
    saveSettings(settings);
    liveRefresh();
  }
}

// Bouts de chute : recalcul quand on quitte le champ (le clavier se ferme).
function onChange(e) {
  const t = e.target.closest('input[data-off]');
  if (!t) return;
  const src = state.sources[t.dataset.off];
  const row = src?.offcuts[Number(t.dataset.i)];
  if (!row) return;
  const n = Math.floor(Number(t.value));
  row[t.dataset.k] = Number.isFinite(n) && n > 0 ? n : null;
  saveState();
  render();
}

function bindEvents() {
  document.querySelector('.tabbar').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (b) goto(b.dataset.tab);
  });
  window.addEventListener('popstate', () => {
    const h = location.hash.slice(1);
    goto(TABS.includes(h) ? h : 'chantier', { push: false });
  });
  const screen = document.getElementById('screen');
  screen.addEventListener('click', onClick);
  screen.addEventListener('input', onInput);
  screen.addEventListener('change', onChange);
  // Touche Entrée du clavier : champ suivant, ou fermeture du clavier au dernier.
  screen.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const fields = [...screen.querySelectorAll('input:not([type="hidden"]):not([disabled])')].filter((x) => x.offsetParent !== null);
    const next = fields[fields.indexOf(e.target) + 1];
    if (next) next.focus();
    else e.target.blur();
  });
  // Bouton Retour : ferme d'abord un croquis agrandi.
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelector('.zoom-layer')?.remove(); });
}

async function start() {
  try {
    const res = await fetch('data/profiles.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    library = await res.json();
    setLibrary(library);
  } catch (e) {
    document.getElementById('screen').innerHTML = `<p class="fatal">Bibliothèque de profils introuvable (${esc(e.message)}). Recharge la page avec du réseau une première fois.</p>`;
    return;
  }
  bindEvents();
  history.replaceState({ tab }, '', `#${tab}`);
  render();
  // Hors ligne : service worker en HTTPS. Sur le PC de développement, seulement avec ?sw=1,
  // sinon le cache servirait d'anciennes versions des fichiers pendant qu'on les modifie.
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || (local && new URLSearchParams(location.search).has('sw')))) {
    // Mise à jour publiée : le nouveau service worker prend la main, on recharge une fois
    // pour afficher la nouvelle version tout de suite (la saisie est gardée).
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js')
      .then((reg) => {
        // Appli laissée ouverte : chercher une mise à jour quand on y revient.
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
      })
      .catch(() => { /* l'appli marche quand même, en ligne */ });
  }
}

start();
