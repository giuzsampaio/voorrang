// Text as outlines. Glyph data comes from glyphs.json (Overpass Bold, SIL OFL 1.1; see
// extract-glyphs.mjs). Every letter and digit therefore looks identical on every device.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { n } from './svg.mjs';

const F = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'glyphs.json'), 'utf8'));
export const CAP = F.cap / F.em;   // cap height as a fraction of the font size
export const XH = F.xh / F.em;

// Per-document state: in "use" mode repeated glyphs are stored once in <defs> (keeps big
// direction signs under the size limit). Ids are prefixed with the sign code.
let ctx = { mode: 'plain', prefix: '', defs: new Map() };
export function beginDoc(prefix, mode = 'plain') { ctx = { mode, prefix: prefix.replace(/[^A-Za-z0-9]/g, ''), defs: new Map() }; }
export function endDoc() {
  if (!ctx.defs.size) return '';
  return `<defs>${[...ctx.defs.values()].join('')}</defs>`;
}

const glyph = ch => F.glyphs[ch] || F.glyphs['?'];

export function measure(str, size, spacing = 0) {
  let w = 0;
  for (const ch of str) w += glyph(ch).a;
  return (w / F.em) * size + spacing * size * Math.max(0, [...str].length - 1);
}

// text(str, {x, y (baseline), size, anchor: start|middle|end, fill, spacing (em), skew (deg, for italics), maxW})
export function text(str, { x = 0, y = 0, size = 20, anchor = 'start', fill = '#fff', spacing = 0, skew = 0, maxW, rot = 0 } = {}) {
  let sx = 1;
  let w = measure(str, size, spacing);
  if (maxW && w > maxW) { sx = maxW / w; w = maxW; }
  const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const k = size / F.em;
  let tf = '';
  if (rot) tf += `rotate(${n(rot)} ${n(x)} ${n(y)}) `;
  tf += `translate(${n(x0)} ${n(y)})`;
  if (skew) tf += ` skewX(${n(-skew)})`;
  tf += ` scale(${+(k * sx).toFixed(4)} ${+k.toFixed(4)})`;
  let pen = 0, out = '';
  if (ctx.mode === 'use') {
    for (const ch of str) {
      const gl = glyph(ch);
      if (gl.p) {
        const id = `${ctx.prefix}g${ch.codePointAt(0)}`;
        if (!ctx.defs.has(id)) ctx.defs.set(id, `<path id="${id}" d="M${gl.p[0]} ${gl.p[1]}${gl.d}"/>`);
        out += `<use href="#${id}"${pen ? ` x="${pen}"` : ''}/>`;
      }
      pen += gl.a + Math.round(spacing * F.em);
    }
    return `<g fill="${fill}" transform="${tf}">${out}</g>`;
  }
  for (const ch of str) {
    const gl = glyph(ch);
    if (gl.p) out += `M${pen + gl.p[0]} ${gl.p[1]}${gl.d}`;
    pen += gl.a + Math.round(spacing * F.em);
  }
  return `<path fill="${fill}" transform="${tf}" d="${out}"/>`;
}

// y coordinate of the baseline so that capitals are vertically centred on cy
export const capBase = (cy, size) => cy + (CAP * size) / 2;
