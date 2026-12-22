/**
 * MediaViewer — the full-screen photo viewer: a post's gallery, an avatar, an attachment.
 *
 * Black stage in both schemes (photos read best on black, as in Instagram and Photos),
 * horizontal swipe between images, a "2 / 5" counter, a 44pt ✕ close, and pinch-zoom on iOS
 * through the native ScrollView zoom. Every image is a screen-reader element with its alt text
 * and position, and swipe up/down (adjustable) moves between images. Under RTL the pager
 * mirrors with the layout.
 *
 * shortcut: pinch-zoom is iOS-only (ScrollView zoom); the kit has no gesture-handler/reanimated
 * peer. Add Android/web zoom when the kit takes that peer.
 */

import { X } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { FlatList, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '../theme/ThemeProvider';
import { space, type } from '../theme/tokens';
import { drawIcon } from './drawIcon';
import { CachedImage } from './CachedImage';
import { clampIndex, counterText, imageLabel, stepIndex, type MediaViewerImage } from './mediaViewerModel';
import { ToastProvider } from './Toast';
import { useUiStrings } from './uiStrings';

export type { MediaViewerImage } from './mediaViewerModel';

export interface MediaViewerProps {
  visible: boolean;
  images: MediaViewerImage[];
  /** The image the member tapped. Default 0. */
  startIndex?: number;
  onClose: () => void;
  /** The image now on screen (e.g. to keep a carousel behind the viewer in step). */
  onIndexChange?: (index: number) => void;
  /** Icon buttons at the top end (e.g. Save, Share); each acts on the image on screen. */
  actions?: MediaViewerAction[];
  /** Sheets an action opens. Here and not beside the viewer: iOS shows no second modal from behind an open one. */
  children?: ReactNode;
}

export interface MediaViewerAction {
  /** Screen-reader label; the button shows only the icon. */
  label: string;
  icon: (props: { size: number; color: string }) => ReactNode;
  onPress: (index: number) => void;
}

const MAX_ZOOM = 3;

export function MediaViewer({ visible, images, startIndex = 0, onClose, onIndexChange, actions, children }: MediaViewerProps) {
  return (
    <Modal visible={visible} transparent={false} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* Mounted only while open, so every opening starts on the tapped image. */}
      {visible ? (
        // Its own toast host: the app's toasts draw behind this modal.
        <ToastProvider>
          <Stage images={images} startIndex={startIndex} onClose={onClose} onIndexChange={onIndexChange} actions={actions} />
          {children}
        </ToastProvider>
      ) : null}
    </Modal>
  );
}

function Stage({ images, startIndex = 0, onClose, onIndexChange, actions = [] }: Omit<MediaViewerProps, 'visible' | 'children'>) {
  const colors = useColors();
  const strings = useUiStrings();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const count = images.length;
  const [index, setIndex] = useState(() => clampIndex(startIndex, count));
  const list = useRef<FlatList<MediaViewerImage>>(null);
  // FlatList keeps the first onViewableItemsChanged it gets, so the latest callback is read through a ref.
  const notify = useRef(onIndexChange);
  notify.current = onIndexChange;

  // Index from what is on screen, not from the scroll offset: offsets are mirrored under RTL.
  const onViewable = useRef(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    const shown = viewableItems[0]?.index;
    if (typeof shown === 'number') {
      setIndex(shown);
      notify.current?.(shown);
    }
  }).current;

  const go = (action: string) => {
    const next = stepIndex(index, count, action);
    if (next !== null) list.current?.scrollToIndex({ index: next, animated: true });
  };

  return (
    <View style={[styles.stage, { backgroundColor: colors.stage }]} accessibilityViewIsModal>
      <FlatList
        ref={list}
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={clampIndex(startIndex, count)}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        keyExtractor={(item, i) => `${item.uri}-${i}`}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={VIEWABILITY}
        renderItem={({ item, index: i }) => (
          <ScrollView
            style={{ width, height }}
            contentContainerStyle={styles.page}
            maximumZoomScale={Platform.OS === 'ios' ? MAX_ZOOM : 1}
            minimumZoomScale={1}
            centerContent
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            accessible
            accessibilityRole="image"
            accessibilityLabel={imageLabel(item, i, count, strings.mediaViewerImage)}
            accessibilityActions={count > 1 ? A11Y_ACTIONS : undefined}
            onAccessibilityAction={(e) => go(e.nativeEvent.actionName)}
          >
            <View style={{ width, height }}>
              <CachedImage uri={item.uri} fill contentFit="contain" decorative recyclingKey={`${item.uri}-${i}`} />
            </View>
          </ScrollView>
        )}
      />
      <View style={[styles.bar, { paddingTop: insets.top + space.sm }]} pointerEvents="box-none">
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={strings.close} hitSlop={8} style={styles.close}>
          <X size={26} color={colors.stageInk} />
        </Pressable>
        {count > 1 ? (
          <Text style={[styles.counter, { color: colors.stageInk, textShadowColor: colors.stage }]} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.6}>
            {counterText(index, count)}
          </Text>
        ) : null}
        {/* An empty 44pt slot balances the ✕ when there are no actions. */}
        <View style={styles.actions}>
          {actions.length === 0 ? <View style={styles.close} /> : null}
          {actions.map((a) => (
            <Pressable key={a.label} onPress={() => a.onPress(index)} accessibilityRole="button" accessibilityLabel={a.label} hitSlop={8} style={styles.close}>
              {drawIcon(a.icon, { size: 24, color: colors.stageInk })}
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const VIEWABILITY = { itemVisiblePercentThreshold: 60 };
const A11Y_ACTIONS = [{ name: 'increment' }, { name: 'decrement' }];

const styles = StyleSheet.create({
  stage: { flex: 1 },
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', top: 0, start: 0, end: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.sm },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row' },
  counter: { fontSize: type.subhead.fontSize, fontWeight: '600', fontVariant: ['tabular-nums'], textShadowRadius: 4 },
});
