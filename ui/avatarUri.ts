// Which avatar URIs can React Native's <Image> actually show.

/** RN cannot render these; treat as no-image so the fallback shows. */
export function isRenderable(uri: string | null | undefined): uri is string {
  if (!uri) {
    return false;
  }
  // SVG data URIs and bare SVG markup are not renderable by <Image>.
  if (/^data:image\/svg\+xml/i.test(uri) || uri.trimStart().startsWith('<svg')) {
    return false;
  }
  // Gravatar's stand-in images (mystery person, blank) read as a broken avatar.
  if (/[?&]d=(mm|mystery|blank|404)\b/i.test(uri) || uri.includes('gravatar.com/avatar/00000000')) {
    return false;
  }
  return true;
}
