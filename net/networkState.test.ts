import { getNetworkState, resetNetworkStateForTests, subscribeNetworkState, toNetworkState, UNKNOWN_NETWORK } from './networkState';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('toNetworkState', () => {
  it('reads Wi-Fi, cellular generations and offline', () => {
    expect(toNetworkState({ type: 'WIFI', isConnected: true, isInternetReachable: true })).toEqual({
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
