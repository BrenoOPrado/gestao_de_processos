import { useEffect, useState } from 'react';
import { formatRestoreCountdownI18n } from '@/i18n';
import { useI18n } from '@/i18n';

let clockNow = Date.now();
const clockListeners = new Set<() => void>();
let clockInterval: ReturnType<typeof setInterval> | null = null;

function ensureMinuteClock() {
  if (clockInterval) return;
  clockInterval = setInterval(() => {
    clockNow = Date.now();
    clockListeners.forEach((listener) => listener());
  }, 60_000);
}

function subscribeMinuteClock(onTick: () => void): () => void {
  clockListeners.add(onTick);
  ensureMinuteClock();
  return () => {
    clockListeners.delete(onTick);
    if (clockListeners.size === 0 && clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  };
}

/** Recalcula a contagem em dias enquanto a tela permanece aberta. */
export function useDeletionCountdown(until?: string): string {
  const { t } = useI18n();
  const [now, setNow] = useState(() => clockNow);

  useEffect(() => {
    if (!until) return undefined;
    return subscribeMinuteClock(() => setNow(clockNow));
  }, [until]);

  return formatRestoreCountdownI18n(t, until, new Date(now));
}
