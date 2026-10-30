import "server-only";

// Общие правила для приглашений и регистрации сотрудников

export const INVITE_DAYS = 14; // сколько действует приглашение
export const MAX_PHONE_ATTEMPTS = 5; // после стольких неверных кодов приглашение блокируется
export const MAX_LOGIN_ATTEMPTS = 5; // после стольких неверных паролей вход блокируется на время
export const LOGIN_LOCK_MINUTES = 15;
export const RESET_CODE_MINUTES = 10; // сколько действует код сброса пароля из Telegram

// "+7 (701) 123-45-67", "8 701 123 45 67", "7011234567" -> "77011234567"
export function normalizePhone(raw: unknown): string | null {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.length === 10) d = "7" + d;
  if (d.length === 11 && d.startsWith("8")) d = "7" + d.slice(1);
  return /^7\d{10}$/.test(d) ? d : null;
}

export function normalizeEmail(raw: unknown): string | null {
  const email = String(raw ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null;
}

export function inviteExpired(createdAt: string) {
  return Date.now() - new Date(createdAt).getTime() > INVITE_DAYS * 24 * 3600_000;
}

export function cleanName(raw: unknown) {
  return String(raw ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
}

// Пароль сотрудника: от 8 до 72 символов (ограничение Supabase)
export const passwordOk = (p: unknown): p is string => typeof p === "string" && p.length >= 8 && p.length <= 72;

// Шестизначный код (приглашение, сброс пароля)
export function randomCode() {
  return String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
}

// Временный пароль, который руководитель передаёт сотруднику: без похожих букв и цифр
export function randomPassword(length = 10) {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export async function sha256(text: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Вход в Supabase Auth — по почте. Сотрудники входят по телефону, поэтому новым
// сотрудникам заводим техническую почту, которую никто не видит и на которую ничего не приходит.
export const technicalEmail = (phone: string) => `p${phone}-${randomCode()}@staff.kochevniki.app`;
