"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { isBrowserSupabaseConfigured, supabaseBrowser } from "@/lib/supabase-browser";
import { asRole, fullName, type Role } from "@/lib/roles";
import { useMounted } from "@/store/cart";
import { unlockSound } from "./sound";
import { AdminLangSwitcher, currentAdminLang, useAdmin } from "./lang";
import AdminShell from "./AdminShell";

type Gate =
  | { state: "checking" }
  | { state: "signedOut" }
  | { state: "notStaff"; user: User }
  | { state: "staff"; user: User; name: string; role: Role };

export default function AdminApp() {
  // Язык панели хранится на устройстве — ждём, пока браузер его прочитает
  const mounted = useMounted();
  const { t } = useAdmin();
  if (!mounted) return null;

  if (!isBrowserSupabaseConfigured) {
    return (
      <Centered>
        <h1 className="text-xl font-bold">{t.common.panelTitle}</h1>
        <p className="mt-2 text-muted">{t.common.notConfigured}</p>
      </Centered>
    );
  }
  return <AuthGate />;
}

function AuthGate() {
  const { t } = useAdmin();
  const [gate, setGate] = useState<Gate>({ state: "checking" });

  useEffect(() => {
    const db = supabaseBrowser();
    let cancelled = false;

    async function resolve(user: User | null) {
      if (!user) return !cancelled && setGate({ state: "signedOut" });
      const { data } = await db.from("staff").select("name, last_name, role").eq("user_id", user.id).maybeSingle();
      if (cancelled) return;
      setGate(data ? { state: "staff", user, name: fullName(data), role: asRole(data.role) } : { state: "notStaff", user });
    }

    db.auth.getSession().then(({ data }) => resolve(data.session?.user ?? null));
    const { data: sub } = db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") resolve(session?.user ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signOut = () => supabaseBrowser().auth.signOut();

  switch (gate.state) {
    case "checking":
      return (
        <Centered>
          <p className="text-muted">{t.common.loading}</p>
        </Centered>
      );
    case "signedOut":
      return <SignInOrUp />;
    case "notStaff":
      return (
        <Centered>
          <h1 className="text-xl font-bold">{t.login.noAccessTitle}</h1>
          <p className="mt-2 text-muted">{t.login.noAccess(gate.user.email ?? "")}</p>
          <button onClick={signOut} className="mt-4 rounded-xl bg-cream px-4 py-2 font-medium hover:bg-line">
            {t.common.signOut}
          </button>
        </Centered>
      );
    case "staff":
      return (
        <AdminShell
          staffName={gate.name || gate.user.email || ""}
          role={gate.role}
          onSignOut={signOut}
          onProfileChange={(name) => setGate({ ...gate, name })}
        />
      );
  }
}

type Mode = "signIn" | "signUp" | "reset";

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-lang": currentAdminLang() },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`);
  return data as T;
}

type Session = { access_token: string; refresh_token: string };
const applySession = (session: Session | null | undefined) => session && supabaseBrowser().auth.setSession(session);

// Вход по телефону и паролю, регистрация по коду приглашения, сброс пароля через Telegram
function SignInOrUp() {
  const { t } = useAdmin();
  // Ссылка из приглашения: /admin?code=123456 — сразу открываем регистрацию с этим кодом
  const [inviteCode] = useState(() => new URLSearchParams(window.location.search).get("code")?.replace(/\D/g, "").slice(0, 6) ?? "");
  const [mode, setMode] = useState<Mode>(inviteCode ? "signUp" : "signIn");
  const [phone, setPhone] = useState("+7 ");
  const [code, setCode] = useState(inviteCode);
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const switchTo = (m: Mode) => {
    setMode(m);
    setError(null);
    setInfo(null);
    setPassword("");
    setPassword2("");
    if (m !== "signUp") setCode("");
  };

  async function signIn(login: string, pass: string) {
    const { session } = await post<{ session: Session }>("/api/staff/login", { login, password: pass });
    await applySession(session);
  }

  async function sendResetCode() {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await post("/api/staff/reset", { step: "send", phone });
      setCodeSent(true);
      setInfo(t.reset.sent);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    unlockSound(); // браузеры разрешают звук только после действия пользователя
    setError(null);
    if (mode === "reset" && !codeSent) return sendResetCode();
    if (mode !== "signIn" && password !== password2) return setError(t.register.mismatch);
    setBusy(true);
    try {
      if (mode === "signUp") {
        const { session } = await post<{ session: Session | null }>("/api/staff/register", { phone, code, password });
        if (session) await applySession(session);
        else await signIn(phone, password);
        window.history.replaceState(null, "", "/admin"); // убираем код из адреса
      } else if (mode === "reset") {
        await post("/api/staff/reset", { step: "confirm", phone, code, password });
        await signIn(phone, password);
      } else {
        await signIn(phone, password);
      }
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const input = "mt-1 w-full rounded-xl border border-line bg-cream px-3 py-2.5 outline-none focus:border-accent";
  const title = mode === "signUp" ? t.register.title : mode === "reset" ? t.reset.title : t.common.panelTitle;
  const hint = mode === "signUp" ? t.register.hint : mode === "reset" ? t.reset.hint : t.login.subtitle;
  const needsNewPassword = mode === "signUp" || (mode === "reset" && codeSent);
  const submitLabel =
    mode === "signUp"
      ? busy ? t.register.submitting : t.register.submit
      : mode === "reset"
        ? codeSent ? t.reset.submit : busy ? t.reset.sending : t.reset.send
        : busy ? t.login.submitting : t.login.submit;

  return (
    <Centered>
      <form onSubmit={submit} className="w-full space-y-4 text-left">
        <div className="text-center">
          <p className="text-4xl">{mode === "reset" ? "🔐" : "🏕️"}</p>
          <h1 className="mt-2 text-xl font-bold">{title}</h1>
          <p className="text-sm text-muted">{hint}</p>
        </div>
        <label className="block">
          <span className="text-sm font-medium">{t.login.phone}</span>
          <input
            type="text"
            inputMode="tel"
            autoComplete="username"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t.login.phonePlaceholder}
            disabled={mode === "reset" && codeSent}
            className={`${input} tabular-nums disabled:opacity-60`}
          />
        </label>
        {(mode === "signUp" || (mode === "reset" && codeSent)) && (
          <label className="block">
            <span className="text-sm font-medium">{mode === "signUp" ? t.register.code : t.reset.code}</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className={`${input} text-center text-lg tracking-[0.4em] tabular-nums`}
            />
          </label>
        )}
        {mode === "signIn" && (
          <label className="block">
            <span className="flex items-baseline justify-between text-sm font-medium">
              {t.login.password}
              <button type="button" onClick={() => switchTo("reset")} className="text-xs font-normal text-accent hover:underline">
                {t.login.forgot}
              </button>
            </span>
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </label>
        )}
        {needsNewPassword && (
          <>
            <label className="block">
              <span className="text-sm font-medium">{mode === "signUp" ? t.register.password : t.reset.newPassword}</span>
              <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
              <span className="mt-1 block text-xs text-muted">{t.register.passwordHint}</span>
            </label>
            <label className="block">
              <span className="text-sm font-medium">{t.register.password2}</span>
              <input type="password" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} className={input} />
            </label>
          </>
        )}
        {info && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{info}</p>}
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-accent py-3 font-semibold text-white hover:bg-accent-dark disabled:opacity-50">
          {submitLabel}
        </button>
        {mode === "reset" && codeSent && (
          <button type="button" disabled={busy} onClick={sendResetCode} className="w-full text-sm text-muted hover:text-ink">
            {t.reset.send}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setCodeSent(false);
            switchTo(mode === "signIn" ? "signUp" : "signIn");
          }}
          className="w-full rounded-xl py-2 text-sm font-medium text-accent hover:bg-cream"
        >
          {mode === "signIn" ? t.login.newEmployee : mode === "reset" ? t.reset.back : t.login.haveAccount}
        </button>
      </form>
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 py-8">
      <AdminLangSwitcher />
      <div className="w-full max-w-sm rounded-2xl bg-paper p-6 text-center">{children}</div>
    </div>
  );
}
