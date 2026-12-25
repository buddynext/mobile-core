/**
 * useStartCover — true from the start of the app until its first real page is on screen.
 *
 * An app opens on whatever route comes first and then moves (sign-in to Home, Home to sign-in), so the member saw
 * the wrong page for a moment at every start. Draw the splash over the navigator while this is true, and pass
 * `ready: !covered` to usePushTaps: a page opened during the move would be replaced by it.
 *
 * `isMoving`: the saved sign-in is still being read, or the route on screen is not the one the app will show.
 */
import { useEffect, useState } from 'react';

/** The route changes a few frames before the native screen is drawn. */
const DRAWN_MS = 120;

export function useStartCover(isMoving: boolean): boolean {
  const [covered, setCovered] = useState(true);
  useEffect(() => {
    if (!covered || isMoving) {
      return;
    }
    const timer = setTimeout(() => setCovered(false), DRAWN_MS);
    return () => clearTimeout(timer);
  }, [covered, isMoving]);
  return covered;
}
