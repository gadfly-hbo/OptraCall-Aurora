import { createContext, createElement, useContext, useMemo } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { createAuroraClient } from './api.ts';
import type { AuroraClient, AuroraClientOptions } from './api.ts';

const AuroraClientContext = createContext<AuroraClient | null>(null);

export interface AuroraClientProviderProps {
  children?: ReactNode;
  client?: AuroraClient;
  options?: AuroraClientOptions;
}

/** An explicitly rendered provider supplies transport only; it never fetches data. */
export function AuroraClientProvider({ children, client, options }: AuroraClientProviderProps): ReactElement {
  const currentClient = useMemo(
    () => client ?? createAuroraClient({
      ...(options?.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
      ...(options?.fetch === undefined ? {} : { fetch: options.fetch }),
    }),
    [client, options?.baseUrl, options?.fetch],
  );
  return createElement(AuroraClientContext.Provider, { value: currentClient }, children);
}

export function useAuroraClient(): AuroraClient {
  const client = useContext(AuroraClientContext);
  if (client === null) throw new Error('useAuroraClient requires an AuroraClientProvider.');
  return client;
}
