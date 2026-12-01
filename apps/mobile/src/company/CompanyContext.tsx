import { createApiClient, type ApiClient } from "@tradefast/api-client";
import { can, type EffectivePermissions, type Permission } from "@tradefast/permissions";
import type { InterfaceMode, Membership, WorkspacePreferences } from "@tradefast/types";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useSession } from "../auth/session";
import { deviceSettings } from "../auth/storage";
import { supabase } from "../auth/supabase";

/** The TradeFast API. Every call carries the signed-in person's token. */
export const api: ApiClient = createApiClient({
  baseUrl: process.env["EXPO_PUBLIC_API_URL"] ?? "http://127.0.0.1:8787",
  getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
  // Signed out from another device: clear this one too.
  onUnauthorized: () => void supabase.auth.signOut({ scope: "local" }),
});

interface CompanyState {
  /** True while the person's companies are loading. */
  loading: boolean;
  /** Set when the companies could not be loaded (offline, server down). */
  failed: boolean;
  memberships: Membership[];
  /** The company in use; null when the person has none yet. */
  current: Membership | null;
  /**
   * What the person may do in the company in use. Null while loading, and
   * until two-step sign-in passes for roles that need it. Screens hide what
   * the person can't do; the API checks every request again.
   */
  access: EffectivePermissions | null;
  /** The person's workspace and interface mode here; null while loading. */
  preferences: WorkspacePreferences | null;
  /** Saves the person's own mode (null: their role's default). */
  setInterfaceMode: (mode: InterfaceMode | null) => Promise<void>;
  switchTo: (companyId: string) => Promise<void>;
  /** Reloads the list, then uses the given company if the person belongs to it. */
  refresh: (preferCompanyId?: string) => Promise<void>;
}

const CompanyContext = createContext<CompanyState | null>(null);
const SETTING = "company";

/** Remembers which company is in use on this device. The API checks membership. */
export function CompanyProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [access, setAccess] = useState<EffectivePermissions | null>(null);
  const [preferences, setPreferences] = useState<WorkspacePreferences | null>(null);
  // A new token (another company, or two-step sign-in passed) can change access.
  const accessToken = session?.access_token ?? null;

  useEffect(() => {
    let live = true;
    setAccess(null);
    setPreferences(null);
    if (!currentId || !accessToken) return;
    api
      .permissions(currentId)
      .then((a) => live && setAccess(a))
      .catch(() => undefined);
    api
      .workspace(currentId)
      .then((p) => live && setPreferences(p))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [currentId, accessToken]);

  const refresh = useCallback(
    async (prefer?: string) => {
      if (!userId) {
        setMemberships([]);
        setCurrentId(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setFailed(false);
      try {
        const list = (await api.me()).memberships;
        const remembered = prefer ?? (await deviceSettings.get(SETTING)) ?? undefined;
        const chosen = list.find((m) => m.companyId === remembered) ?? list[0] ?? null;
        setMemberships(list);
        setCurrentId(chosen?.companyId ?? null);
        if (chosen) await deviceSettings.set(SETTING, chosen.companyId);
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const switchTo = useCallback(
    async (companyId: string) => {
      if (!memberships.some((m) => m.companyId === companyId)) return;
      setCurrentId(companyId);
      await deviceSettings.set(SETTING, companyId);
    },
    [memberships],
  );

  const setInterfaceMode = useCallback(
    async (mode: InterfaceMode | null) => {
      if (!currentId) return;
      setPreferences(await api.setInterfaceMode(currentId, mode));
    },
    [currentId],
  );

  const value = useMemo(
    () => ({
      loading,
      failed,
      memberships,
      current: memberships.find((m) => m.companyId === currentId) ?? null,
      access,
      preferences,
      setInterfaceMode,
      switchTo,
      refresh,
    }),
    [
      loading,
      failed,
      memberships,
      currentId,
      access,
      preferences,
      setInterfaceMode,
      switchTo,
      refresh,
    ],
  );
  return <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>;
}

export function useCompany(): CompanyState {
  const ctx = useContext(CompanyContext);
  if (!ctx) throw new Error("useCompany must be used inside CompanyProvider");
  return ctx;
}

/** What the person may do in the company in use. */
export function usePermissions(): {
  access: EffectivePermissions | null;
  can: (permission: Permission) => boolean;
} {
  const { access } = useCompany();
  return { access, can: (permission) => can(access, permission) };
}

/** A random request key (UUID v4) for retry-safe creates. */
export function newRequestKey(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
