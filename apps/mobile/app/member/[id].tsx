import { ApiClientError } from "@tradefast/api-client";
import {
  PERMISSION_DEFS,
  RECORD_SCOPE_LABELS,
  can,
  grantableCustomRoles,
  grantableRoles,
  isPermission,
  type CustomRoleSummary,
} from "@tradefast/permissions";
import { COMPANY_ROLE_LABELS, type CompanyRole, type MemberAccess } from "@tradefast/types";
import { Badge, Button, Card, EmptyState, Text } from "@tradefast/ui/native";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { api, useCompany } from "../../src/company/CompanyContext";
import { RolePicker, type RoleChoice } from "../../src/team/RolePicker";

const MESSAGES: Partial<Record<string, string>> = {
  seat_limit_reached:
    "Every seat on your plan is in use. Remove someone or cancel an invite first. Subcontractors don't use a seat.",
  not_allowed: "You can't make that change. You can only give access you have yourself.",
  member_not_found: "That person is no longer on the team.",
};

function message(e: unknown): string {
  if (e instanceof ApiClientError) {
    if (e.code === "invalid_input") return Object.values(e.fields ?? {})[0] ?? "Check the change.";
    const known = MESSAGES[e.code];
    if (known) return known;
  }
  return "We couldn't reach TradeFast. Check your connection and try again.";
}

/**
 * One person on the team: role, suspend, reactivate and remove. Per-person
 * permissions are shown here and changed on the web.
 */
export default function Member() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { current, access } = useCompany();
  const companyId = current?.companyId ?? "";
  const [member, setMember] = useState<MemberAccess | null>(null);
  const [role, setRole] = useState<RoleChoice>({ role: "technician", customRoleId: null });
  const [customRoles, setCustomRoles] = useState<CustomRoleSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const label = name || "This person";

  const load = useCallback(() => {
    if (!companyId || !id || !can(access, "team.manage")) return;
    api
      .member(companyId, id)
      .then((m) => {
        setMember(m);
        setRole({ role: m.role, customRoleId: m.customRoleId });
      })
      .catch((e: unknown) => setError(message(e)));
    api
      .roles(companyId)
      .then(setCustomRoles)
      .catch(() => setCustomRoles([]));
  }, [companyId, id, access]);
  useEffect(load, [load]);

  if (access && !can(access, "team.manage")) {
    return (
      <AuthScreen title="Team member">
        <EmptyState
          title="Managing the team is for managers"
          description="Ask the owner or general manager to change someone's access."
        />
        <Button variant="ghost" fullWidth onPress={() => router.back()}>
          Back
        </Button>
      </AuthScreen>
    );
  }

  const change = async (
    input:
      | { role: CompanyRole; customRoleId: string | null }
      | { status: "active" | "suspended" | "removed" },
    done: string,
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const next = await api.updateMember(companyId, id, input);
      if ("status" in input && input.status === "removed") {
        router.back();
        return;
      }
      setMember(next);
      setNotice(done);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const roles = grantableRoles(access);
  const ownerLocked = member?.role === "owner" && access?.role !== "owner";
  return (
    <AuthScreen
      title={label}
      lead={member ? (member.customRoleName ?? COMPANY_ROLE_LABELS[member.role]) : "Loading…"}
    >
      <FormMessage error={error} notice={notice} />
      {member && ownerLocked ? (
        <EmptyState
          title="Only owners change owners"
          description="An owner has every permission. Another owner can change their role."
        />
      ) : null}
      {member && !ownerLocked ? (
        <>
          <Card>
            <View style={{ gap: 12 }}>
              <Text variant="heading" role="heading" aria-level={2}>
                Change role
              </Text>
              <RolePicker
                roles={roles}
                customRoles={grantableCustomRoles(access, customRoles)}
                value={role}
                onChange={setRole}
              />
              <Text variant="caption" color="textMuted">
                Records they see:{" "}
                {RECORD_SCOPE_LABELS[member.recordScope ?? member.roleRecordScope]}
              </Text>
              <Button
                fullWidth
                loading={busy}
                disabled={role.role === member.role && role.customRoleId === member.customRoleId}
                onPress={() => void change(role, "Role saved.")}
              >
                Save role
              </Button>
            </View>
          </Card>
          {member.overrides.length > 0 ? (
            <Card>
              <View style={{ gap: 8 }}>
                <Text variant="heading" role="heading" aria-level={2}>
                  Changed for {label}
                </Text>
                {member.overrides.map((o) => (
                  <View
                    key={o.permission}
                    style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}
                  >
                    <Text style={{ flexShrink: 1 }}>
                      {isPermission(o.permission)
                        ? PERMISSION_DEFS[o.permission].label
                        : o.permission}
                    </Text>
                    <Badge tone={o.effect === "grant" ? "success" : "warning"}>
                      {o.effect === "grant" ? "Allowed" : "Blocked"}
                    </Badge>
                  </View>
                ))}
                <Text variant="caption" color="textMuted">
                  Change single permissions on the web, under Team.
                </Text>
              </View>
            </Card>
          ) : null}
          <Card>
            <View style={{ gap: 12 }}>
              <Text variant="heading" role="heading" aria-level={2}>
                Access
              </Text>
              <Text color="textMuted">
                {member.status === "suspended"
                  ? `${label} is suspended and can't use this company. Their records stay.`
                  : `Suspending stops ${label} using this company right away. Their records stay.`}
              </Text>
              <Button
                variant="secondary"
                fullWidth
                loading={busy}
                onPress={() =>
                  void (member.status === "suspended"
                    ? change({ status: "active" }, "Reactivated.")
                    : change({ status: "suspended" }, "Suspended."))
                }
              >
                {member.status === "suspended" ? "Reactivate" : "Suspend"}
              </Button>
              {confirming ? (
                <View style={{ gap: 8 }} testID="confirm-remove">
                  <Text>
                    Remove {label}? They lose access at once and need a new invite to come back.
                  </Text>
                  <Button
                    variant="danger"
                    fullWidth
                    loading={busy}
                    onPress={() => void change({ status: "removed" }, "")}
                  >
                    {`Remove ${label}`}
                  </Button>
                  <Button variant="ghost" fullWidth onPress={() => setConfirming(false)}>
                    Keep them
                  </Button>
                </View>
              ) : (
                <Button variant="ghost" fullWidth onPress={() => setConfirming(true)}>
                  Remove from team
                </Button>
              )}
            </View>
          </Card>
        </>
      ) : null}
      <Button variant="ghost" fullWidth onPress={() => router.back()}>
        Back
      </Button>
    </AuthScreen>
  );
}
