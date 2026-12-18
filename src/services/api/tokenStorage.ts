const ACCESS_TOKEN_KEY = 'workpulse_access_token';
const REFRESH_TOKEN_KEY = 'workpulse_refresh_token';

// In-memory fallback for SSR / test / web environments where SecureStore is unavailable
let memoryAccessToken: string | null = null;
let memoryRefreshToken: string | null = null;

export interface StoredSessionTokens {
  accessToken: string;
  refreshToken: string;
}

interface SecureStoreModule {
  setItemAsync(key: string, value: string): Promise<void>;
  getItemAsync(key: string): Promise<string | null>;
  deleteItemAsync(key: string): Promise<void>;
}

function isWebOrNode(): boolean {
  const isReactNative =
    typeof navigator !== 'undefined' && navigator.product === 'ReactNative';
  return !isReactNative;
}

export function getSecureStore(): SecureStoreModule | null {
  if (isWebOrNode()) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-secure-store') as SecureStoreModule;
  } catch {
    return null;
  }
}

export async function saveSessionTokens(tokens: StoredSessionTokens): Promise<void> {
  pendingRead = undefined;
  memoryAccessToken = tokens.accessToken;
  memoryRefreshToken = tokens.refreshToken;

  const secureStore = getSecureStore();
  if (secureStore) {
    await secureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.accessToken);
    await secureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken);
    return;
  }

  if (typeof window !== 'undefined' && window.sessionStorage) {
    window.sessionStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
    window.sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
  }
}

let pendingRead: Promise<StoredSessionTokens | null> | undefined;
export function loadSessionTokens(): Promise<StoredSessionTokens | null> {
  if (pendingRead) return pendingRead;
  const read = readSessionTokens().finally(() => {
    if (pendingRead === read) pendingRead = undefined;
  });
  pendingRead = read;
  return read;
}

async function readSessionTokens(): Promise<StoredSessionTokens | null> {
  const secureStore = getSecureStore();
  if (secureStore) {
    const [accessToken, refreshToken] = await Promise.all([
      secureStore.getItemAsync(ACCESS_TOKEN_KEY),
      secureStore.getItemAsync(REFRESH_TOKEN_KEY),
    ]);
    if (!accessToken || !refreshToken) return null;
    return { accessToken, refreshToken };
  }

  if (typeof window !== 'undefined' && window.sessionStorage) {
    const accessToken = window.sessionStorage.getItem(ACCESS_TOKEN_KEY);
    const refreshToken = window.sessionStorage.getItem(REFRESH_TOKEN_KEY);
    if (accessToken && refreshToken) {
      return { accessToken, refreshToken };
    }
  }

  return memoryAccessToken && memoryRefreshToken
    ? { accessToken: memoryAccessToken, refreshToken: memoryRefreshToken }
    : null;
}

export async function clearSessionTokens(): Promise<void> {
  pendingRead = undefined;
  memoryAccessToken = null;
  memoryRefreshToken = null;

  const secureStore = getSecureStore();
  if (secureStore) {
    await Promise.all([
      secureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      secureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    ]);
    return;
  }

  if (typeof window !== 'undefined' && window.sessionStorage) {
    window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    window.sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  }
}
