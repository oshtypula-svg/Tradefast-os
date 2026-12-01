import { createClient } from "@supabase/supabase-js";
import { createAuthFlows } from "@tradefast/api-client";
import { AppState, Platform } from "react-native";
import { sessionStorage } from "./storage";

const url = process.env["EXPO_PUBLIC_SUPABASE_URL"];
const publishableKey = process.env["EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];

export const supabaseUrl = url ?? "http://127.0.0.1:54321";
export const supabasePublishableKey = publishableKey ?? "not-configured";

/** False until apps/mobile/.env.local is set up (see .env.example). */
export const authConfigured = Boolean(url && publishableKey);

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: sessionStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    // Apple and Google return a one-time code that this client swaps for a session.
    flowType: "pkce",
  },
});

/** The mobile app uses codes, so links in emails open the web app. */
const webUrl = process.env["EXPO_PUBLIC_WEB_URL"] ?? "http://127.0.0.1:3000";
export const authFlows = createAuthFlows(supabase, {
  confirmEmail: `${webUrl}/auth/confirm`,
  resetPassword: `${webUrl}/auth/confirm`,
});

// Refresh tokens only while the app is in the foreground (Supabase guidance
// for React Native); the web build manages this itself.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
