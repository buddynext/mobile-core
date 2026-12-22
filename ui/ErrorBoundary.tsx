/**
 * Error boundaries with Retry (K7-3). A render error shows the kit's ErrorState instead of
 * a red screen or a blank one; Retry renders the subtree again.
 *
 *   <ErrorBoundary client={queryClient}>{children}</ErrorBoundary>
 *   // every screen on its own: a navigator's `screenLayout`, inside the theme
 *   // expo-router: in a layout file
 *   export { RouteErrorBoundary as ErrorBoundary } from '@buddynext/mobile-core/ui';
 */

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { getNetworkState } from '../net/networkState';
import { useColors } from '../theme/ThemeProvider';
import { describeApiError } from './describeApiError';
import { ErrorState } from './states';

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Report the error (crash reporting). */
  onError?: (error: Error, info: ErrorInfo) => void;
  /**
   * The app's QueryClient. The answer that crashed the screen is dropped with the others no open
   * screen uses, so Retry asks the site instead of drawing the same crash. Offline they are kept.
   */
  client?: { removeQueries(filters: { type: 'inactive' }): void };
}

function BoundaryFallback({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const colors = useColors();
  const copy = describeApiError(error);
  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]} accessibilityLiveRegion="polite">
      <ErrorState title={copy.title} message={copy.message} onRetry={onRetry} />
    </View>
  );
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
    // The crashed screen lets go of its answers just after this call.
    setTimeout(() => {
      if (getNetworkState().online) {
        this.props.client?.removeQueries({ type: 'inactive' });
      }
    }, 0);
  }

  render() {
    if (this.state.error) {
      return <BoundaryFallback error={this.state.error} onRetry={() => this.setState({ error: null })} />;
    }
    return this.props.children;
  }
}

/** expo-router's route error boundary: export it as `ErrorBoundary` from a layout. */
export function RouteErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return <BoundaryFallback error={error} onRetry={() => void retry()} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
