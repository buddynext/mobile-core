/**
 * Stored HTML in and out of an edit box, for routes that run wp_kses_post() on what they get: a typed "a<b & c" sent
 * raw is stored as "a", while real markup from the website (<em>, a link, an image) must stay markup. Plain-text
 * fields (titles) do not need this.
 */

// The tags the site keeps (wp_kses_post's list, plus iframe and source, which sites add for embeds). A "<" before any
// other name ("Array<string>", "5<6") is text the site would strip.
const KEPT_TAGS =
  'a|abbr|acronym|address|area|article|aside|audio|b|bdo|big|blockquote|br|button|caption|cite|code|col|colgroup|data|' +
  'dd|del|details|dfn|dialog|div|dl|dt|em|fieldset|figcaption|figure|font|footer|h[1-6]|header|hgroup|hr|i|iframe|img|' +
  'ins|kbd|label|legend|li|main|map|mark|menu|meter|nav|object|ol|p|pre|progress|q|rb|rp|rt|rtc|ruby|s|samp|search|' +
  'section|small|source|span|strike|strong|sub|summary|sup|table|tbody|td|textarea|tfoot|th|thead|time|title|tr|track|' +
  'tt|u|ul|var|video|wbr';
// Attributes are name="value", or one of the few stored without a value. Not any bare word, or "a <b and c> d" would
// read as a tag and lose its text.
const ATTR = String.raw`\s+(?:[a-zA-Z_:][-a-zA-Z0-9_:.]*\s*=\s*(?:"[^"]*"|'[^']*')|allowfullscreen|controls|open|reversed|loop|muted|autoplay|playsinline)`;
const KEPT_MARKUP = new RegExp(String.raw`<(?!!--|/?(?:${KEPT_TAGS})(?:${ATTR})*\s*/?>)`, 'gi');
const KEPT_TAG = new RegExp(String.raw`<(?:!--|/?(?:${KEPT_TAGS})(?:${ATTR})*\s*/?>)`, 'gi');

/**
 * Stored HTML as the edit box shows it: tags stay, so a link or <em> survives an edit; the text between them is
 * decoded, except where decoding would make text that reads as a kept tag (a stored "&lt;b&gt;" stays encoded, or the
 * save would turn it into real bold) or as an entity (a stored "&amp;lt;" stays, or the save would turn it into "<").
 */
export function toEditable(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .split(/(<[^>]*>)/)
    .map((part) =>
      part.startsWith('<')
        ? part
        : part
            .replace(/&(quot|apos|nbsp);|&#0?39;/g, (m) => (m === '&nbsp;' ? ' ' : m === '&quot;' ? '"' : "'"))
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(KEPT_TAG, (tag) => tag.replace(/</g, '&lt;').replace(/>/g, '&gt;'))
            // "AT&amp;T" shows as typed; only an "&amp;" that would read back as an entity ("&amp;lt;") stays.
            .replace(/&amp;(?!(?:[a-z][a-z0-9]*|#[0-9]+|#x[0-9a-f]+);)/gi, '&')
    )
    .join('')
    .trim();
}

/** The inverse for a typed "<": one that opens a tag the site keeps stays markup, any other is sent as &lt;. */
export function toStored(text: string): string {
  return text.replace(KEPT_MARKUP, '&lt;');
}
