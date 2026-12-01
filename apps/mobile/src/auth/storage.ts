import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Session storage for Supabase Auth. On iOS and Android the session lives in
 * the Keychain or Keystore (expo-secure-store), split into chunks because
 * some devices limit one item to about 2 KB. The web build, which exists only
 * for development and testing, uses localStorage.
 */
const CHUNK = 1800;
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

function safeKey(key: string): string {
  // SecureStore keys allow only letters, digits, ".", "-" and "_".
  return key.replace(/[^A-Za-z0-9._-]/g, "_");
}

async function getNative(key: string): Promise<string | null> {
  const k = safeKey(key);
  const count = Number(await SecureStore.getItemAsync(`${k}.n`, options));
  if (!count) return null;
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const part = await SecureStore.getItemAsync(`${k}.${i}`, options);
    if (part === null) return null;
    parts.push(part);
  }
  return parts.join("");
}

async function removeNative(key: string): Promise<void> {
  const k = safeKey(key);
  const count = Number(await SecureStore.getItemAsync(`${k}.n`, options));
  for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${k}.${i}`, options);
  await SecureStore.deleteItemAsync(`${k}.n`, options);
}

async function setNative(key: string, value: string): Promise<void> {
  await removeNative(key);
  const k = safeKey(key);
  const count = Math.ceil(value.length / CHUNK);
  for (let i = 0; i < count; i++) {
    await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK), options);
  }
  await SecureStore.setItemAsync(`${k}.n`, String(count), options);
}

const web = {
  getItem: async (key: string) => globalThis.localStorage?.getItem(key) ?? null,
  setItem: async (key: string, value: string) => globalThis.localStorage?.setItem(key, value),
  removeItem: async (key: string) => globalThis.localStorage?.removeItem(key),
};

export const sessionStorage =
  Platform.OS === "web"
    ? web
    : { getItem: getNative, setItem: setNative, removeItem: removeNative };

/** Small device settings (not secrets), kept in the same secure store. */
export const deviceSettings = {
  get: (key: string) => sessionStorage.getItem(`tf.setting.${key}`),
  set: (key: string, value: string) => sessionStorage.setItem(`tf.setting.${key}`, value),
};
