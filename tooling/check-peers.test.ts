const { checkPeers, satisfies } = require('./check-peers');

const kit = {
  peerDependencies: { react: '*', 'expo-network': '>=7.0.0', 'react-native-mmkv': '^3.0.0', 'expo-crypto': '*' },
  peerDependenciesMeta: { 'expo-crypto': { optional: true } },
};
const fixture = (deps: Record<string, string>, installed: Record<string, string>) =>
  checkPeers(kit, { dependencies: deps }, (n: string) => installed[n] ?? null);

describe('check-peers', () => {
  it('passes when every required peer is present in range', () => {
    const r = fixture({ react: '19', 'expo-network': '~8.0.0', 'react-native-mmkv': '^3.1.0' }, { 'expo-network': '8.0.1', 'react-native-mmkv': '3.1.0' });
    expect(r.missing).toEqual([]);
    expect(r.outOfRange).toEqual([]);
    expect(r.optional).toEqual(['expo-crypto (*)']);
  });
  it('lists a missing required peer', () => {
    expect(fixture({ react: '19' }, {}).missing).toEqual(['expo-network (>=7.0.0)', 'react-native-mmkv (^3.0.0)']);
  });
  it('lists an installed version outside the range', () => {
    const r = fixture({ react: '19', 'expo-network': '6', 'react-native-mmkv': '4' }, { 'expo-network': '6.0.0', 'react-native-mmkv': '4.0.0' });
    expect(r.outOfRange).toHaveLength(2);
  });
  it('range basics', () => {
    expect(satisfies('3.9.0', '^3.0.0')).toBe(true);
    expect(satisfies('4.0.0', '^3.0.0')).toBe(false);
    expect(satisfies('0.2.5', '^0.2.0')).toBe(true);
  });
});
