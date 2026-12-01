import { router } from "expo-router";
import { TwoStepScreen } from "../src/auth/TwoStepScreen";

/** Adds an authenticator app from More (the first, or a backup). */
export default function AddTwoStep() {
  return <TwoStepScreen mode="add" onDone={() => router.back()} />;
}
