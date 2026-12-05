// Réglages de l'utilisateur (prix de base au kg, taux horaire, marge, TVA, prix
// des pièces achetées, coefficients corrigés), gardés sur le téléphone.
// Séparés du chantier : « Nouveau chantier » ne les efface pas.
// Toute erreur de stockage (navigation privée, stockage plein) est sans gravité.

import { DEFAULT_PRICE_SETTINGS } from '../core/pricing.js';

const KEY = 'fastmetal.settings.v1';

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const s = saved && typeof saved === 'object' ? saved : {};
    return {
      ...DEFAULT_PRICE_SETTINGS,
      ...s,
      coefOverrides: { ...(s.coefOverrides ?? {}) },
      boughtPrices: { ...(s.boughtPrices ?? {}) },
      display: s.display === 'ttc' ? 'ttc' : 'ht',
    };
  } catch {
    return { ...DEFAULT_PRICE_SETTINGS, coefOverrides: {}, boughtPrices: {}, display: 'ht' };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch { /* sans gravité */ }
}
