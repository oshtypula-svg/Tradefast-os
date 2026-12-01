import * as LocalAuthentication from "expo-local-authentication";
import { Platform } from "react-native";
import { deviceSettings } from "./storage";

const KEY = "biometricLock";

/** True when the device has Face ID, Touch ID or a fingerprint enrolled. */
export async function biometricsAvailable(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const [hardware, enrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  return hardware && enrolled;
}

export async function biometricLockEnabled(): Promise<boolean> {
  return (await deviceSettings.get(KEY)) === "1";
}

export async function setBiometricLock(enabled: boolean): Promise<boolean> {
  // Turning it on needs a successful check first, so nobody locks themselves out.
  if (enabled && !(await unlockWithBiometrics("Turn on unlock with Face ID or fingerprint")))
    return false;
  await deviceSettings.set(KEY, enabled ? "1" : "0");
  return true;
}

export async function unlockWithBiometrics(prompt = "Unlock TradeFast"): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: prompt,
    cancelLabel: "Cancel",
    // Allow the device passcode as a fallback, like banking apps do.
    disableDeviceFallback: false,
  });
  return result.success;
}
