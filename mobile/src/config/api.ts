/**
 * URL base da API (back-end Fastify).
 *
 * Defina `EXPO_PUBLIC_API_URL` num arquivo `.env` na raiz do app para apontar
 * para o servidor. Exemplos:
 *   - Emulador Android:  http://10.0.2.2:4000/api
 *   - iOS Simulator/Web: http://localhost:4000/api
 *   - Dispositivo físico: http://<IP_DA_SUA_MAQUINA>:4000/api
 */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() || 'http://localhost:4000/api';

/** Tempo máximo (ms) de espera por uma resposta da API. */
export const API_TIMEOUT_MS = 15000;
