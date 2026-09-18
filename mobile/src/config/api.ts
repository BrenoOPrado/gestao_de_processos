/**
 * URL base da API (back-end Fastify).
 *
 * `EXPO_PUBLIC_API_URL` no `.env` tem prioridade. Sem ela, o app usa o host do
 * Expo (IP da máquina no Wi-Fi) para o celular físico alcançar o back-end.
 */
import { Platform } from 'react-native';
import Constants from 'expo-constants';

const API_PORT = 4000;
const API_PATH = '/api';

function hostFromExpoDevServer(): string | null {
  const uri =
    Constants.expoConfig?.hostUri ??
    Constants.expoGoConfig?.debuggerHost ??
    Constants.linkingUri ??
    '';
  if (!uri) return null;
  const hostPort = uri.replace(/^[a-zA-Z]+:\/\//, '').split('/')[0] ?? '';
  const host = hostPort.split(':')[0]?.trim();
  if (!host || host === 'exp.host' || host.endsWith('exp.direct')) return null;
  return host;
}

function isAndroidEmulator(): boolean {
  if (Platform.OS !== 'android') return false;
  const constants = Platform.constants as { Brand?: string; Fingerprint?: string; Model?: string };
  const brand = (constants.Brand ?? '').toLowerCase();
  const model = (constants.Model ?? '').toLowerCase();
  const fingerprint = (constants.Fingerprint ?? '').toLowerCase();
  return (
    brand === 'generic' ||
    fingerprint.includes('generic') ||
    fingerprint.includes('sdk_gphone') ||
    model.includes('emulator') ||
    model.includes('android sdk')
  );
}

export function resolveApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  const fromExtra = String(Constants.expoConfig?.extra?.apiUrl ?? '').trim();
  const configured = (fromEnv || fromExtra).replace(/\/$/, '');
  if (configured) return configured;

  if (!__DEV__) {
    throw new Error('API URL ausente neste build. Defina EXPO_PUBLIC_API_URL no EAS.');
  }

  let host = hostFromExpoDevServer() ?? 'localhost';
  if (isAndroidEmulator() && (host === 'localhost' || host === '127.0.0.1')) {
    host = '10.0.2.2';
  }
  return `http://${host}:${API_PORT}${API_PATH}`;
}

export const API_BASE_URL = resolveApiBaseUrl();

export function resolvePrivacyPolicyUrl(): string | undefined {
  const fromExtra = String(Constants.expoConfig?.extra?.privacyPolicyUrl ?? '').trim();
  if (fromExtra) return fromExtra;
  if (!API_BASE_URL.startsWith('http')) return undefined;
  return `${API_BASE_URL.replace(/\/api$/, '')}/privacy`;
}

/** Tempo máximo (ms) de espera por uma resposta da API. */
export const API_TIMEOUT_MS = 15000;
