// Builds the dark theme from the light styles, so new CSS gets a dark version without extra work.
// Every colour declaration is repeated under :root[data-theme="dark"] (changed or not) to keep the cascade order.
const DARK = ':root[data-theme="dark"]';
const COLOUR_PROPERTY = /^(color|fill|stroke|background(-color|-image)?|border(-(top|right|bottom|left))?(-color)?|outline(-color)?|accent-color|caret-color)$/;
const KEEP = /\.(brand-mark|avatar)\b|\.theme-toggle\S*>span/; // same colours in both themes
const COLOUR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|var\(--(ink|white|surface|green2?|paper)\)/gi;

const BASE = `${DARK}{color-scheme:dark;--ink:#ececee;--muted:#a1a1a8;--line:rgba(235,235,245,.14);--paper:#111413;--surface:#1c201e;--mint:#1d3328;--lime:#284234;--peach:#3a2a20;--blue:#1e2836;--green:#2f8a64;--green2:#267353;--shadow:0 8px 28px rgba(0,0,0,.45)}`;

function parse(value) {
  if (value.toLowerCase() === 'white') return [255, 255, 255, 1];
  if (value[0] === '#') {
    let hex = value.slice(1);
    if (hex.length < 6) hex = [...hex].map(c => c + c).join('');
    const n = i => parseInt(hex.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), hex.length === 8 ? n(6) / 255 : 1];
  }
  const [r, g, b, a = 1] = value.slice(value.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean).map(Number);
  return [r, g, b, a];
}

function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(h * 60), s, l];
}

const hsl = (h, s, l, a) => `hsla(${h},${Math.round(s * 100)}%,${Math.round(l * 1000) / 10}%,${a})`;

function convert(value, kind) {
  const name = /^var\(--([\w]+)\)$/i.exec(value)?.[1];
  if (name) {
    if (kind === 'text') return name.startsWith('green') ? '#74d3a5' : value;
    if (name === 'white') return 'var(--surface)';
    if (name === 'ink' && kind === 'surface') return '#2c312e';
    return value;
  }
  const rgba = parse(value);
  const [h, s, l] = toHsl(rgba);
  const a = rgba[3];
  const tinted = s > 0.2 && l < 0.975;
  if (kind === 'text') {
    if (l >= 0.75) return value;
    const next = l < 0.25 ? 0.91 : l < 0.5 ? 0.73 : 0.64;
    return hsl(h, Math.min(s, 0.55), next, a);
  }
  // Faint white overlays belong to areas that are already dark.
  if (l < 0.75 || a < 0.5) return value;
  if (kind === 'line') return hsl(h, Math.min(s, 0.18), 0.23, a);
  const next = l >= 0.975 ? 0.115 : tinted ? 0.17 : l >= 0.93 ? 0.145 : 0.2;
  return hsl(h, Math.min(s, tinted ? 0.3 : 0.07), next, a);
}

function splitTop(text, separator) {
  const parts = [];
  let depth = 0, quote = '', start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === quote && text[i - 1] !== '\\') quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === separator && !depth) { parts.push(text.slice(start, i)); start = i + 1; }
  }
  parts.push(text.slice(start));
  return parts.map(p => p.trim()).filter(Boolean);
}

function rules(css) {
  const found = [];
  let depth = 0, start = 0, open = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') { if (!depth++) open = i; }
    else if (css[i] === '}' && !--depth) {
      found.push([css.slice(start, open).trim(), css.slice(open + 1, i)]);
      start = i + 1;
    }
  }
  return found;
}

function transform(css) {
  let out = '';
  for (const [selector, body] of rules(css)) {
    if (selector.startsWith('@media')) {
      if (/\bprint\b/.test(selector)) continue;
      const inner = transform(body);
      if (inner) out += `${selector}{${inner}}`;
      continue;
    }
    if (selector.startsWith('@') || selector.startsWith(':root')) continue;
    const declarations = [];
    for (const declaration of splitTop(body, ';')) {
      const at = declaration.indexOf(':');
      const property = declaration.slice(0, at).trim().toLowerCase();
      if (!COLOUR_PROPERTY.test(property)) continue;
      let value = declaration.slice(at + 1).trim();
      const kind = /^(color|fill|stroke|caret-color)$/.test(property) ? 'text' : /^(border|outline)/.test(property) ? 'line' : 'surface';
      // Image addresses are left alone; only the colours around them change.
      if (!KEEP.test(selector)) value = value.split(/(url\((?:"[^"]*"|'[^']*'|[^)]*)\))/).map(part => part.startsWith('url(') ? part : part.replace(COLOUR, match => convert(match, kind))).join('');
      declarations.push(`${property}:${value}`);
    }
    if (declarations.length) out += `${splitTop(selector, ',').map(s => `${DARK} ${s}`).join(',')}{${declarations.join(';')}}`;
  }
  return out;
}

export function darkTheme(html) {
  const head = html.slice(0, html.indexOf('</head>'));
  const css = [...head.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  return BASE + transform(css);
}
