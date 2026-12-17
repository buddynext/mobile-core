import { createSerialQueue } from './serial';

const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('runs transitions one at a time, in call order', async () => {
  const queue = createSerialQueue();
  const log: string[] = [];
  const a = queue(async () => { log.push('a1'); await tick(20); log.push('a2'); });
  const b = queue(async () => { log.push('b1'); await tick(1); log.push('b2'); });
  await Promise.all([a, b]);
  expect(log).toEqual(['a1', 'a2', 'b1', 'b2']);
});

test('a failed transition rejects its caller but does not block the next', async () => {
  const queue = createSerialQueue();
  await expect(queue(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
  await expect(queue(async () => 'ok')).resolves.toBe('ok');
});
