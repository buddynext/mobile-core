/**
 * The one long text box of a page (new post, edit post, a discussion). It grows with the text until it fills the
 * space above the keyboard, then scrolls inside itself: iOS follows the cursor inside a box, never in the page
 * around it, so a box that kept growing put the line being typed behind the keyboard.
 *
 * `page` goes on the ScrollView, `box` on the TextInput, which must be a direct child of it.
 */
import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

/** Never smaller than a few lines, even at the largest text on a small phone. */
const LEAST = 120;

export function writingBoxSize(minHeight: number, page: number, top: number): { minHeight: number; maxHeight?: number } {
  if (!page) {
    return { minHeight };
  }
  const maxHeight = Math.max(LEAST, Math.floor(page - top));
  return { minHeight: Math.min(minHeight, maxHeight), maxHeight };
}

export function useWritingBox(minHeight: number) {
  const [page, setPage] = useState(0);
  const [top, setTop] = useState(0);
  return {
    page: { onLayout: (e: LayoutChangeEvent) => setPage(e.nativeEvent.layout.height) },
    box: { onLayout: (e: LayoutChangeEvent) => setTop(e.nativeEvent.layout.y) },
    size: writingBoxSize(minHeight, page, top),
  };
}
