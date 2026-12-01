import { ApiClientError } from "@tradefast/api-client";
import {
  can,
  grantableCustomRoles,
  grantableRoles,
  type CustomRoleSummary,
} from "@tradefast/permissions";
import { COMPANY_ROLE_LABELS, type TeamOverview } from "@tradefast/types";
import { Badge, Button, Card, EmptyState, ListRow, Text, TextField } from "@tradefast/ui/native";
import { fieldErrors, inviteInput } from "@tradefast/validation";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Share, View } from "react-native";
import { AuthScreen, FormMessage } from "../src/auth/AuthScreen";
import { useSession } from "../src/auth/session";
import { api, newRequestKey, useCompany } from "../src/company/CompanyContext";
import { RolePicker, type RoleChoice } from "../src/team/RolePicker";

const MESSAGES: Partial<Record<string, string>> = {
  seat_limit_reached: "Every seat on your plan is in use. Subcontractors don't use a seat.",
  already_on_team: "That person is already on the team.",
  already_invited: "That email already has an open invite.",
  not_allowed: "You can't invite someone to that role.",
};

/** The team, open invites, and inviting someone. */
export default function Team() {
  const { current, access } = useCompany();
  const { session } = useSession();
  const companyId = current?.companyId ?? "";
  const roles = grantableRoles(access);
  const [team, setTeam] = useState<TeamOverview | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<RoleChoice>({ role: "technician", customRoleId: null });
  const [customRoles, setCustomRoles] = useState<CustomRoleSummary[]>([]);
  const [requestKey, setRequestKey] = useState(newRequestKey);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!companyId || !can(access, "team.view")) return;
    api
      .team(companyId)
      .then((t) => {
        setTeam(t);
        setLoadError(false);
      })
      .catch(() => setLoadError(true));
    api
      .roles(companyId)
      .then(setCustomRoles)
      .catch(() => setCustomRoles([]));
  }, [companyId, access]);
  // Loads on open, and again when coming back after changing someone.
  useFocusEffect(load);

  if (access && !can(access, "team.view")) {
    return (
      <AuthScreen title="Team">
        <EmptyState
          title="The team list is for managers"
          description="Ask the owner or office manager if you need to see who's on the team."
        />
        <Button variant="ghost" fullWidth onPress={() => router.back()}>
          Back
        </Button>
      </AuthScreen>
    );
  }

  const invite = async () => {
    const parsed = inviteInput.safeParse({ email, ...role });
    setFields(parsed.success ? {} : fieldErrors(parsed.error));
    setError(null);
    setNotice(null);
    if (!parsed.success) return;
    setBusy(true);
    try {
      const sent = await api.invite(companyId, parsed.data, requestKey);
      setNotice(
        sent.emailSent ? `Invite sent to ${sent.email}.` : `Invite made for ${sent.email}.`,
      );
      setLink(sent.link);
      setEmail("");
      setRequestKey(newRequestKey());
      load();
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "invalid_input") setFields(e.fields);
      else if (e instanceof ApiClientError && MESSAGES[e.code]) setError(MESSAGES[e.code] ?? null);
      else setError("We couldn't reach TradeFast. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    await api.cancelInvite(companyId, id).catch(() => undefined);
    load();
  };

  return (
    <AuthScreen
      title="Team"
      lead={
        team
          ? `${team.seats.used} of ${team.seats.limit} seats used. Subcontractors don't use a seat.`
          : undefined
      }
    >
      {loadError ? <FormMessage error="Can't load the team right now." /> : null}
      {can(access, "team.invite") ? (
        <Card>
          <View style={{ gap: 12 }}>
            <Text variant="heading" role="heading" aria-level={2}>
              Invite someone
            </Text>
            <FormMessage error={error} notice={notice} />
            {link ? (
              <View style={{ gap: 8 }}>
                <Text variant="caption" color="textMuted" selectable testID="invite-link">
                  {link}
                </Text>
                <Button variant="secondary" onPress={() => void Share.share({ message: link })}>
                  Share link
                </Button>
              </View>
            ) : null}
            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="off"
              error={fields["email"]}
            />
            <RolePicker
              roles={roles}
              customRoles={grantableCustomRoles(access, customRoles)}
              value={role}
              onChange={setRole}
            />
            <Button fullWidth loading={busy} onPress={() => void invite()}>
              Send invite
            </Button>
          </View>
        </Card>
      ) : null}
      {team ? (
        <Card padded={false}>
          <View style={{ padding: 16 }}>
            <Text variant="heading" role="heading" aria-level={2}>
              People ({team.members.length})
            </Text>
          </View>
          {team.members.map((m) => (
            <ListRow
              key={m.membershipId}
              title={m.displayName || m.email}
              subtitle={`${m.customRoleName ?? COMPANY_ROLE_LABELS[m.role]} · ${m.email}`}
              trailing={
                m.userId === session?.user.id ? (
                  <Badge tone="info">You</Badge>
                ) : m.status === "suspended" ? (
                  <Badge tone="warning">Suspended</Badge>
                ) : undefined
              }
              {...(can(access, "team.manage") && m.userId !== session?.user.id
                ? {
                    onPress: () =>
                      router.push({
                        pathname: "/member/[id]",
                        params: { id: m.membershipId, name: m.displayName || m.email },
                      }),
                  }
                : {})}
            />
          ))}
        </Card>
      ) : null}
      {team && team.invites.length > 0 ? (
        <Card padded={false}>
          <View style={{ padding: 16 }}>
            <Text variant="heading" role="heading" aria-level={2}>
              Open invites ({team.invites.length})
            </Text>
          </View>
          {team.invites.map((i) => (
            <ListRow
              key={i.id}
              title={i.email}
              subtitle={
                customRoles.find((c) => c.id === i.customRoleId)?.name ??
                COMPANY_ROLE_LABELS[i.role]
              }
              trailing={
                can(access, "team.invite") ? (
                  <Button
                    variant="ghost"
                    accessibilityHint={`Cancels the invite to ${i.email}`}
                    onPress={() => void cancel(i.id)}
                  >
                    Cancel
                  </Button>
                ) : undefined
              }
            />
          ))}
        </Card>
      ) : null}
      <Button variant="ghost" fullWidth onPress={() => router.back()}>
        Back
      </Button>
    </AuthScreen>
  );
}
