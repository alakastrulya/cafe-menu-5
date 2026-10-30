import "server-only";
import { adminDictFor, type AdminDictionary } from "@/i18n/admin";
import { asRole, fullName, type Role } from "./roles";
import { isSupabaseConfigured, supabaseAdmin } from "./supabase";

export type StaffUser = { userId: string; name: string; role: Role; ownerSince: string | null; t: AdminDictionary };

// Проверяет, что запрос пришёл от сотрудника: панель отправляет токен входа
// в заголовке Authorization, а мы сверяем его с Supabase и таблицей staff.
// Заодно возвращает словарь на языке панели (заголовок x-lang).
export async function requireStaff(request: Request): Promise<StaffUser | Response> {
  const t = adminDictFor(request);
  if (!isSupabaseConfigured) return Response.json({ error: t.errors.notConfigured }, { status: 503 });

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: t.errors.needLogin }, { status: 401 });

  const db = supabaseAdmin();
  // getClaims проверяет подпись токена на месте (ключи кешируются), без отдельного запроса
  // в Supabase на каждое нажатие — так панель отвечает быстрее. Если у проекта старый тип ключей,
  // библиотека сама сделает обычную проверку через сервер.
  const { data: auth, error } = await db.auth.getClaims(token);
  const userId = auth?.claims?.sub;
  if (error || !userId) return Response.json({ error: t.errors.sessionExpired }, { status: 401 });

  // Удалённый сотрудник сюда не пройдёт: его запись в staff удаляется вместе с аккаунтом
  const { data: staff } = await db.from("staff").select("name, last_name, role, owner_since").eq("user_id", userId).maybeSingle();
  if (!staff) return Response.json({ error: t.errors.noAccess }, { status: 403 });

  return { userId, name: fullName(staff), role: asRole(staff.role), ownerSince: staff.owner_since ?? null, t };
}
