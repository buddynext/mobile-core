/**
 * Error boundaries with Retry (K7-3). A render error shows the kit's ErrorState instead of
 * a red screen or a blank one; Retry renders the subtree again.
 *
 *   <ErrorBoundary>{children}</ErrorBoundary>
 *   // expo-router: in a layout file
 *   export { RouteErrorBoundary as ErrorBoundary } from '@buddynext/mobile-core/ui';
 */

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useColors } from '../theme/ThemeProvider';
import { describeApiError } from './describeApiError';
import { ErrorState } from './states';

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Report the error (crash reporting). */
  onError?: (error: Error, info: ErrorInfo) => void;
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
