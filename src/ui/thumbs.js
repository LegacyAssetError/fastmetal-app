// Vignettes dessinées : le choix se fait en touchant un dessin, pas dans une liste
// de texte (règle « capot de camionnette », ECRANS.md). SVG 100 × 60.

const FLOOR = '<line x1="2" y1="57" x2="98" y2="57" stroke="currentColor" stroke-dasharray="4 3" opacity=".6"/>';
const RAIL_FRAME = FLOOR
  + '<rect x="8" y="10" width="6" height="47" fill="currentColor"/><rect x="86" y="10" width="6" height="47" fill="currentColor"/>'
  + '<rect x="4" y="6" width="92" height="6" rx="3" fill="currentColor"/>';
const bars = (x0, x1, y0, y1, n, w = 2.2) => Array.from({ length: n }, (_, i) => {
  const x = x0 + ((i + 1) * (x1 - x0)) / (n + 1) - w / 2;
  return `<rect x="${x.toFixed(1)}" y="${y0}" width="${w}" height="${y1 - y0}" fill="currentColor" opacity=".6"/>`;
}).join('');
const box = (x, y, w, h, t = 4) => `<path d="M${x} ${y}h${w}v${h}h${-w}z M${x + t} ${y + t}v${h - 2 * t}h${w - 2 * t}v${-(h - 2 * t)}z" fill="currentColor" fill-rule="evenodd"/>`;

export const THUMBS = {
  // Types d'ouvrage
  guardrail: FLOOR
    + '<path d="M11 57V20a12 12 0 0 1 12-12h54a12 12 0 0 1 12 12v37" fill="none" stroke="currentColor" stroke-width="6"/>'
    + '<rect x="47" y="11" width="6" height="46" fill="currentColor"/><rect x="14" y="32" width="72" height="3" fill="currentColor" opacity=".8"/>'
    + '<rect x="14" y="44" width="72" height="9" fill="currentColor" opacity=".5"/>',
  gate: FLOOR + '<rect x="10" y="6" width="9" height="51" fill="currentColor"/><rect x="81" y="6" width="9" height="51" fill="currentColor"/>'
    + box(22, 9, 56, 44) + bars(26, 74, 13, 49, 6),
  door: FLOOR + '<rect x="20" y="2" width="60" height="55" fill="none" stroke="currentColor" stroke-width="4"/>'
    + '<rect x="27" y="8" width="46" height="47" fill="currentColor" opacity=".35"/>' + box(27, 8, 46, 47, 3)
    + '<rect x="64" y="30" width="6" height="3" fill="currentColor"/>',
  frame: box(12, 6, 76, 48, 5) + '<rect x="17" y="28" width="66" height="4" fill="currentColor"/>',
  stairs: FLOOR + '<path d="M10 57h16v-10h16v-10h16v-10h16v-10h16" fill="none" stroke="currentColor" stroke-width="4"/>',
  doubleGate: FLOOR + '<rect x="6" y="6" width="7" height="51" fill="currentColor"/><rect x="87" y="6" width="7" height="51" fill="currentColor"/>'
    + box(15, 10, 34, 42, 3) + box(51, 10, 34, 42, 3) + bars(18, 46, 13, 49, 4) + bars(54, 82, 13, 49, 4),
  doubleDoor: FLOOR + '<rect x="14" y="2" width="72" height="55" fill="none" stroke="currentColor" stroke-width="4"/>'
    + '<rect x="20" y="8" width="29" height="47" fill="currentColor" opacity=".35"/>' + box(20, 8, 29, 47, 3)
    + '<rect x="51" y="8" width="29" height="47" fill="currentColor" opacity=".35"/>' + box(51, 8, 29, 47, 3)
    + '<rect x="48" y="8" width="4" height="47" fill="currentColor"/><rect x="41" y="30" width="5" height="3" fill="currentColor"/>',
  unequalDoor: FLOOR + '<rect x="14" y="2" width="72" height="55" fill="none" stroke="currentColor" stroke-width="4"/>'
    + '<rect x="20" y="8" width="40" height="47" fill="currentColor" opacity=".35"/>' + box(20, 8, 40, 47, 3)
    + '<rect x="62" y="8" width="18" height="47" fill="currentColor" opacity=".35"/>' + box(62, 8, 18, 47, 3)
    + '<rect x="59" y="8" width="4" height="47" fill="currentColor"/><rect x="52" y="30" width="5" height="3" fill="currentColor"/>',
  pieces: '<rect x="8" y="10" width="84" height="7" fill="currentColor"/><rect x="8" y="26" width="60" height="7" fill="currentColor" opacity=".8"/>'
    + '<rect x="8" y="42" width="38" height="7" fill="currentColor" opacity=".6"/><rect x="56" y="40" width="22" height="12" fill="currentColor" opacity=".4"/>',

  // Garde-corps : modèles et briques
  industrial: FLOOR
    + '<path d="M11 57V20a12 12 0 0 1 12-12h54a12 12 0 0 1 12 12v37" fill="none" stroke="currentColor" stroke-width="6"/>'
    + '<rect x="47" y="11" width="6" height="46" fill="currentColor"/><rect x="14" y="32" width="72" height="3" fill="currentColor" opacity=".8"/>'
    + '<rect x="14" y="44" width="72" height="9" fill="currentColor" opacity=".5"/>',
  building: RAIL_FRAME + '<rect x="14" y="48" width="72" height="4" fill="currentColor" opacity=".8"/>' + bars(14, 86, 12, 48, 8, 2.5),
  custom: FLOOR
    + '<rect x="8" y="10" width="6" height="47" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3"/>'
    + '<rect x="86" y="10" width="6" height="47" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3"/>'
    + '<rect x="4" y="5" width="92" height="6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3"/>'
    + '<path d="M50 24v18M41 33h18" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
  subBar: RAIL_FRAME + '<rect x="14" y="30" width="72" height="3" rx="1.5" class="hl" fill="currentColor"/>',
  subTube: RAIL_FRAME + '<rect x="14" y="29" width="72" height="5" rx="2.5" class="hl" fill="currentColor"/>',
  plinth150: RAIL_FRAME + '<rect x="14" y="43" width="72" height="11" class="hl" fill="currentColor"/>',
  plinth100: RAIL_FRAME + '<rect x="14" y="47" width="72" height="7" class="hl" fill="currentColor"/>',
  empty: RAIL_FRAME,
  elbow: FLOOR + '<path d="M20 57V30a18 18 0 0 1 18-18h56" fill="none" stroke="currentColor" stroke-width="8"/>'
    + '<path d="M20 30a18 18 0 0 1 18-18" fill="none" class="hl" stroke="currentColor" stroke-width="8"/>',
  fishmouth: FLOOR + '<rect x="16" y="14" width="8" height="43" fill="currentColor"/><rect x="12" y="8" width="84" height="8" rx="4" fill="currentColor"/>',
  miterCorner: FLOOR + '<path d="M16 57V8h80v8H24v41z" fill="currentColor"/>',
  bent: FLOOR + '<path d="M20 57V40a28 28 0 0 1 28-28h46" fill="none" stroke="currentColor" stroke-width="8"/>',

  // Cadres : assemblages, remplissages, divisions
  miter: '<path d="M14 6h72l-8 8H22z" fill="currentColor"/><path d="M14 54h72l-8-8H22z" fill="currentColor"/>'
    + '<path d="M14 6v48l8-8V14z" fill="currentColor" opacity=".6"/><path d="M86 6v48l-8-8V14z" fill="currentColor" opacity=".6"/>',
  stilesThrough: '<rect x="14" y="6" width="8" height="48" fill="currentColor"/><rect x="78" y="6" width="8" height="48" fill="currentColor"/>'
    + '<rect x="23" y="6" width="54" height="8" fill="currentColor" opacity=".6"/><rect x="23" y="46" width="54" height="8" fill="currentColor" opacity=".6"/>',
  railsThrough: '<rect x="14" y="6" width="72" height="8" fill="currentColor"/><rect x="14" y="46" width="72" height="8" fill="currentColor"/>'
    + '<rect x="14" y="15" width="8" height="30" fill="currentColor" opacity=".6"/><rect x="78" y="15" width="8" height="30" fill="currentColor" opacity=".6"/>',
  infillNone: box(14, 6, 72, 48, 5),
  infillBars: box(14, 6, 72, 48, 5) + bars(19, 81, 11, 49, 7),
  infillSheet: '<rect x="14" y="6" width="72" height="48" fill="currentColor" opacity=".35"/>' + box(14, 6, 72, 48, 5),
  rail0: box(14, 6, 72, 48, 5),
  rail1: box(14, 6, 72, 48, 5) + '<rect x="19" y="28" width="62" height="4" fill="currentColor"/>',
  posts: FLOOR + '<rect x="10" y="8" width="10" height="49" class="hl" fill="currentColor"/><rect x="80" y="8" width="10" height="49" class="hl" fill="currentColor"/>' + box(23, 12, 54, 40, 3),
  noPosts: FLOOR + box(23, 12, 54, 40, 3) + '<rect x="10" y="8" width="10" height="49" fill="none" stroke="currentColor" stroke-dasharray="3 3"/><rect x="80" y="8" width="10" height="49" fill="none" stroke="currentColor" stroke-dasharray="3 3"/>',
  tube: '<rect x="30" y="10" width="40" height="40" fill="currentColor"/><rect x="35" y="15" width="30" height="30" fill="#fff"/>',
  bar: '<rect x="38" y="18" width="24" height="24" fill="currentColor"/>',
  round: '<circle cx="50" cy="30" r="12" fill="currentColor"/>',
  upn: '<path d="M30 8h40v10H40v24h30v10H30z" fill="currentColor"/>',
  ibeam: '<path d="M28 8h44v8H54v28h18v8H28v-8h18V16H28z" fill="currentColor"/>',
  hbeam: '<path d="M24 8h52v8H54v28h22v8H24v-8h22V16H24z" fill="currentColor"/>',
  upnFlat: '<path d="M14 22h72v6H14z M14 28h6v10h-6z M80 28h6v10h-6z" fill="currentColor"/>',
  upnEdge: '<path d="M36 8h28v6H44v32h20v6H36z" fill="currentColor"/>',
  infillRails: box(10, 6, 80, 48, 4) + '<rect x="14" y="17" width="72" height="3" fill="currentColor" opacity=".6"/><rect x="14" y="28" width="72" height="3" fill="currentColor" opacity=".6"/><rect x="14" y="39" width="72" height="3" fill="currentColor" opacity=".6"/>',
  angle: '<path d="M30 10h8v32h32v8H30z" fill="currentColor"/>',
  sheetT: '<rect x="12" y="26" width="76" height="8" fill="currentColor"/>',
};

export const thumb = (name) => `<svg viewBox="0 0 100 60" aria-hidden="true">${THUMBS[name] ?? ''}</svg>`;
