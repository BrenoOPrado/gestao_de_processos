import { describe, expect, it } from 'vitest';

/** Módulos da camada de lógica do app, carregados explicitamente. */
const loaders: Array<[string, () => Promise<unknown>]> = [
  ['services/api', () => import('@/services/api')],
  ['services/auth.service', () => import('@/services/auth.service')],
  ['services/feedback.service', () => import('@/services/feedback.service')],
  ['services/management-review.service', () => import('@/services/management-review.service')],
  ['services/processes.service', () => import('@/services/processes.service')],
  ['services/profile-export.service', () => import('@/services/profile-export.service')],
  ['services/session-token', () => import('@/services/session-token')],
  ['stores', () => import('@/stores')],
  ['stores/processes.store', () => import('@/stores/processes.store')],
  ['stores/process-distribution.store', () => import('@/stores/process-distribution.store')],
  ['i18n', () => import('@/i18n')],
  ['i18n/catalog', () => import('@/i18n/catalog')],
  ['i18n/persist', () => import('@/i18n/persist')],
  ['config/api', () => import('@/config/api')],
  ['config/theme', () => import('@/config/theme')],
  ['config/tokens', () => import('@/config/tokens')],
  ['navigation/safe-back', () => import('@/navigation/safe-back')],
  ['utils/clipboard', () => import('@/utils/clipboard')],
  ['utils/same-json', () => import('@/utils/same-json')],
  ['hooks/useApi', () => import('@/hooks/useApi')],
  ['hooks/useEffortUnit', () => import('@/hooks/useEffortUnit')],
  ['hooks/useDeletionCountdown', () => import('@/hooks/useDeletionCountdown')],
  ['hooks/useTabBarStyle', () => import('@/hooks/useTabBarStyle')],
  ['config/styles', () => import('@/config/styles')],
  ['theme', () => import('@/theme')],
  ['utils/keyboard', () => import('@/utils/keyboard')],
  ['brand/ascendra-icon-data', () => import('@/brand/ascendra-icon-data')],
  ['hooks/useEfficiencyProfile', () => import('@/hooks/useEfficiencyProfile')],
];

describe('módulos da camada de lógica carregam', () => {
  it('importa cada módulo sem erro', async () => {
    const failures: string[] = [];
    for (const [name, load] of loaders) {
      try {
        await load();
      } catch (error) {
        failures.push(`${name}: ${(error as Error).message.slice(0, 120)}`);
      }
    }
    expect(failures).toEqual([]);
  });
});
