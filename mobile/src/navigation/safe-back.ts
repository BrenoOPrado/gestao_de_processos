import { useCallback } from 'react';
import { Href, router, useNavigation } from 'expo-router';

type NavigationNode = {
  canGoBack: () => boolean;
  goBack: () => void;
  getParent: () => NavigationNode | undefined;
};

export function managerHomeHref(): Href {
  return '/(app)/(manager)/dashboard';
}

export function employeeHomeHref(): Href {
  return '/(app)/(employee)/tasks';
}

export function appHomeHref(isManager: boolean): Href {
  return isManager ? managerHomeHref() : employeeHomeHref();
}

export function settingsHref(isManager: boolean): Href {
  return isManager ? '/(app)/settings/manager' : '/(app)/settings/employee';
}

export function profileHref(isManager: boolean): Href {
  return isManager ? '/(app)/(manager)/profile' : '/(app)/(employee)/profile';
}

/**
 * Volta na pilha do React Navigation (não no history do navegador).
 * `skipSelf` ignora o navigator atual — necessário em settings, cujo index
 * redireciona de volta para a mesma tela e faz o Voltar parecer morto.
 */
export function useSafeBack(fallback: Href, skipSelf = false) {
  const navigation = useNavigation();

  return useCallback(() => {
    let current: NavigationNode | undefined = skipSelf
      ? (navigation as unknown as NavigationNode).getParent()
      : (navigation as unknown as NavigationNode);

    while (current) {
      if (current.canGoBack()) {
        current.goBack();
        return;
      }
      current = current.getParent();
    }

    router.replace(fallback);
  }, [fallback, navigation, skipSelf]);
}
