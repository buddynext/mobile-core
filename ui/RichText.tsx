/**
 * RichText — the site's sanitized HTML (or plain text) as native text. Pure JS, no WebView.
 *
 * Renders p, br, strong/b, em/i, code, pre, a, ul/ol/li, blockquote, h1-h6 and img (CachedImage). Links
 * go through the kit openers: http(s) to `openExternal` (a relative href resolves on
 * `siteUrl`), mailto: to `openSystemLink`. tel:, sms: and maps open only when listed in
 * `systemSchemes`; otpauth: and every other scheme render as plain text, because the HTML is
 * member-written.
 * `onLinkPress` sees every link first: return true to handle it in the app (a profile, a
 * hashtag page). Bare URLs and emails in text become links; #hashtags and @mentions do when
 * `onHashtag` / `onMention` is given.
 *
 *   <RichText html={post.content_html} siteUrl={siteUrl} onLinkPress={routeInApp} />
 *   <RichText text={body} style={styles.body} onHashtag={(slug) => router.push(`/hashtag/${slug}`)} />
 *
 * `renderImage` replaces the image drawing (a lightbox, a zoomable image); `renderLinkCard` gets
 * the URL of a paragraph that is only a link (a bare URL, or a link whose text is its URL) and
 * draws a preview card in its place. Both get only URLs that passed the checks above.
 *
 * A body that is one paragraph renders as a single <Text>, so it sits inside a card like
 * plain text and a tap outside a link falls through to the card.
 */

import { Fragment, useMemo, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { useColors } from '../theme/ThemeProvider';
import { radius, space, text as roles, type } from '../theme/tokens';
import { openExternal } from '../web/openOnWebsite';
import { CachedImage } from './CachedImage';
import { headingMaxScale } from './largeText';
import { openSystemLink } from './openSystemLink';
import {
  imageUrl,
  linkifyText,
  linkTarget,
  DEFAULT_CONTENT_SCHEMES,
  parsePlainText,
  parseRichHtml,
  soleUrl,
  type ContentScheme,
  type RichBlock,
  type RichInline,
} from './richTextModel';

/** An image in the content, for `renderImage`. `src` is already absolute and checked. */
export interface RichTextImage {
  src: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface RichTextProps {
  /** Sanitized HTML from the site (e.g. `content_html`). */
  html?: string;
  /** Plain text instead of HTML; newlines are kept. */
  text?: string;
  /** The connected site, so relative links and image paths resolve. */
  siteUrl?: string;
  /** Sees every link first (absolute URL); return true when the app handled it. */
  onLinkPress?: (url: string) => boolean | void;
  /** Makes #hashtags in text tappable; gets the lower-cased tag without '#'. */
  onHashtag?: (slug: string) => void;
  /** Makes @mentions in text tappable; gets the username without '@'. */
  onMention?: (username: string) => void;
  /**
   * System links this content may open (default `['mailto']`). Add 'tel', 'sms' or 'maps' only
   * for trusted content such as a listing's own contact block; others render as plain text.
   * otpauth: never opens from content.
   */
  systemSchemes?: readonly ContentScheme[];
  /** Draws an image instead of the default CachedImage. */
  renderImage?: (img: RichTextImage) => ReactNode;
  /** Draws a paragraph that is only one http(s) link (bare, or text equal to its URL), e.g. a preview card. */
  renderLinkCard?: (url: string) => ReactNode;
  /** Base style for body text (colour, size). */
  style?: StyleProp<TextStyle>;
}

// Content sits under a section title, so its headings never outgrow one.
const HEADING = { 1: roles.sectionTitle, 2: roles.sectionTitle, 3: roles.cardTitle, 4: roles.cardTitle, 5: type.body, 6: type.body } as const;
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

export function RichText({
  html,
  text,
  siteUrl,
  onLinkPress,
  onHashtag,
  onMention,
  systemSchemes = DEFAULT_CONTENT_SCHEMES,
  renderImage,
  renderLinkCard,
  style,
}: RichTextProps) {
  const colors = useColors();
  const tree = useMemo(() => (html !== undefined ? parseRichHtml(html) : parsePlainText(text ?? '')), [html, text]);

  const press = (href: string) => {
    const target = linkTarget(href, Platform.OS, siteUrl, systemSchemes);
    if (!target) return;
    if (onLinkPress?.(target.url) === true) return;
    void (target.kind === 'system' ? openSystemLink(target.url) : openExternal(target.url));
  };

  const link = (key: string, label: ReactNode, onPress: () => void) => (
    <Text key={key} accessibilityRole="link" onPress={onPress} suppressHighlighting style={[styles.link, { color: colors.accentInk }]}>
      {label}
    </Text>
  );

  const renderText = (value: string, key: string, inLink: boolean): ReactNode => {
    if (inLink) return value;
    return linkifyText(value, { hashtags: !!onHashtag, mentions: !!onMention }).map((seg, i) => {
      const k = `${key}.${i}`;
      if (seg.kind === 'text') return <Fragment key={k}>{seg.text}</Fragment>;
      if (seg.kind === 'url') return link(k, seg.text, () => press(seg.text));
      if (seg.kind === 'email') {
        const mail = `mailto:${seg.text}`;
        return linkTarget(mail, Platform.OS, siteUrl, systemSchemes) ? link(k, seg.text, () => press(mail)) : <Fragment key={k}>{seg.text}</Fragment>;
      }
      const { value } = seg;
      return link(k, seg.text, () => (seg.kind === 'hashtag' ? onHashtag?.(value) : onMention?.(value)));
    });
  };

  const renderInlines = (nodes: RichInline[], key: string, inLink = false): ReactNode[] =>
    nodes.map((node, i) => {
      const k = `${key}.${i}`;
      switch (node.kind) {
        case 'text':
          return <Fragment key={k}>{renderText(node.text, k, inLink)}</Fragment>;
        case 'br':
          return <Fragment key={k}>{'\n'}</Fragment>;
        case 'strong':
          return <Text key={k} style={styles.strong}>{renderInlines(node.children, k, inLink)}</Text>;
        case 'em':
          return <Text key={k} style={styles.em}>{renderInlines(node.children, k, inLink)}</Text>;
        case 'code':
          // No linkify inside code: `#include` is not a hashtag. A real <a> inside still links.
          return <Text key={k} style={[styles.mono, { backgroundColor: colors.surfaceSunken }]}>{renderInlines(node.children, k, true)}</Text>;
        case 'link':
          return linkTarget(node.href, Platform.OS, siteUrl, systemSchemes)
            ? link(k, renderInlines(node.children, k, true), () => press(node.href))
            : <Fragment key={k}>{renderInlines(node.children, k, inLink)}</Fragment>;
      }
    });

  const renderBlocks = (list: RichBlock[], key: string, ink: string): ReactNode[] =>
    list.map((block, i) => {
      const k = `${key}.${i}`;
      switch (block.kind) {
        case 'paragraph': {
          const sole = renderLinkCard ? soleUrl(block.children) : null;
          const target = sole ? linkTarget(sole, Platform.OS, siteUrl, systemSchemes) : null;
          if (target?.kind === 'web') return <Fragment key={k}>{renderLinkCard?.(target.url)}</Fragment>;
          return <Text key={k} style={[styles.body, { color: ink }, style]}>{renderInlines(block.children, k)}</Text>;
        }
        case 'heading':
          return (
            <Text
              key={k}
              accessibilityRole="header"
              maxFontSizeMultiplier={headingMaxScale(HEADING[block.level].fontSize)}
              style={[styles.heading, HEADING[block.level], { color: colors.ink }]}
            >
              {renderInlines(block.children, k)}
            </Text>
          );
        case 'list':
          return (
            <View key={k} style={styles.stack}>
              {block.items.map((item, n) => (
                <View key={`${k}.${n}`} style={styles.item}>
                  <Text style={[styles.body, styles.marker, { color: colors.ink2 }, style]} accessibilityElementsHidden importantForAccessibility="no">
                    {block.ordered ? `${n + 1}.` : '•'}
                  </Text>
                  <View style={[styles.itemBody, styles.stack]}>{renderBlocks(item, `${k}.${n}`, ink)}</View>
                </View>
              ))}
            </View>
          );
        case 'quote':
          return (
            <View key={k} style={[styles.quote, styles.stack, { borderColor: colors.line }]}>
              {renderBlocks(block.children, k, colors.ink2)}
            </View>
          );
        case 'code':
          return (
            <ScrollView key={k} horizontal style={[styles.pre, { backgroundColor: colors.surfaceSunken }]} contentContainerStyle={styles.preBody}>
              <Text style={[styles.mono, styles.preText, { color: colors.ink }]}>{block.text}</Text>
            </ScrollView>
          );
        case 'image': {
          const uri = imageUrl(block.src, siteUrl);
          if (uri && renderImage) {
            const { alt, width, height } = block;
            return <Fragment key={k}>{renderImage({ src: uri, alt, width, height })}</Fragment>;
          }
          return uri ? (
            <CachedImage
              key={k}
              uri={uri}
              aspectRatio={block.aspectRatio ?? 4 / 3}
              contentFit={block.aspectRatio ? 'cover' : 'contain'}
              borderRadius={radius.md}
              accessibilityLabel={block.alt || undefined}
              decorative={!block.alt}
            />
          ) : null;
        }
      }
    });

  const rendered = renderBlocks(tree, 'r', colors.ink);
  if (tree.length === 1 && tree[0]?.kind === 'paragraph') return <>{rendered}</>;
  return <View style={styles.stack}>{rendered}</View>;
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  body: { fontSize: type.body.fontSize, lineHeight: type.body.lineHeight },
  heading: { fontWeight: '700' },
  strong: { fontWeight: '700' },
  em: { fontStyle: 'italic' },
  link: { fontWeight: '600' },
  item: { flexDirection: 'row', gap: space.sm },
  marker: { minWidth: space.lg },
  itemBody: { flex: 1, minWidth: 0 },
  quote: { borderStartWidth: 3, paddingStart: space.md },
  // Code reads left to right in every locale.
  mono: { fontFamily: MONO, writingDirection: 'ltr' },
  pre: { borderRadius: radius.sm },
  preBody: { padding: space.md },
  preText: { fontSize: type.footnote.fontSize, lineHeight: type.footnote.lineHeight, textAlign: 'left' },
});
