import axios from 'axios';

import { createConnectivity, isNetworkError, trackConnectivity } from './connectivity';

describe('createConnectivity', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('goes offline on a failure, probes, and comes back once', async () => {
    const setOnline = jest.fn();
    let siteUp = false;
    const c = createConnectivity({ probe: async () => siteUp, probeIntervalMs: 1000, setOnline });
    expect(c.isOnline()).toBe(true);

    c.reportFailure();
    c.reportFailure();
    expect(c.isOnline()).toBe(false);
    expect(setOnline).toHaveBeenCalledTimes(1);
    expect(setOnline).toHaveBeenLastCalledWith(false);

    await jest.advanceTimersByTimeAsync(1000);
    expect(c.isOnline()).toBe(false);

    siteUp = true;
    await jest.advanceTimersByTimeAsync(1000);
    expect(c.isOnline()).toBe(true);
    expect(setOnline).toHaveBeenCalledTimes(2);
    expect(setOnline).toHaveBeenLastCalledWith(true);
    c.stop();
  });

  it('mirrors a native source', () => {
    let push: (s: { isConnected: boolean; type: string }) => void = () => undefined;
    const unsubscribe = jest.fn();
    const seen: boolean[] = [];
    const c = createConnectivity({
      subscribeNative: (listener) => {
        push = listener;
        return unsubscribe;
      },
    });
    c.subscribe(() => seen.push(c.isOnline()));
    push({ isConnected: false, type: 'none' });
    push({ isConnected: true, type: 'wifi' });
    expect(seen).toEqual([false, true]);
    c.stop();
    expect(unsubscribe).toHaveBeenCalled();
  });
});

describe('trackConnectivity', () => {
  it('a network error marks offline, any response marks online', async () => {
    const c = createConnectivity();
    const client = axios.create();
    trackConnectivity(client, c);

    client.defaults.adapter = async (config) => {
      throw new axios.AxiosError('Network Error', 'ERR_NETWORK', config);
    };
    await expect(client.get('/x')).rejects.toBeTruthy();
    expect(c.isOnline()).toBe(false);

    client.defaults.adapter = async (config) => {
      throw new axios.AxiosError('nope', 'ERR_BAD_REQUEST', config, null, {
        status: 500,
        statusText: '',
        headers: {},
        config,
        data: null,
      });
    };
    await expect(client.get('/x')).rejects.toBeTruthy();
    expect(c.isOnline()).toBe(true);
  });

  it('does not count a cancel as offline', () => {
    expect(isNetworkError(new axios.CanceledError())).toBe(false);
  });
});
