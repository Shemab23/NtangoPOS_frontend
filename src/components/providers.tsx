"use client";

// App-wide client providers, mounted once in src/app/layout.tsx:
//   QueryClientProvider (TanStack Query)
//     -> ConnectionProvider (online / reconnecting / offline, 3 retries)
//       -> SessionProvider (who is signed in, till device binding)

import { useState, type ReactNode } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { createApiQueryClient } from "@/api/query-client";
import { ConnectionProvider } from "@/state/connection";
import { SessionProvider, type MinimalStorage, type SessionUser } from "@/state/session";

export interface AppProvidersProps {
  children: ReactNode;
  /** Tests: pass a pre-built client. */
  queryClient?: QueryClient;
  /** Tests: seed a signed-in session and skip localStorage hydration. */
  initialSession?: { token: string; user?: SessionUser | null } | null;
  /** Tests: storage override for session + till device. */
  storage?: MinimalStorage | null;
}

export function AppProviders({ children, queryClient, initialSession, storage }: AppProvidersProps) {
  const [client] = useState(() => queryClient ?? createApiQueryClient());

  return (
    <QueryClientProvider client={client}>
      <ConnectionProvider client={client}>
        <SessionProvider
          {...(initialSession !== undefined ? { initial: initialSession } : {})}
          {...(storage !== undefined ? { storage } : {})}
        >
          {children}
        </SessionProvider>
      </ConnectionProvider>
    </QueryClientProvider>
  );
}
