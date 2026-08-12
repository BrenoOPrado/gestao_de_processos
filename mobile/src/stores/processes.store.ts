import { create } from 'zustand';

/**
 * Sinaliza mudanças nos processos para as telas recarregarem da API.
 *
 * `version` é usada como dependência dos hooks de dados; qualquer mutação chama
 * `notifyChange`/`syncFromMock` para forçar um novo fetch no back-end.
 */
interface ProcessesState {
  version: number;
  notifyChange: () => void;
  /** Mantido por compatibilidade: hoje apenas dispara um recarregamento. */
  syncFromMock: () => void;
}

export const useProcessesStore = create<ProcessesState>((set) => ({
  version: 0,
  notifyChange: () => set((state) => ({ version: state.version + 1 })),
  syncFromMock: () => set((state) => ({ version: state.version + 1 })),
}));
