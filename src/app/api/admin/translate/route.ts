import { isLocale } from "@/i18n/config";
import { canEditMenu } from "@/lib/roles";
import { requireStaff } from "@/lib/staff-auth";
import { isTranslationEnabled, translateText } from "@/lib/translate";

// Автоперевод для редактора меню.
// GET  — { enabled } — включён ли автоперевод
// POST — { text, from: "kk" | "ru" | "en" } → { translations: { kk?, ru?, en? } }

export async function GET(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  return Response.json({ enabled: isTranslationEnabled });
}

export async function POST(request: Request) {
  const staff = await requireStaff(request);
  if (staff instanceof Response) return staff;
  const { t } = staff;
  if (!canEditMenu(staff.role)) return Response.json({ error: t.errors.adminOnly }, { status: 403 });
  if (!isTranslationEnabled) return Response.json({ error: t.translate.notConfigured }, { status: 503 });

  const body = (await request.json().catch(() => ({}))) as { text?: unknown; from?: unknown };
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 300 || !(typeof body.from === "string" && isLocale(body.from))) return Response.json({ error: t.errors.badRequest }, { status: 400 });

  const result = await translateText(text, body.from);
  if (!result) return Response.json({ error: t.translate.failed }, { status: 502 });
  return Response.json({ translations: result.translations });
}
