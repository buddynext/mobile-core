/**
 * RichText's pure half: the site's sanitized HTML subset -> a small block tree, plain-text
 * linkifying, and the link decision. No react-native, so node jest covers all of it.
 *
 * Handled: p, br, strong/b, em/i, code, pre, a, ul/ol/li, blockquote, h1-h6, img.
 * Container tags (div, figure, section, span, ...) keep their content; script, style,
 * iframe and similar drop theirs. This is a renderer for HTML the plugin already sanitized,
 * not a sanitizer: links and images still pass the kit's URL checks before they are used.
 */

import { externalUrl, resolveWebsiteUrl } from '../web/resolveWebsiteUrl';
import { systemLinkUrl } from './openSystemLinkModel';

export type RichInline =
  | { kind: 'text'; text: string }
  | { kind: 'br' }
  | { kind: 'strong' | 'em' | 'code'; children: RichInline[] }
  | { kind: 'link'; href: string; children: RichInline[] };

export type RichBlock =
  | { kind: 'paragraph'; children: RichInline[] }
  | { kind: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: RichInline[] }
  /** <pre>: the text exactly as written, whitespace and newlines kept. */
  | { kind: 'code'; text: string }
  | { kind: 'list'; ordered: boolean; items: RichBlock[][] }
  | { kind: 'quote'; children: RichBlock[] }
  | { kind: 'image'; src: string; alt: string; width?: number; height?: number; aspectRatio?: number };

type El = { tag: string; attrs: Record<string, string>; children: Node[] };
type Node = string | El;

const VOID = new Set(['br', 'img', 'hr', 'wbr', 'input', 'source', 'meta', 'link']);
const DROP = new Set(['script', 'style', 'iframe', 'noscript', 'svg', 'template', 'head', 'object', 'video', 'audio', 'select', 'textarea', 'button', 'form']);
const BLOCK = new Set([
  'p', 'div', 'section', 'article', 'figure', 'figcaption', 'header', 'footer', 'main', 'aside', 'nav', 'pre',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'img', 'hr', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'dl', 'dt', 'dd',
]);

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·', times: '×',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

const NAME_KEY = /(^|_|nick)name$/;

/**
 * An answer with every name field (`name`, `display_name`, `nickname`...) as it was typed: WordPress stores "Bea & Co"
 * as "Bea &amp; Co" and sends it that way. The result is text, never HTML. Copies, because `withConditional` keeps the
 * answer it was given for the next "unchanged": add it as a response interceptor after that one.
 */
export function withPlainNames<T>(value: T): T {
  if (Array.isArray(value)) return value.map(withPlainNames) as T;
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [key, typeof v === 'string' && NAME_KEY.test(key) ? decodeEntities(v) : withPlainNames(v)]),
  ) as T;
}

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    attrs[(m[1] ?? '').toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

/** A tolerant tree builder: unknown closers are ignored, unclosed tags close at the end. */
function parseTree(html: string): Node[] {
  const root: El = { tag: '#root', attrs: {}, children: [] };
  const stack: El[] = [root];
  const re = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</g;
  let m: RegExpExecArray | null;
  let dropping: string | null = null;
  let depth = 0;
  while ((m = re.exec(html))) {
    const token = m[0];
    const tag = m[1]?.toLowerCase();
    const closing = token.startsWith('</');
    if (dropping) {
      // Skip everything inside a dropped element, counting nested ones of the same tag.
      if (tag === dropping) depth += closing ? -1 : 1;
      if (depth === 0) dropping = null;
      continue;
    }
    if (token.startsWith('<!--')) continue;
    if (!tag) {
      stack[stack.length - 1]!.children.push(decodeEntities(token));
      continue;
    }
    if (closing) {
      const at = stack.map((e) => e.tag).lastIndexOf(tag);
      if (at > 0) stack.length = at;
      continue;
    }
    if (DROP.has(tag)) {
      if (!/\/\s*$/.test(m[2] ?? '')) {
        dropping = tag;
        depth = 1;
      }
      continue;
    }
    const top = stack[stack.length - 1]!;
    // A new <li> or <p> closes an open one at the same level (HTML's implied end tags).
    if ((tag === 'li' || tag === 'p') && top.tag === tag) stack.pop();
    const el: El = { tag, attrs: parseAttrs(m[2] ?? ''), children: [] };
    stack[stack.length - 1]!.children.push(el);
    if (!VOID.has(tag) && !/\/\s*$/.test(m[2] ?? '')) stack.push(el);
  }
  return root.children;
}

function hasBlock(node: Node): boolean {
  return typeof node !== 'string' && (BLOCK.has(node.tag) || node.children.some(hasBlock));
}

function inlines(nodes: Node[]): RichInline[] {
  const out: RichInline[] = [];
  for (const node of nodes) {
    if (typeof node === 'string') {
      out.push({ kind: 'text', text: node.replace(/[ \t\n\r\f]+/g, ' ') });
    } else if (node.tag === 'br') {
      out.push({ kind: 'br' });
    } else if (node.tag === 'strong' || node.tag === 'b') {
      out.push({ kind: 'strong', children: inlines(node.children) });
    } else if (node.tag === 'em' || node.tag === 'i') {
      out.push({ kind: 'em', children: inlines(node.children) });
    } else if (node.tag === 'code' || node.tag === 'kbd' || node.tag === 'samp') {
      out.push({ kind: 'code', children: inlines(node.children) });
    } else if (node.tag === 'a' && node.attrs.href) {
      out.push({ kind: 'link', href: node.attrs.href, children: inlines(node.children) });
    } else if (node.tag !== 'img' && node.tag !== 'hr') {
      out.push(...inlines(node.children));
    }
  }
  return out;
}

/** Trim the paragraph's outer whitespace and the space after each line break; null when nothing is left. */
function tidy(children: RichInline[]): RichInline[] | null {
  const trimEdge = (list: RichInline[], end: boolean): void => {
    const i = end ? list.length - 1 : 0;
    const node = list[i];
    if (!node) return;
    if (node.kind === 'text') {
      node.text = end ? node.text.replace(/ +$/, '') : node.text.replace(/^ +/, '');
      if (!node.text) {
        list.splice(i, 1);
        trimEdge(list, end);
      }
    } else if (node.kind !== 'br') {
      trimEdge(node.children, end);
    }
  };
  trimEdge(children, false);
  trimEdge(children, true);
  children.forEach((node, i) => {
    const next = children[i + 1];
    if (node.kind === 'br' && next?.kind === 'text') next.text = next.text.replace(/^ +/, '');
  });
  const visible = (n: RichInline): boolean => (n.kind === 'text' ? n.text.trim() !== '' : n.kind === 'br' ? false : n.children.some(visible));
  return children.some(visible) ? children : null;
}

function numberAttr(value: string | undefined): number {
  const n = Number.parseFloat(value ?? '');
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** A <pre>'s text as written: <br> is a newline, other tags keep only their text. */
function rawText(nodes: Node[]): string {
  return nodes.map((n) => (typeof n === 'string' ? n : n.tag === 'br' ? '\n' : rawText(n.children))).join('');
}

function blocks(nodes: Node[]): RichBlock[] {
  const out: RichBlock[] = [];
  let pending: Node[] = [];
  const flush = () => {
    const children = tidy(inlines(pending));
    if (children) out.push({ kind: 'paragraph', children });
    pending = [];
  };
  for (const node of nodes) {
    if (typeof node === 'string' || !hasBlock(node)) {
      pending.push(node);
      continue;
    }
    flush();
    const { tag } = node;
    if (/^h[1-6]$/.test(tag)) {
      const children = tidy(inlines(node.children));
      if (children) out.push({ kind: 'heading', level: Number(tag[1]) as 1 | 2 | 3 | 4 | 5 | 6, children });
    } else if (tag === 'pre') {
      // HTML drops one newline right after <pre>; the trailing one is just the closing tag's line.
      const text = rawText(node.children).replace(/^\r?\n/, '').replace(/\s+$/, '');
      if (text.trim()) out.push({ kind: 'code', text });
    } else if (tag === 'ul' || tag === 'ol') {
      const items = node.children
        .filter((c) => typeof c !== 'string' || c.trim() !== '')
        .map((c) => blocks(typeof c !== 'string' && c.tag === 'li' ? c.children : [c]))
        .filter((item) => item.length > 0);
      if (items.length) out.push({ kind: 'list', ordered: tag === 'ol', items });
    } else if (tag === 'blockquote') {
      const children = blocks(node.children);
      if (children.length) out.push({ kind: 'quote', children });
    } else if (tag === 'img') {
      const src = node.attrs.src;
      if (src) {
        const w = numberAttr(node.attrs.width);
        const h = numberAttr(node.attrs.height);
        out.push({ kind: 'image', src, alt: node.attrs.alt ?? '', ...(w ? { width: w } : {}), ...(h ? { height: h } : {}), ...(w && h ? { aspectRatio: w / h } : {}) });
      }
    } else {
      // Containers (div, figure, p holding an image, a link around an image): their content, as blocks.
      out.push(...blocks(node.children));
    }
  }
  flush();
  return out;
}

/** The block tree for one HTML string. */
export function parseRichHtml(html: string): RichBlock[] {
  return blocks(parseTree(html ?? ''));
}

/** Plain text: one paragraph per blank-line-separated chunk, single newlines kept as line breaks. */
export function parsePlainText(text: string): RichBlock[] {
  return (text ?? '')
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => ({
      kind: 'paragraph' as const,
      children: chunk.split('\n').flatMap((line, i): RichInline[] => (i ? [{ kind: 'br' }, { kind: 'text', text: line }] : [{ kind: 'text', text: line }])),
    }));
}

function inlineText(nodes: RichInline[]): string {
  return nodes.map((n) => (n.kind === 'text' ? n.text : n.kind === 'br' ? '\n' : inlineText(n.children))).join('');
}

function blocksText(list: RichBlock[]): string {
  return list
    .map((b) => {
      if (b.kind === 'paragraph' || b.kind === 'heading') return inlineText(b.children);
      if (b.kind === 'quote') return blocksText(b.children);
      if (b.kind === 'code') return b.text;
      if (b.kind === 'list') return b.items.map((item, i) => `${b.ordered ? `${i + 1}.` : '•'} ${blocksText(item)}`).join('\n');
      return b.alt;
    })
    .filter(Boolean)
    .join('\n\n');
}

/** Server HTML as plain text (previews, notifications, share text): tags gone, entities decoded, paragraphs kept. */
export function htmlToText(html: string): string {
  return blocksText(parseRichHtml(html)).replace(/\u00a0/g, ' ').trim();
}

/**
 * The URL a paragraph is made of, or null: one bare URL alone, or one link whose text is its own
 * href. Apps show a link card for it. Not checked here: pass it through `linkTarget` first.
 */
export function soleUrl(children: RichInline[]): string | null {
  if (children.length !== 1) return null;
  const node = children[0];
  if (!node) return null;
  if (node.kind === 'text') {
    const text = node.text.trim();
    return text.match(TEXT_URL)?.[0] === text ? text : null;
  }
  if (node.kind === 'link') return inlineText(node.children).trim() === node.href.trim() ? node.href.trim() : null;
  return null;
}

/** An http(s) URL in plain text; trailing sentence punctuation stays outside ("see https://x.com." links the URL). */
export const TEXT_URL = /https?:\/\/[^\s<]*[^\s<.,;:!?)"'\]]/;

/** The first http(s) URL in a plain-text body, or null. */
export function firstUrl(text: string): string | null {
  return text.match(TEXT_URL)?.[0] ?? null;
}

export type TextSegment =
  | { kind: 'text'; text: string }
  | { kind: 'url'; text: string }
  | { kind: 'email'; text: string }
  | { kind: 'hashtag'; text: string; value: string }
  | { kind: 'mention'; text: string; value: string };

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
const HASHTAG = /#[\p{L}\p{N}_]+/u;
const MENTION = /@[A-Za-z0-9_][A-Za-z0-9_.-]*[A-Za-z0-9_]|@[A-Za-z0-9_]/;
// URL first so https://x.com/page#section stays one link; email before mention so a@b.com is not a mention.
const TOKEN = new RegExp(`(${TEXT_URL.source}|${EMAIL.source}|${HASHTAG.source}|${MENTION.source})`, 'gu');

/** Split plain text into text, links, emails and (when asked for) #hashtags and @mentions. */
export function linkifyText(text: string, opts: { hashtags?: boolean; mentions?: boolean } = {}): TextSegment[] {
  const out: TextSegment[] = [];
  const push = (seg: TextSegment) => {
    const last = out[out.length - 1];
    if (seg.kind === 'text' && last?.kind === 'text') last.text += seg.text;
    else if (seg.text) out.push(seg);
  };
  text.split(TOKEN).forEach((part, i) => {
    if (i % 2 === 0) return push({ kind: 'text', text: part });
    if (/^https?:\/\//.test(part)) return push({ kind: 'url', text: part });
    if (part[0] === '#') return push(opts.hashtags ? { kind: 'hashtag', text: part, value: part.slice(1).toLowerCase() } : { kind: 'text', text: part });
    if (part[0] === '@') return push(opts.mentions ? { kind: 'mention', text: part, value: part.slice(1) } : { kind: 'text', text: part });
    return push({ kind: 'email', text: part });
  });
  return out;
}

export type LinkTarget = { kind: 'system'; url: string } | { kind: 'web'; url: string } | null;

/** System schemes a content link may open when the app opts in. otpauth: is never one of them. */
export type ContentScheme = 'mailto' | 'tel' | 'sms' | 'maps';

/** Content links open mail only, unless the app opts in to more. */
export const DEFAULT_CONTENT_SCHEMES: readonly ContentScheme[] = ['mailto'];

function contentScheme(raw: string): ContentScheme | null {
  const scheme = raw.match(/^([a-z][a-z0-9+.-]*):/i)?.[1]?.toLowerCase();
  if (scheme === 'mailto' || scheme === 'tel' || scheme === 'sms') return scheme;
  return scheme === 'geo' || scheme === 'maps' ? 'maps' : null;
}

/**
 * What a link in member-written content does: http(s) opens in the in-app browser (a relative
 * href resolves on `siteUrl`); mailto:, and tel:/sms:/maps only when listed in `allowed`, go to
 * the OS. Everything else is no link at all. otpauth: is never opened from content: a post must
 * not be able to plant a 2FA secret in the member's authenticator. https map links stay web
 * links unless 'maps' is allowed.
 */
export function linkTarget(
  href: string,
  os: string,
  siteUrl?: string,
  allowed: readonly ContentScheme[] = DEFAULT_CONTENT_SCHEMES
): LinkTarget {
  const raw = href.trim();
  const scheme = contentScheme(raw);
  if (scheme) {
    return allowed.includes(scheme) && systemLinkUrl(raw, os) ? { kind: 'system', url: raw } : null;
  }
  if (allowed.includes('maps') && /^https:/i.test(raw) && systemLinkUrl(raw, os)) {
    return { kind: 'system', url: raw };
  }
  const web = raw.startsWith('#') ? null : absoluteUrl(raw, siteUrl);
  return web ? { kind: 'web', url: web } : null;
}

/** http(s) anywhere, or a scheme-less path resolved on `siteUrl`; null otherwise. */
function absoluteUrl(raw: string, siteUrl?: string): string | null {
  return externalUrl(raw) ?? (siteUrl && !/^[a-z][a-z0-9+.-]*:/i.test(raw) ? resolveWebsiteUrl(siteUrl, raw) : null);
}

/** An image's URL: http(s) anywhere, or a relative path on `siteUrl`; null otherwise. */
export function imageUrl(src: string, siteUrl?: string): string | null {
  return absoluteUrl(src.trim(), siteUrl);
}
