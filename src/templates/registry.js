// Les types d'ouvrage connus de l'appli, avec un résultat au même format :
// { type, params, parts, bought, sheets, geometry, checks }.
// Ajouter un ouvrage = un fichier de gabarit + une ligne ici (ARCHITECTURE.md).

import { computeGuardrail } from './guardrail.js';
import { computeGate } from './gate.js';
import { computeDoor } from './door.js';
import { computeFrame } from './frame.js';
import { computePartsList } from './parts-list.js';

export const TEMPLATES = Object.freeze({
  guardrail: {
    label: 'Garde-corps',
    compute(params, library) {
      const r = computeGuardrail(params, library);
      return { type: 'guardrail', sheets: [], ...r };
    },
  },
  gate: { label: 'Portillon', compute: computeGate },
  door: { label: 'Porte', compute: computeDoor },
  frame: { label: 'Cadre', compute: computeFrame },
  parts: { label: 'Pièces au détail', compute: computePartsList },
});

export const TEMPLATE_TYPES = Object.freeze(Object.keys(TEMPLATES));
