import { useEffect, useState } from 'react';
import { formatRestoreCountdown } from '@/domain/process-deletion';

/** Recalcula a contagem em dias enquanto a tela permanece aberta. */
export function useDeletionCountdown(until?: string): string {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!until) return undefined;
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, [until]);

  return formatRestoreCountdown(until, new Date(now));
}
