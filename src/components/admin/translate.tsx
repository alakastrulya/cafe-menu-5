"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { staffFetch } from "./api";
import { useAdmin } from "./lang";

// Группа полей «Қазақша / Русский / English» с автопереводом.
// Написали на любом языке и ушли из поля — пустые соседние поля заполняются переводом
// и помечаются «✨ автоперевод». Поправили такое поле — пометка исчезает.
// Кнопка «✨ Перевести с: …» переводит заново и заменяет оба других поля.

export type LangField = { key: string; label: string; lang: Locale };

// Включён ли перевод на сервере (не выключен ли) — спрашиваем один раз
let enabledPromise: Promise<boolean> | null = null;
function useTranslationEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let alive = true;
    enabledPromise ??= staffFetch<{ enabled: boolean }>("/api/admin/translate")
      .then((r) => r.enabled)
      .catch(() => {
        enabledPromise = null;
        return false;
      });
    enabledPromise.then((v) => alive && setEnabled(v));
    return () => {
      alive = false;
    };
  }, []);
  return enabled;
}

const inputCls = "mt-1 w-full rounded-xl border bg-cream px-3 py-2 font-normal outline-none focus:border-accent";

export function LangFields({
  legend,
  fields,
  values,
  onChange,
  required = false,
  multiline = false,
  maxLength,
  placeholders,
  autoFocusKey,
  bold = true,
  showHint = true,
}: {
  legend?: string;
  fields: readonly LangField[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  required?: boolean; // все три языка обязательны
  multiline?: boolean;
  maxLength: number;
  placeholders?: Record<string, string | undefined>;
  autoFocusKey?: string;
  bold?: boolean;
  showHint?: boolean;
}) {
  const { t } = useAdmin();
  const enabled = useTranslationEnabled();
  const [auto, setAuto] = useState<Set<string>>(new Set());
  const [source, setSource] = useState<string | null>(null); // поле, которое человек правил последним
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const dirty = useRef(new Set<string>()); // поля, изменённые после последнего перевода
  const latest = useRef(values);
  useEffect(() => {
    latest.current = values;
  });

  async function translateFrom(key: string, overwrite: boolean) {
    const field = fields.find((f) => f.key === key);
    const text = latest.current[key]?.trim();
    if (!field || !text) return;
    const targets = fields.filter((f) => f.key !== key && (overwrite || !latest.current[f.key]?.trim() || auto.has(f.key)));
    if (!targets.length) return;
    dirty.current.delete(key);
    setWorking(true);
    setFailed(false);
    try {
      const { translations } = await staffFetch<{ translations: Partial<Record<Locale, string>> }>("/api/admin/translate", {
        method: "POST",
        body: JSON.stringify({ text, from: field.lang }),
      });
      const filled: string[] = [];
      for (const f of targets) {
        const value = translations[f.lang];
        // пока ждали перевод, человек мог начать писать в этом поле сам — тогда не трогаем
        if (!value || dirty.current.has(f.key)) continue;
        onChange(f.key, maxLength ? value.slice(0, maxLength) : value);
        filled.push(f.key);
      }
      setAuto((prev) => new Set([...prev, ...filled]));
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  }

  const sourceKey = source && values[source]?.trim() ? source : fields.find((f) => values[f.key]?.trim())?.key;
  const sourceLabel = fields.find((f) => f.key === sourceKey)?.label;

  return (
    <fieldset>
      {legend && <legend className={`mb-1 text-sm ${bold ? "font-semibold" : ""}`}>{legend}</legend>}
      <div className="grid gap-3 sm:grid-cols-3">
        {fields.map(({ key, label }) => {
          const isAuto = auto.has(key);
          const common = {
            value: values[key] ?? "",
            maxLength,
            required,
            autoFocus: key === autoFocusKey,
            placeholder: placeholders?.[key],
            className: `${inputCls} ${isAuto ? "border-amber-300" : "border-line"} ${multiline ? "resize-none" : ""}`,
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
              onChange(key, e.target.value);
              dirty.current.add(key);
              setSource(key);
              if (isAuto) setAuto((prev) => new Set([...prev].filter((k) => k !== key)));
            },
            onBlur: () => {
              if (enabled && dirty.current.has(key) && !isAuto) void translateFrom(key, false);
            },
          };
          return (
            <label key={key} className="block text-sm">
              <span className="flex items-center gap-1.5">
                {label} {required && <span className="text-red-700">*</span>}
                {isAuto && <span className="text-xs text-amber-700">{t.translate.auto}</span>}
              </span>
              {multiline ? <textarea rows={2} {...common} /> : <input {...common} />}
            </label>
          );
        })}
      </div>
      {enabled && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {sourceKey && sourceLabel && (
            <button
              type="button"
              disabled={working}
              onClick={() => translateFrom(sourceKey, true)}
              className="rounded-lg bg-paper px-2.5 py-1.5 text-sm font-medium text-ink hover:bg-line disabled:opacity-50"
            >
              {working ? t.translate.working : t.translate.button(sourceLabel)}
            </button>
          )}
          {failed ? <span className="text-red-700">{t.translate.failed}</span> : showHint && <span>{t.translate.hint}</span>}
        </div>
      )}
    </fieldset>
  );
}
