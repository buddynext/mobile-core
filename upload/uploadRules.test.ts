import { uploadRefusal, uploadTimeoutMs } from './uploadRules';

const rules = { max_size: 10 * 1048576, allowed_mimes: ['image/jpeg', 'video/mp4'] };

test('no rules: nothing refused (the server decides)', () => {
  expect(uploadRefusal(undefined, { fileName: 'a.exe', mimeType: 'application/x', fileSize: 1e12 })).toBeNull();
});
test('too large names the file and the limit', () => {
  expect(uploadRefusal(rules, { fileName: 'big.mp4', mimeType: 'video/mp4', fileSize: 11 * 1048576 })).toBe(
    'big.mp4 is too large (this community allows up to 10 MB).'
  );
});
test('wrong type is refused, case-insensitively matched', () => {
  expect(uploadRefusal(rules, { fileName: 'x.gif', mimeType: 'IMAGE/GIF', fileSize: 10 })).toBe(
    'x.gif: this community does not accept this file type.'
  );
  expect(uploadRefusal(rules, { fileName: 'y.jpg', mimeType: 'IMAGE/JPEG', fileSize: 10 })).toBeNull();
});
test('unknown size or type is left to the server', () => {
  expect(uploadRefusal(rules, { fileName: 'z' })).toBeNull();
});
test('timeout: at least 2 minutes, then 1s per 100 KB', () => {
  expect(uploadTimeoutMs(null)).toBe(120_000);
  expect(uploadTimeoutMs(50_000_000)).toBe(500_000);
});
