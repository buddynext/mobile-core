/** Source scan: the boundary's `empty.icon` reaches EmptyState at both call sites. */
import fs from 'fs';
import path from 'path';

it('AsyncBoundary passes empty.icon to every EmptyState it draws', () => {
  const s = fs.readFileSync(path.resolve(__dirname, 'AsyncBoundary.tsx'), 'utf8');
  expect(s.match(/<EmptyState [^>]*icon=\{empty\.icon\}/g)).toHaveLength(2);
  expect(s.match(/<EmptyState /g)).toHaveLength(2);
});

it('AsyncBoundary draws its offline bar only through resolveStaleBar', () => {
  const s = fs.readFileSync(path.resolve(__dirname, 'AsyncBoundary.tsx'), 'utf8');
  expect(s).toContain('resolveStaleBar(staleBar) ? <OfflineBar /> : null');
  expect(s.match(/<OfflineBar/g)).toHaveLength(1);
});
