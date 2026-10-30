import { requireStaff } from "@/lib/staff-auth";
import { supabaseAdmin } from "@/lib/supabase";
import { botUsername, isTelegramConfigured } from "@/lib/telegram/api";

// Подключение Telegram из панели.
// GET    — { configured, linked, username }
// POST   — одноразовая ссылка t.me/бот?start=… (действует 15 минут)
// DELETE — отключить Telegram от своего аккаунта

const LINK_MINUTES = 15;

export async function GET(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const { data } = await supabaseAdmin().from("staff").select("telegram_chat_id").eq("user_id", staff.userId).single();
  return Response.json({
    configured: isTelegramConfigured,
    linked: data?.telegram_chat_id != null,
    username: isTelegramConfigured ? await botUsername() : null,
  });
}

export async function POST(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const username = isTelegramConfigured ? await botUsername() : null;
  if (!username) return Response.json({ error: "Telegram bot is not configured" }, { status: 503 });

  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const expires = new Date(Date.now() + LINK_MINUTES * 60_000).toISOString();
  const { error } = await supabaseAdmin().from("staff").update({ tg_link_token: token, tg_link_expires: expires }).eq("user_id", staff.userId);
  if (error) return Response.json({ error: staff.t.errors.saveFailed(error.message) }, { status: 500 });
  return Response.json({ url: `https://t.me/${username}?start=${token}` });
}

export async function DELETE(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const { error } = await supabaseAdmin().from("staff").update({ telegram_chat_id: null, tg_state: null }).eq("user_id", staff.userId);
  if (error) return Response.json({ error: staff.t.errors.saveFailed(error.message) }, { status: 500 });
  return Response.json({ ok: true });
}
