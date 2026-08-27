import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'ascendra.authToken';

let memoryToken: string | null = null;

function webStore(): Storage | null {
  if (Platform.OS !== 'web' || typeof sessionStorage === 'undefined') return null;
  return sessionStorage;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export async function persistAuthToken(token: string | null): Promise<void> {
  memoryToken = token;
  try {
    const web = webStore();
    if (web) {
      if (token) web.setItem(TOKEN_KEY, token);
      else web.removeItem(TOKEN_KEY);
      return;
    }
    if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // armazenamento indisponível não deve impedir o login da sessão atual
  }
}

export async function loadPersistedAuthToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  try {
    const web = webStore();
    if (web) {
      memoryToken = web.getItem(TOKEN_KEY);
      return memoryToken;
    }
    memoryToken = await SecureStore.getItemAsync(TOKEN_KEY);
    return memoryToken;
  } catch {
    return null;
  }
}
