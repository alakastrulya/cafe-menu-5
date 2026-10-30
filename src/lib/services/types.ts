import type { AdminDictionary } from "@/i18n/admin";
import type { Role } from "../roles";

// Кто выполняет действие — сотрудник с сайта или из Telegram-бота.
// t — тексты на его языке (для понятных сообщений об ошибках).
// ownerSince — с какого момента владелец (старший владелец управляет младшими, не наоборот)
export type Actor = { userId: string; name: string; role: Role; ownerSince?: string | null; t: AdminDictionary };

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (error: string, status = 400): Result<never> => ({ ok: false, error, status });

// Ответ API-маршрута из результата сервиса
export function toResponse<T>(result: Result<T>, wrap: (data: T) => unknown) {
  return result.ok ? Response.json(wrap(result.data)) : Response.json({ error: result.error }, { status: result.status });
}
