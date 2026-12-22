import { createElement, forwardRef, isValidElement, type ReactNode } from 'react';

import { drawIcon } from './drawIcon';

type Props = { color: string; size: number };
const props: Props = { color: 'red', size: 18 };

it('calls a render function', () => {
  expect(drawIcon((p: Props) => `${p.color} ${p.size}`, props)).toBe('red 18');
});

it('draws an icon component passed as it is (lucide: a forwardRef object, not callable)', () => {
  const Icon = forwardRef<unknown, Props>((p) => createElement('svg', { width: p.size }));
  const drawn = drawIcon(Icon as unknown as (p: Props) => ReactNode, props);
  expect(isValidElement(drawn) && drawn.type === (Icon as unknown) && drawn.props).toEqual(props);
});
