import { useCallback, useEffect, useRef, useState } from 'react';
import { sameJson } from '@/utils/same-json';

/**
 * Hook genérico para consumir dados assíncronos da API.
 *
 * Refaz a busca sempre que `deps` mudar. Expõe `refetch` para recarregar sob
 * demanda (ex.: após uma mutação). Toda a persistência/consulta acontece no
 * back-end — o app apenas consome via `api.ts`.
 */
export function useAsyncData<T>(
  fetcher: () => Promise<T>,
  deps: React.DependencyList,
): { data: T | undefined; loading: boolean; error: string | null; refetch: () => void } {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const hasLoadedRef = useRef(false);

  const run = useCallback(() => {
    let active = true;
    if (!hasLoadedRef.current) setLoading(true);
    fetcher()
      .then((result) => {
        if (!active) return;
        setData((prev) => (sameJson(prev, result) ? prev : result));
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Falha ao carregar dados.');
      })
      .finally(() => {
        if (!active) return;
        hasLoadedRef.current = true;
        setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  useEffect(() => run(), [run]);

  const refetch = useCallback(() => setTick((value) => value + 1), []);

  return { data, loading, error, refetch };
}
