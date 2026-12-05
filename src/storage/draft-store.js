// Saisie en cours, gardée sur le téléphone : si Android recharge la page
// (appli mise en arrière-plan, mise à jour), on retrouve ses cotes.
// Petit objet, lu et écrit en entier : localStorage suffit. Les réglages
// mémorisés (session 13) iront dans IndexedDB.
// Toute erreur de stockage (navigation privée, stockage plein) est sans gravité.

const KEY = 'fastmetal.state.v1';

/** Renvoie la saisie enregistrée, ou null. */
export function loadDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return saved && typeof saved === 'object' ? saved : null;
  } catch {
    return null;
  }
}

/** Enregistre la saisie en cours. */
export function saveDraft(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch { /* sans gravité */ }
}
