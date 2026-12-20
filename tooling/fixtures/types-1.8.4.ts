// Type fixture (1.8.4): compiled by tsc, never run. Each line must type-check without a cast.
import { AppState } from 'react-native';
import { bindAppStateToFocus, type AppStateLike } from '../../ui/appFocus';
import { mayPrefetch } from '../../cache/prefetch';
import { UNKNOWN_NETWORK, type NetworkState } from '../../net/networkState';

declare const focusManager: Parameters<typeof bindAppStateToFocus>[0];
declare const optionalState: { currentState: string | undefined; addEventListener: AppStateLike['addEventListener'] };

bindAppStateToFocus(focusManager, AppState);
bindAppStateToFocus(focusManager, optionalState);

declare const network: NetworkState;
export const fromKit: boolean = mayPrefetch({ connection: network, wifiOnly: true });
export const fromUnknown: boolean = mayPrefetch({ connection: UNKNOWN_NETWORK });
export const fromNetInfo: boolean = mayPrefetch({ connection: { isConnected: true, type: 'wifi' } });
