import { create } from 'zustand';

/**
 * Estado de navegação da distribuição de processos.
 *
 * A distribuição de responsáveis passou a ser persistida no back-end; este store
 * mantém apenas o controle de "abrir determinado processo" ao navegar entre telas
 * (ex.: a partir do modal de carga do colaborador).
 */
interface ProcessDistributionState {
  pendingOpenProcessId: string | null;
  pendingCreate: boolean;
  requestOpenProcess: (processId: string) => void;
  consumePendingOpenProcess: () => string | null;
  requestCreateProcess: () => void;
  consumePendingCreate: () => boolean;
}

export const useProcessDistributionStore = create<ProcessDistributionState>((set, get) => ({
  pendingOpenProcessId: null,
  pendingCreate: false,
  requestOpenProcess: (processId) => set({ pendingOpenProcessId: processId }),
  consumePendingOpenProcess: () => {
    const processId = get().pendingOpenProcessId;
    if (processId) set({ pendingOpenProcessId: null });
    return processId;
  },
  requestCreateProcess: () => set({ pendingCreate: true }),
  consumePendingCreate: () => {
    if (!get().pendingCreate) return false;
    set({ pendingCreate: false });
    return true;
  },
}));
