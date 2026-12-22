/** MediaViewer: start index, counter, labels, adjustable steps, and the rendered stage. */
import type { ReactElement, ReactNode } from 'react';

jest.mock('react', () => {
  const actual = jest.requireActual('react');
  return {
    ...actual,
    useState: (init: unknown) => [typeof init === 'function' ? (init as () => unknown)() : init, () => {}],
    useRef: (v: unknown) => ({ current: v }),
  };
});
jest.mock('react-native', () => ({
  FlatList: 'FlatList',
  Modal: 'Modal',
  Platform: { OS: 'ios' },
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  Text: 'Text',
  View: 'View',
  StyleSheet: { create: (s: unknown) => s },
  useWindowDimensions: () => ({ width: 390, height: 844 }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: 'X' }));
jest.mock('./CachedImage', () => ({ CachedImage: 'CachedImage' }));
jest.mock('./Toast', () => ({ ToastProvider: 'ToastProvider' }));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => ({ stage: '#000000', stageInk: '#FFFFFF' }) }));
jest.mock('./uiStrings', () => {
  const actual = jest.requireActual('./uiStrings');
  return { ...actual, useUiStrings: () => actual.getUiStrings() };
});

import { MediaViewer } from './MediaViewer';
import { clampIndex, counterText, imageLabel, stepIndex } from './mediaViewerModel';

type El = ReactElement<Record<string, unknown>>;
function flat(node: ReactNode, out: El[] = []): El[] {
  if (Array.isArray(node)) node.forEach((n) => flat(n, out));
  else if (node && typeof node === 'object') {
    const el = node as El;
    out.push(el);
    if (typeof el.type === 'function') flat((el.type as (p: unknown) => ReactNode)(el.props), out);
    flat(el.props.children as ReactNode, out);
  }
  return out;
}

const images = [{ uri: 'https://a/1.jpg', alt: 'Sunset' }, { uri: 'https://a/2.jpg' }, { uri: 'https://a/3.jpg' }];

describe('mediaViewerModel', () => {
  it('keeps the start index inside the list', () => {
    expect(clampIndex(1, 3)).toBe(1);
    expect(clampIndex(9, 3)).toBe(2);
    expect(clampIndex(-1, 3)).toBe(0);
    expect(clampIndex(NaN, 3)).toBe(0);
    expect(clampIndex(2, 0)).toBe(0);
  });

  it('counts "1 / N", and hides the counter for one image', () => {
    expect(counterText(0, 3)).toBe('1 / 3');
    expect(counterText(0, 1)).toBe('');
  });

  it('labels each image with its alt text and position', () => {
    expect(imageLabel(images[0]!, 0, 3, 'Image {index} of {count}')).toBe('Sunset, Image 1 of 3');
    expect(imageLabel(images[1]!, 1, 3, 'Image {index} of {count}')).toBe('Image 2 of 3');
  });

  it('steps with the adjustable actions and stops at the ends', () => {
    expect(stepIndex(0, 3, 'increment')).toBe(1);
    expect(stepIndex(2, 3, 'increment')).toBeNull();
    expect(stepIndex(0, 3, 'decrement')).toBeNull();
    expect(stepIndex(1, 3, 'activate')).toBeNull();
  });
});

describe('MediaViewer', () => {
  const open = (extra = {}) => flat(MediaViewer({ visible: true, images, startIndex: 1, onClose: () => {}, ...extra }));

  it('opens on the tapped image with a counter, on a black stage', () => {
    const tree = open();
    expect(tree.find((e) => e.type === 'FlatList')?.props).toMatchObject({ horizontal: true, pagingEnabled: true, initialScrollIndex: 1 });
    expect(tree.find((e) => e.type === 'Text')?.props.children).toBe('2 / 3');
    expect(tree.some((e) => (e.props.style as { backgroundColor?: string }[] | undefined)?.[1]?.backgroundColor === '#000000')).toBe(true);
  });

  it('has a labelled 44pt close that calls onClose', () => {
    const onClose = jest.fn();
    const close = open({ onClose }).find((e) => e.type === 'Pressable' && e.props.accessibilityLabel === 'Close');
    expect(close).toBeDefined();
    (close!.props.onPress as () => void)();
    expect(onClose).toHaveBeenCalled();
  });

  it('zooms on iOS and labels each page for screen readers', () => {
    const list = open().find((e) => e.type === 'FlatList')!;
    const page = (list.props.renderItem as (a: { item: unknown; index: number }) => El)({ item: images[0], index: 0 });
    expect(page.props).toMatchObject({ maximumZoomScale: 3, accessibilityRole: 'image', accessibilityLabel: 'Sunset, Image 1 of 3' });
  });

  it('draws each action as a labelled 44pt button acting on the image on screen', () => {
    const onPress = jest.fn();
    const save = open({ actions: [{ label: 'Save', icon: () => null, onPress }] }).find((e) => e.type === 'Pressable' && e.props.accessibilityLabel === 'Save');
    expect(save).toBeDefined();
    (save!.props.onPress as () => void)();
    expect(onPress).toHaveBeenCalledWith(1);
  });

  it('holds its sheets and its own toasts inside the modal, only while open', () => {
    const sheet = { type: 'Sheet', props: {} } as unknown as El;
    const modal = MediaViewer({ visible: true, images, onClose: () => {}, children: sheet }) as El;
    const host = flat(modal.props.children as ReactNode).find((e) => e.type === 'ToastProvider');
    expect(flat(host!.props.children as ReactNode).some((e) => (e.type as unknown) === 'Sheet')).toBe(true);
    expect(flat(MediaViewer({ visible: false, images, onClose: () => {}, children: sheet })).some((e) => (e.type as unknown) === 'Sheet')).toBe(false);
  });

  it('renders nothing inside the modal while closed', () => {
    expect(flat(MediaViewer({ visible: false, images, onClose: () => {} })).some((e) => e.type === 'FlatList')).toBe(false);
  });
});
