'use client';

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import type { OrgBranding } from '@/contexts/OrgContext';
import { createDemoTransport } from '@/lib/demo/transport';

// This transport belongs to one mounted organization. Never patches global fetch
// or infers demo access from a slug: the authenticated layout supplies is_mock.
const DemoApiContext = createContext<ReturnType<typeof createDemoTransport> | null>(null);

export function DemoApiProvider({ org, children }: { org: OrgBranding; children: ReactNode }) {
  const { id, slug, is_mock } = org;
  const transport = useMemo(() => is_mock ? createDemoTransport({ id, slug }) : null, [id, slug, is_mock]);
  return <DemoApiContext.Provider value={transport}>{children}</DemoApiContext.Provider>;
}

export function useOrgFetch(): typeof fetch {
  const transport = useContext(DemoApiContext);
  return useCallback<typeof fetch>(async (input, init) => {
    const response = transport?.handle(input, init);
    return response ?? globalThis.fetch(input, init);
  }, [transport]);
}

export function useDemoRequest() {
  return useContext(DemoApiContext);
}
