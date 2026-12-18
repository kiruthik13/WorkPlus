import { ApiError } from './apiClient';
import { QueryClient } from '@tanstack/react-query';

export const workpulseQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: (count, error) => count < 1 && (!(error instanceof ApiError) || error.status >= 500),
      refetchOnReconnect: true,
    },
  },
});

export function clearAllProtectedCaches(): void {
  workpulseQueryClient.clear();
}
