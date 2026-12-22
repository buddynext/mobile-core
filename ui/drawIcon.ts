import { createElement, type ComponentType, type ReactNode } from 'react';

/**
 * Draw an `icon` prop: a render function `({ color, size }) => <X />`, or an icon component as it is
 * (`icon={UserPlus}`). lucide's components are forwardRef objects: the type check lets them through
 * as functions, and calling one crashes the screen.
 */
export function drawIcon<P extends object>(icon: (props: P) => ReactNode, props: P): ReactNode {
  return typeof icon === 'function' ? icon(props) : createElement(icon as ComponentType<P>, props);
}
