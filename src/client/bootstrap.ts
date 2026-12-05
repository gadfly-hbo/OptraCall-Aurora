import { createElement } from 'react';
import type { ReactElement } from 'react';
import { AuroraClientProvider } from './context.ts';
import type { AuroraClientProviderProps } from './context.ts';

/** Prepare an opt-in React transport boundary without mounting DOM or starting work. */
export function createAuroraBootstrap(props: AuroraClientProviderProps = {}): ReactElement {
  return createElement(AuroraClientProvider, props);
}
