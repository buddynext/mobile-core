/**
 * RichText — the site's sanitized HTML (or plain text) as native text. Pure JS, no WebView.
 *
 * Renders p, br, strong/b, em/i, a, ul/ol/li, blockquote, h2-h4 and img (CachedImage). Links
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
 * A body that is one paragraph renders as a single <Text>, so it sits inside a card like
 * plain text and a tap outside a link falls through to the card.
 */

import { Fragment, useMemo, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { useColors } from '../theme/ThemeProvider';
import { radius, space, type } from '../theme/tokens';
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
  type ContentScheme,
  type RichBlock,
  type RichInline,
} from './richTextModel';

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
  /** Base style for body text (colour, size). */
  style?: StyleProp<TextStyle>;
}

const HEADING = { 2: type.title3, 3: type.headline, 4: type.callout } as const;

export function RichText({
  html,
  text,
  siteUrl,
  onLinkPress,
  onHashtag,
  onMention,
  systemSchemes = DEFAULT_CONTENT_SCHEMES,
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
        case 'paragraph':
          return <Text key={k} style={[styles.body, { color: ink }, style]}>{renderInlines(block.children, k)}</Text>;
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
        case 'image': {
          const uri = imageUrl(block.src, siteUrl);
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
});
