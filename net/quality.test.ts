import { isGoodConnection, isMetered, isOnline, UNKNOWN_CONNECTION } from './quality';

describe('connection quality', () => {
  const wifi = { isConnected: true, isInternetReachable: true, type: 'wifi' };
  const cell3g = { isConnected: true, type: 'cellular', details: { cellularGeneration: '3g' } };
  const cell5g = { isConnected: true, type: 'cellular', details: { cellularGeneration: '5g' } };
  const none = { isConnected: false, type: 'none' };

  it('wifi is online, good and not metered', () => {
    expect([isOnline(wifi), isGoodConnection(wifi), isMetered(wifi)]).toEqual([true, true, false]);
  });

  it('3g is online, not good, metered; 5g is good', () => {
    expect([isOnline(cell3g), isGoodConnection(cell3g), isMetered(cell3g)]).toEqual([true, false, true]);
    expect(isGoodConnection(cell5g)).toBe(true);
  });

  it('no network is offline', () => {
    expect([isOnline(none), isGoodConnection(none)]).toEqual([false, false]);
  });

  it('unknown counts as online so nothing waits forever', () => {
    expect([isOnline(UNKNOWN_CONNECTION), isGoodConnection(UNKNOWN_CONNECTION), isMetered(UNKNOWN_CONNECTION)]).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('a network without internet is offline', () => {
    expect(isOnline({ isConnected: true, isInternetReachable: false, type: 'wifi' })).toBe(false);
  });

  it('honours the OS expensive flag', () => {
    expect(isMetered({ isConnected: true, type: 'wifi', details: { isConnectionExpensive: true } })).toBe(true);
  });
});
