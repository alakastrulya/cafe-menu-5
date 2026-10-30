"use client";

import { useEffect, useState } from "react";
import { fullName, type Role } from "@/lib/roles";
import { staffFetch } from "./api";
import { useAdmin } from "./lang";
import { playNewOrderSound, unlockSound } from "./sound";
import TelegramConnect from "./TelegramConnect";

// Личные настройки сотрудника: имя и фамилия, телефон для входа, пароль,
// проверка звука новых заказов и подключение Telegram-бота.

type Profile = { name: string; last_name: string; phone: string | null; role: Role; telegram_linked: boolean };

const input = "mt-1 w-full rounded-xl border border-line bg-cream px-3 py-2.5 outline-none focus:border-accent";
const primary = "rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent-dark disabled:opacity-50";

function formatPhone(d: string | null) {
  return d && d.length === 11 ? `+${d[0]} ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}` : (d ?? "—");
}

export default function SettingsPage({ role, onProfileChange }: { role: Role; onProfileChange: (fullName: string) => void }) {
  const { t } = useAdmin();
  const s = t.settings;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    staffFetch<{ profile: Profile }>("/api/admin/profile")
      .then(({ profile }) => !cancelled && setProfile(profile))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!profile) {
    return error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : <p className="py-10 text-center text-muted">{t.common.loading}</p>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">{s.title}</h1>
      <ProfileCard
        profile={profile}
        role={role}
        onSaved={(p) => {
          setProfile(p);
          onProfileChange(fullName(p));
        }}
      />
      <PhoneCard profile={profile} onSaved={setProfile} />
      <PasswordCard />
      <Card title={s.soundTitle}>
        <p className="text-sm text-muted">{s.soundHint}</p>
        <button
          onClick={() => {
            unlockSound();
            setTimeout(playNewOrderSound, 50);
          }}
          className="mt-3 rounded-xl bg-paper px-4 py-2.5 font-medium ring-1 ring-line hover:bg-line"
        >
          {s.soundTest}
        </button>
      </Card>
      <Card title={s.telegramTitle}>
        <TelegramConnect />
      </Card>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-paper p-4 sm:p-5">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Status({ ok, error }: { ok: string | null; error: string | null }) {
  if (error) return <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>;
  if (ok) return <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800">✓ {ok}</p>;
  return null;
}

// Общая логика формы: блокировка кнопки, сообщение об успехе или ошибке
function useForm() {
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run(action: () => Promise<string>) {
    setBusy(true);
    setOk(null);
    setError(null);
    try {
      setOk(await action());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, ok, error, setError, run };
}

function ProfileCard({ profile, role, onSaved }: { profile: Profile; role: Role; onSaved: (p: Profile) => void }) {
  const { t } = useAdmin();
  const s = t.settings;
  const [name, setName] = useState(profile.name);
  const [lastName, setLastName] = useState(profile.last_name);
  const form = useForm();
  const changed = name.trim() !== profile.name || lastName.trim() !== profile.last_name;

  return (
    <Card title={s.profile}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void form.run(async () => {
            const { profile: p } = await staffFetch<{ profile: Profile }>("/api/admin/profile", {
              method: "PATCH",
              body: JSON.stringify({ name, last_name: lastName }),
            });
            onSaved(p);
            return s.profileSaved;
          });
        }}
        className="space-y-3"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            {s.name} <span className="text-red-700">*</span>
            <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={input} />
          </label>
          <label className="block text-sm font-medium">
            {s.lastName}
            <input maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} className={input} />
          </label>
        </div>
        <p className="text-xs text-muted">{s.lastNameHint}</p>
        <p className="text-sm">
          {s.role}: <b>{t.roles[role]}</b> <span className="text-muted">— {t.roleHints[role]}</span>
        </p>
        <Status ok={form.ok} error={form.error} />
        <button disabled={form.busy || !changed || !name.trim()} className={primary}>
          {form.busy ? t.common.saving : s.saveProfile}
        </button>
      </form>
    </Card>
  );
}

function PhoneCard({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const { t } = useAdmin();
  const s = t.settings;
  const [phone, setPhone] = useState("+7 ");
  const [password, setPassword] = useState("");
  const form = useForm();

  return (
    <Card title={s.phoneTitle}>
      <p className="mb-3 text-lg font-semibold tabular-nums">{formatPhone(profile.phone)}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void form.run(async () => {
            const { profile: p } = await staffFetch<{ profile: Profile }>("/api/admin/profile", {
              method: "POST",
              body: JSON.stringify({ action: "phone", phone, password }),
            });
            onSaved(p);
            setPhone("+7 ");
            setPassword("");
            return s.phoneChanged;
          });
        }}
        className="space-y-3"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            {s.newPhone}
            <input inputMode="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className={`${input} tabular-nums`} />
          </label>
          <label className="block text-sm font-medium">
            {s.currentPassword}
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </label>
        </div>
        <Status ok={form.ok} error={form.error} />
        <button disabled={form.busy} className={primary}>
          {form.busy ? t.common.saving : s.changePhone}
        </button>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const { t } = useAdmin();
  const s = t.settings;
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const form = useForm();

  return (
    <Card title={s.passwordTitle}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (password !== password2) return form.setError(t.register.mismatch);
          void form.run(async () => {
            await staffFetch("/api/admin/profile", { method: "POST", body: JSON.stringify({ action: "password", current, password }) });
            setCurrent("");
            setPassword("");
            setPassword2("");
            return s.passwordChanged;
          });
        }}
        className="space-y-3"
      >
        <label className="block text-sm font-medium sm:max-w-xs">
          {s.currentPassword}
          <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            {s.newPassword}
            <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
            <span className="mt-1 block text-xs font-normal text-muted">{t.register.passwordHint}</span>
          </label>
          <label className="block text-sm font-medium">
            {s.newPassword2}
            <input type="password" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} className={input} />
          </label>
        </div>
        <Status ok={form.ok} error={form.error} />
        <button disabled={form.busy} className={primary}>
          {form.busy ? t.common.saving : s.changePassword}
        </button>
      </form>
    </Card>
  );
}
