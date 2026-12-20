import { createOutbox } from '../outbox/outbox';
import { getNetworkState, isNetworkOffline, netInfoToNetworkState, pickNetworkSource, resetNetworkStateForTests, subscribeNetworkState, toNetworkState, UNKNOWN_NETWORK } from './networkState';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('toNetworkState', () => {
  it('reads Wi-Fi, cellular generations and offline', () => {
    expect(toNetworkState({ type: 'WIFI', isConnected: true, isInternetReachable: true })).toEqual({
      status: 'online',
      known: true,
      online: true,
      wifi: true,
      cellularGeneration: null,
    });
    expect(toNetworkState({ type: 'CELLULAR', isConnected: true, isInternetReachable: null }, 2)).toMatchObject({
      online: true,
      wifi: false,
      cellularGeneration: '3g',
    });
    expect(toNetworkState({ type: 'CELLULAR', isConnected: true }, 0).cellularGeneration).toBeNull();
    expect(toNetworkState({ type: 'NONE', isConnected: false }).online).toBe(false);
    expect(toNetworkState({ type: 'WIFI', isConnected: true, isInternetReachable: false }).online).toBe(false);
  });
});

describe('subscribeNetworkState with a mocked expo-network', () => {
  afterEach(() => {
    resetNetworkStateForTests();
    jest.resetModules();
  });

  it('is UNKNOWN without expo-network, so callers keep their own signal', () => {
    jest.doMock('expo-network', () => {
      throw new Error('not installed');
    }, { virtual: true });
    const seen: unknown[] = [];
    const stop = subscribeNetworkState((s) => seen.push(s));
    expect(getNetworkState()).toBe(UNKNOWN_NETWORK);
    stop();
    expect(seen).toEqual([]);
  });

  it('reports the first reading, then changes, with the cellular generation, and stops listening', async () => {
    let push: ((r: object) => void) | null = null;
    const remove = jest.fn();
    jest.doMock(
      'expo-network',
      () => ({
        getNetworkStateAsync: async () => ({ type: 'WIFI', isConnected: true, isInternetReachable: true }),
        addNetworkStateListener: (fn: (r: object) => void) => {
          push = fn;
          return { remove };
        },
      }),
      { virtual: true },
    );
    jest.doMock('expo-cellular', () => ({ getCellularGenerationAsync: async () => 4 }), { virtual: true });

    const seen: Array<{ online: boolean; wifi: boolean; cellularGeneration: string | null }> = [];
    const stop = subscribeNetworkState((s) => seen.push(s));
    await flush();
    expect(getNetworkState()).toMatchObject({ known: true, online: true, wifi: true });

    push!({ type: 'CELLULAR', isConnected: true, isInternetReachable: true });
    await flush();
    expect(getNetworkState()).toMatchObject({ wifi: false, cellularGeneration: '5g' });

    push!({ type: 'NONE', isConnected: false, isInternetReachable: false });
    await flush();
    expect(getNetworkState().online).toBe(false);
    expect(seen.map((s) => s.online)).toEqual([true, true, false]);

    stop();
    expect(remove).toHaveBeenCalled();
  });
});

describe('1.11.6: unknown is not offline', () => {
  it('OfflineBar visibility: only a definite offline shows it', () => {
    expect(isNetworkOffline(toNetworkState({ type: 'WIFI', isConnected: true }))).toBe(false);
    expect(isNetworkOffline(toNetworkState({ type: 'NONE', isConnected: false }))).toBe(true);
    expect(isNetworkOffline(UNKNOWN_NETWORK)).toBe(false);
    expect(UNKNOWN_NETWORK.status).toBe('unknown');
  });

  it('picks netinfo, then expo-network, else none', () => {
    expect(pickNetworkSource({ netinfo: true, expoNetwork: true })).toBe('netinfo');
    expect(pickNetworkSource({ netinfo: false, expoNetwork: true })).toBe('expo-network');
    expect(pickNetworkSource({ netinfo: false, expoNetwork: false })).toBeNull();
  });

  it('reads a NetInfo state', () => {
    expect(netInfoToNetworkState({ type: 'cellular', isConnected: true, isInternetReachable: true, details: { cellularGeneration: '4g' } })).toMatchObject({
      status: 'online',
      cellularGeneration: '4g',
    });
    expect(netInfoToNetworkState({ type: 'none', isConnected: false }).status).toBe('offline');
  });

  it('uses netinfo when both are installed', async () => {
    jest.resetModules();
    jest.doMock('@react-native-community/netinfo', () => ({ default: { addEventListener: (fn: (r: object) => void) => { fn({ type: 'none', isConnected: false }); return () => undefined; } } }), { virtual: true });
    jest.doMock('expo-network', () => ({ getNetworkStateAsync: async () => ({ type: 'WIFI', isConnected: true }) }), { virtual: true });
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fresh = require('./networkState') as typeof import('./networkState');
    const stop = fresh.subscribeNetworkState(() => undefined);
    await flush();
    expect(fresh.getNetworkState().status).toBe('offline');
    stop();
    fresh.resetNetworkStateForTests();
    jest.dontMock('@react-native-community/netinfo');
    jest.dontMock('expo-network');
  });

  it('the outbox still sends while the network state is unknown', async () => {
    const sent: unknown[] = [];
    const outbox = createOutbox({
      storage: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
      siteUrl: 'https://one.example',
      memberId: 'alice',
      isCurrent: () => true,
      isOnline: () => !isNetworkOffline(UNKNOWN_NETWORK),
      handlers: { post: async (payload) => { sent.push(payload); return {}; } },
    });
    await outbox.enqueue({ kind: 'post', payload: 'hi' });
    await outbox.flush();
    expect(sent).toEqual(['hi']);
  });
});
