"use client";

import { useEffect, useState } from "react";
import { INTL_LOCALE } from "@/i18n/config";
import { canManageRole, fullName, type Role } from "@/lib/roles";
import { staffFetch } from "./api";
import { useAdmin } from "./lang";

// Раздел «Сотрудники»: приглашения, команда, роли, временный пароль.
// Сотрудник сам регистрируется по приглашению: телефон + 6-значный код.

type Member = {
  user_id: string;
  name: string;
  last_name: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  created_at: string;
  telegram_linked?: boolean;
  can_manage?: boolean;
};
type Invite = { phone: string; name: string; last_name: string; role: Role; code: string; created_at: string; expired: boolean; locked: boolean };
type InviteInput = { name: string; last_name: string; phone: string; role: Role };

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false; // буфер обмена недоступен — текст видно на экране
  }
}
type Me = { userId: string; role: Role; canAssign: Role[] };

function formatPhone(digits: string | null) {
  if (!digits) return "";
  const d = digits.replace(/\D/g, "");
  if (d.length !== 11) return digits;
  return `+${d[0]} ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}`;
}

const ROLE_STYLE: Record<Role, string> = {
  owner: "bg-ink text-cream",
  admin: "bg-accent/15 text-accent-dark",
  waiter: "bg-cream text-ink",
};

export default function StaffManager() {
  const { lang, t } = useAdmin();
  const [me, setMe] = useState<Me | null>(null);
  const [staff, setStaff] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [showInvite, setShowInvite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [site, setSite] = useState("");
  const [tempPassword, setTempPassword] = useState<{ name: string; password: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    staffFetch<{ me: Me; site: string; staff: Member[]; invites: Invite[] }>("/api/admin/staff")
      .then((data) => {
        if (cancelled) return;
        setMe(data.me);
        setSite(data.site);
        setStaff(data.staff);
        setInvites(data.invites);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, []);

  function flash(text: string) {
    setSaved(text);
    setTimeout(() => setSaved((s) => (s === text ? null : s)), 2500);
  }
  async function act(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!me) {
    return error ? (
      <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>
    ) : (
      <p className="py-10 text-center text-muted">{t.common.loading}</p>
    );
  }

  const date = (iso: string) => new Date(iso).toLocaleDateString(INTL_LOCALE[lang], { day: "numeric", month: "long" });
  const order: Record<Role, number> = { owner: 0, admin: 1, waiter: 2 };
  const team = [...staff].sort((a, b) => order[a.role] - order[b.role] || a.created_at.localeCompare(b.created_at));

  const inviteName = (i: Invite) => fullName(i) || formatPhone(i.phone);
  const inviteLink = (i: Invite) => `${site || window.location.origin}/admin?code=${i.code}`;

  const invite = (data: InviteInput) =>
    act(async () => {
      const { invite } = await staffFetch<{ invite: Invite }>("/api/admin/staff", { method: "POST", body: JSON.stringify(data) });
      setInvites((prev) => [...prev.filter((i) => i.phone !== invite.phone), invite]);
      setShowInvite(false);
      flash(t.staff.invited(inviteName(invite)));
    });

  const cancelInvite = (i: Invite) => {
    if (!confirm(t.staff.confirmCancelInvite(inviteName(i)))) return;
    void act(async () => {
      await staffFetch(`/api/admin/staff?invite=${encodeURIComponent(i.phone)}`, { method: "DELETE" });
      setInvites((prev) => prev.filter((x) => x.phone !== i.phone));
      flash(t.staff.inviteCancelled(inviteName(i)));
    });
  };

  const copyInvite = async (i: Invite) => {
    if (await copy(t.staff.inviteMessage(i.name || inviteName(i), inviteLink(i), i.code))) {
      setCopied(i.phone);
      setTimeout(() => setCopied((c) => (c === i.phone ? null : c)), 2000);
    }
  };

  const memberName = (m: Member) => m.full_name || m.email || formatPhone(m.phone);

  const changeRole = (m: Member, role: Role) =>
    act(async () => {
      const { member } = await staffFetch<{ member: Member }>("/api/admin/staff", {
        method: "PATCH",
        body: JSON.stringify({ user_id: m.user_id, role }),
      });
      setStaff((prev) => prev.map((x) => (x.user_id === m.user_id ? { ...member, can_manage: x.can_manage } : x)));
      flash(t.staff.roleChanged(memberName(m), t.roles[role]));
    });

  const remove = (m: Member) => {
    const name = memberName(m);
    if (!confirm(t.staff.confirmRemove(name))) return;
    void act(async () => {
      await staffFetch(`/api/admin/staff?user_id=${encodeURIComponent(m.user_id)}`, { method: "DELETE" });
      setStaff((prev) => prev.filter((x) => x.user_id !== m.user_id));
      flash(t.staff.removed(name));
    });
  };

  const resetPassword = (m: Member) => {
    const name = memberName(m);
    if (!confirm(t.staff.confirmResetPassword(name))) return;
    void act(async () => {
      const { password } = await staffFetch<{ password: string }>("/api/admin/staff", {
        method: "PATCH",
        body: JSON.stringify({ user_id: m.user_id, action: "password" }),
      });
      setTempPassword({ name, password });
    });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Временный пароль показываем, пока его не закроют — чтобы успели передать */}
      {tempPassword && (
        <div className="rounded-2xl border-2 border-accent bg-paper p-4">
          <p className="whitespace-pre-line text-sm">{t.staff.newPassword(tempPassword.name, tempPassword.password)}</p>
          <p className="mt-2 select-all font-mono text-2xl font-bold tracking-wider">{tempPassword.password}</p>
          <div className="mt-3 flex gap-2">
            <button onClick={() => copy(tempPassword.password)} className="rounded-xl bg-cream px-3 py-2 text-sm font-medium hover:bg-line">
              {t.staff.copy}
            </button>
            <button onClick={() => setTempPassword(null)} className="rounded-xl px-3 py-2 text-sm text-muted hover:bg-cream">
              {t.telegram.close}
            </button>
          </div>
        </div>
      )}

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {showInvite ? (
        <InviteForm canAssign={me.canAssign} busy={busy} onCancel={() => setShowInvite(false)} onSubmit={invite} />
      ) : (
        <button
          onClick={() => {
            setError(null);
            setShowInvite(true);
          }}
          className="rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent-dark"
        >
          {t.staff.invite}
        </button>
      )}

      {invites.length > 0 && (
        <section>
          <h2 className="mb-1 text-lg font-bold">{t.staff.pending}</h2>
          <p className="mb-2 text-xs text-muted">{t.staff.pendingNote}</p>
          <ul className="divide-y divide-line rounded-2xl bg-paper">
            {invites.map((i) => (
              <li key={i.phone} className="flex flex-wrap items-center gap-3 p-3 sm:px-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{inviteName(i)}</p>
                  <p className="truncate text-sm text-muted tabular-nums">{formatPhone(i.phone)}</p>
                  {(i.expired || i.locked) && (
                    <p className="text-sm text-amber-700">{i.locked ? t.staff.locked : t.staff.expired}</p>
                  )}
                </div>
                {i.code && !i.expired && !i.locked && (
                  <div className="text-center">
                    <p className="text-[10px] uppercase tracking-wide text-muted">{t.staff.code}</p>
                    <p className="font-mono text-lg font-bold tracking-widest">{i.code}</p>
                  </div>
                )}
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ROLE_STYLE[i.role]}`}>{t.roles[i.role]}</span>
                {canManageRole(me.role, i.role) && (
                  <div className="flex gap-1">
                    {i.code && !i.expired && !i.locked && (
                      <button onClick={() => copyInvite(i)} className="rounded-xl bg-cream px-3 py-2 text-sm font-medium hover:bg-line">
                        {copied === i.phone ? `✓ ${t.staff.copied}` : t.staff.copyInvite}
                      </button>
                    )}
                    <button disabled={busy} onClick={() => cancelInvite(i)} className="rounded-xl px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50">
                      {t.staff.cancelInvite}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-lg font-bold">{t.staff.team}</h2>
        <ul className="divide-y divide-line rounded-2xl bg-paper">
          {team.map((m) => {
            const self = m.user_id === me.userId;
            const manageable = !self && !!m.can_manage;
            const canChangeRole = manageable && me.role === "owner";
            const senior = !self && m.role === "owner" && me.role === "owner" && !m.can_manage;
            return (
              <li key={m.user_id} className="flex flex-wrap items-center gap-3 p-3 sm:px-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {memberName(m)}
                    {self && <span className="ml-2 text-sm font-normal text-muted">({t.staff.you})</span>}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {[formatPhone(m.phone), t.staff.joined(date(m.created_at)), m.telegram_linked ? t.telegram.linked : ""].filter(Boolean).join(" · ")}
                  </p>
                  {senior && <p className="text-xs text-muted">🔒 {t.staff.senior}</p>}
                </div>
                {canChangeRole ? (
                  <select
                    value={m.role}
                    disabled={busy}
                    onChange={(e) => changeRole(m, e.target.value as Role)}
                    aria-label={t.staff.role}
                    className="rounded-xl border border-line bg-cream px-3 py-2 text-sm font-medium outline-none focus:border-accent"
                  >
                    {me.canAssign.map((r) => (
                      <option key={r} value={r}>
                        {t.roles[r]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ROLE_STYLE[m.role]}`}>{t.roles[m.role]}</span>
                )}
                {manageable && (
                  <div className="flex gap-1">
                    <button disabled={busy} onClick={() => resetPassword(m)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-cream">
                      🔑 {t.staff.resetPassword}
                    </button>
                    <button disabled={busy} onClick={() => remove(m)} className="rounded-xl px-3 py-2 text-sm font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-50">
                      🗑 {t.common.remove}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {saved && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 flex justify-center px-4">
          <p className="mb-2 rounded-xl bg-ink px-4 py-3 text-sm text-cream shadow-lg">✓ {saved}</p>
        </div>
      )}
    </div>
  );
}

function InviteForm({
  canAssign,
  busy,
  onCancel,
  onSubmit,
}: {
  canAssign: Role[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (data: InviteInput) => void;
}) {
  const { t } = useAdmin();
  const [form, setForm] = useState<InviteInput>({ name: "", last_name: "", phone: "+7 ", role: canAssign[0] ?? "waiter" });
  const input = "mt-1 w-full rounded-xl border border-line bg-cream px-3 py-2.5 font-normal outline-none focus:border-accent";
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form);
      }}
      className="space-y-4 rounded-2xl bg-paper p-4"
    >
      <div>
        <p className="font-semibold">{t.staff.inviteTitle}</p>
        <p className="mt-1 text-sm text-muted">{t.staff.inviteHint}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm font-semibold">
          {t.staff.name}
          <input value={form.name} onChange={set("name")} required maxLength={60} autoComplete="off" className={input} />
        </label>
        <label className="block text-sm font-semibold">
          {t.staff.lastName}
          <input value={form.last_name} onChange={set("last_name")} maxLength={60} autoComplete="off" placeholder={t.staff.lastNameHint} className={input} />
        </label>
        <label className="block text-sm font-semibold">
          {t.staff.phone}
          <input type="tel" inputMode="tel" value={form.phone} onChange={set("phone")} required autoComplete="off" className={`${input} tabular-nums`} />
        </label>
      </div>
      {canAssign.length > 1 ? (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t.staff.role}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {canAssign.map((r) => (
              <label
                key={r}
                className={`flex cursor-pointer gap-2 rounded-xl border p-3 text-sm ${form.role === r ? "border-accent bg-cream" : "border-line"}`}
              >
                <input type="radio" name="role" value={r} checked={form.role === r} onChange={set("role")} className="mt-0.5" />
                <span>
                  <span className="block font-semibold">{t.roles[r]}</span>
                  <span className="text-muted">{t.roleHints[r]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="text-sm text-muted">{t.staff.adminCanInviteWaiters}</p>
      )}
      <div className="flex gap-2">
        <button disabled={busy} className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-dark disabled:opacity-50">
          {busy ? t.common.saving : t.staff.sendInvite}
        </button>
        <button type="button" onClick={onCancel} className="rounded-xl bg-cream px-4 py-2.5 font-medium hover:bg-line">
          {t.common.cancel}
        </button>
      </div>
    </form>
  );
}
