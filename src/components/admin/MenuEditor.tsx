"use client";

import { useEffect, useRef, useState } from "react";
import { formatPrice } from "@/data/menu";
import type { AdminDictionary } from "@/i18n/admin";
import { PhotoError, shrinkPhoto, staffFetch } from "./api";
import { localName, useAdmin } from "./lang";
import { LangFields, type LangField } from "./translate";

// Редактор меню. Раскладка «сначала категории, потом блюда»:
//  ноутбук — слева список категорий, справа блюда выбранной категории;
//  телефон — первый экран: категории, нажали — открылись её блюда (кнопка «назад»).
// Порядок категорий меняется в левом списке (перетаскиванием или ▲▼),
// переименовать и удалить категорию — в её шапке, рядом с блюдами.

type Row = {
  id: string;
  category_id: string;
  name: string;
  name_kk: string | null;
  name_en: string | null;
  description: string;
  description_kk: string | null;
  description_en: string | null;
  price: number;
  weight: string | null;
  emoji: string;
  image_url: string | null;
  available: boolean;
};
type Category = { id: string; name: string; name_kk: string | null; name_en: string | null; sort: number };
type Names = { name_kk: string; name: string; name_en: string };

// Порядок языков в формах: қазақша → русский → english
const NAME_FIELDS = [
  { key: "name_kk", label: "Қазақша", lang: "kk" },
  { key: "name", label: "Русский", lang: "ru" },
  { key: "name_en", label: "English", lang: "en" },
] as const satisfies readonly LangField[];
const DESC_FIELDS = [
  { key: "description_kk", label: "Қазақша", lang: "kk" },
  { key: "description", label: "Русский", lang: "ru" },
  { key: "description_en", label: "English", lang: "en" },
] as const satisfies readonly LangField[];

const DRAFT_KEYS = ["category_id", "emoji", "name_kk", "name", "name_en", "description_kk", "description", "description_en", "price", "weight"] as const;
type Draft = Record<(typeof DRAFT_KEYS)[number], string>;

type PhotoAction = { kind: "upload"; blob: Blob; preview: string } | { kind: "remove" } | null;
type Editing =
  | { mode: "dish"; id: string }
  | { mode: "newDish"; categoryId: string }
  | { mode: "category"; id: string }
  | { mode: "newCategory" }
  | null;

const input = "mt-1 w-full rounded-xl border border-line bg-cream px-3 py-2 font-normal outline-none focus:border-accent";

export default function MenuEditor() {
  const { lang, t } = useAdmin();
  const [items, setItems] = useState<Row[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [role, setRole] = useState<string>("waiter");
  const [query, setQuery] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"categories" | "dishes">("categories");
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null); // перетаскиваемая категория
  const [dropAt, setDropAt] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    staffFetch<{ role: string; categories: Category[]; items: Row[] }>("/api/admin/menu")
      .then((data) => {
        if (cancelled) return;
        setItems(data.items);
        setCategories(data.categories);
        setRole(data.role);
      })
      .catch((e: Error) => !cancelled && setError(t.menu.loadError(e.message)));
    return () => {
      cancelled = true;
    };
    // язык панели при первой загрузке; дальше ошибки приходят уже на текущем
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function flash(text: string) {
    setSaved(text);
    setTimeout(() => setSaved((s) => (s === text ? null : s)), 2500);
  }
  const replaceItem = (row: Row) => setItems((prev) => prev?.map((i) => (i.id === row.id ? row : i)) ?? prev);

  // Обёртка для действий: блокирует кнопки и показывает ошибку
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

  // ---------- блюда ----------

  async function toggle(item: Row) {
    setError(null);
    replaceItem({ ...item, available: !item.available });
    try {
      const { item: updated } = await staffFetch<{ item: Row }>("/api/admin/menu", {
        method: "PATCH",
        body: JSON.stringify({ id: item.id, changes: { available: !item.available } }),
      });
      replaceItem(updated);
      const name = localName(updated, lang);
      flash(updated.available ? t.menu.nowAvailable(name) : t.menu.nowUnavailable(name));
    } catch (e) {
      replaceItem(item);
      setError((e as Error).message);
    }
  }

  async function applyPhoto(id: string, photo: PhotoAction): Promise<Row | null> {
    if (!photo) return null;
    if (photo.kind === "remove") {
      return (await staffFetch<{ item: Row }>(`/api/admin/menu/photo?id=${encodeURIComponent(id)}`, { method: "DELETE" })).item;
    }
    const form = new FormData();
    form.set("id", id);
    form.set("file", photo.blob, "photo.jpg");
    return (await staffFetch<{ item: Row }>("/api/admin/menu/photo", { method: "POST", body: form })).item;
  }

  async function saveDish(target: { mode: "dish"; id: string } | { mode: "newDish" }, changes: Record<string, unknown>, photo: PhotoAction) {
    setError(null);
    try {
      if (target.mode === "newDish") {
        const { item } = await staffFetch<{ item: Row }>("/api/admin/menu", { method: "POST", body: JSON.stringify({ item: changes }) });
        setItems((prev) => [...(prev ?? []), item]);
        setSelected(item.category_id);
        try {
          const withPhoto = await applyPhoto(item.id, photo);
          if (withPhoto) replaceItem(withPhoto);
        } catch (e) {
          setEditing({ mode: "dish", id: item.id }); // блюдо уже есть — можно повторить загрузку фото
          setError(t.menu.form.photoFailed((e as Error).message));
          return false;
        }
        flash(t.menu.form.added(localName(item, lang)));
        return true;
      }

      let row = items?.find((i) => i.id === target.id) ?? null;
      if (Object.keys(changes).length > 0) {
        row = (await staffFetch<{ item: Row }>("/api/admin/menu", { method: "PATCH", body: JSON.stringify({ id: target.id, changes }) })).item;
        replaceItem(row);
      }
      const withPhoto = await applyPhoto(target.id, photo);
      if (withPhoto) replaceItem((row = withPhoto));
      if (row) flash(t.common.saved(localName(row, lang)));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }

  async function deleteDish(item: Row) {
    if (!confirm(t.menu.form.confirmDelete(localName(item, lang)))) return false;
    return act(async () => {
      await staffFetch(`/api/admin/menu?id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
      setItems((prev) => prev?.filter((i) => i.id !== item.id) ?? prev);
      flash(t.menu.form.deleted(localName(item, lang)));
    });
  }

  // ---------- категории ----------

  // Новый порядок категорий: сразу показываем, потом сохраняем (при ошибке — откатываем)
  const reorder = (next: Category[]) => {
    const before = categories;
    setCategories(next);
    void act(async () => {
      try {
        const { categories: saved } = await staffFetch<{ categories: Category[] }>("/api/admin/categories", {
          method: "PATCH",
          body: JSON.stringify({ order: next.map((c) => c.id) }),
        });
        setCategories(saved);
      } catch (e) {
        setCategories(before);
        throw e;
      }
    });
  };
  const moveCategory = (index: number, to: number) => {
    if (to < 0 || to >= categories.length || to === index) return;
    const next = [...categories];
    const [c] = next.splice(index, 1);
    next.splice(to, 0, c);
    reorder(next);
  };

  const saveCategory = (c: Category | null, names: Names) =>
    act(async () => {
      if (!c) {
        const { category } = await staffFetch<{ category: Category }>("/api/admin/categories", { method: "POST", body: JSON.stringify(names) });
        setCategories((prev) => [...prev, category]);
        setSelected(category.id);
        setMobileView("dishes");
        flash(t.menu.categoryAdded(localName(category, lang)));
      } else {
        const { category } = await staffFetch<{ category: Category }>("/api/admin/categories", {
          method: "PATCH",
          body: JSON.stringify({ id: c.id, changes: names }),
        });
        setCategories((prev) => prev.map((x) => (x.id === c.id ? category : x)));
        flash(t.menu.categorySaved(localName(category, lang)));
      }
      setEditing(null);
    });

  const deleteCategory = (c: Category) => {
    if (!confirm(t.menu.confirmDeleteCategory(localName(c, lang)))) return;
    void act(async () => {
      await staffFetch(`/api/admin/categories?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
      setCategories((prev) => prev.filter((x) => x.id !== c.id));
      setSelected(null);
      setMobileView("categories");
      flash(t.menu.categoryDeleted(localName(c, lang)));
    });
  };

  // ---------- отрисовка ----------

  if (!items) {
    return error ? (
      <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>
    ) : (
      <p className="py-10 text-center text-muted">{t.common.loading}</p>
    );
  }

  const isAdmin = role === "owner" || role === "admin";
  const current = categories.find((c) => c.id === selected) ?? categories[0] ?? null;
  const count = (id: string) => items.filter((i) => i.category_id === id).length;
  const outOfStock = items.filter((i) => !i.available).length;
  const missing = items.filter((i) => !i.name_kk || !i.name_en).length;

  const q = query.trim().toLowerCase();
  const searching = q.length > 0 || onlyMissing;
  const matches = items.filter(
    (i) =>
      (!q || [i.name, i.name_kk, i.name_en].some((n) => n?.toLowerCase().includes(q))) &&
      (!onlyMissing || !i.name_kk || !i.name_en),
  );
  const showDishes = searching || mobileView === "dishes";

  const openCategory = (id: string) => {
    setSelected(id);
    setMobileView("dishes");
    setEditing(null);
    setQuery("");
    setOnlyMissing(false);
  };

  const dishList = (list: Row[]) => (
    <ul className="divide-y divide-line rounded-2xl bg-paper">
      {list.map((item) => (
        <ItemRow
          key={item.id}
          item={item}
          canEdit={isAdmin}
          onEdit={() => {
            setError(null);
            setEditing({ mode: "dish", id: item.id });
          }}
          onToggle={() => toggle(item)}
        />
      ))}
    </ul>
  );

  return (
    <div className="mx-auto max-w-6xl">
      {/* Поиск по всем блюдам */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.menu.search}
          className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2.5 outline-none focus:border-accent sm:max-w-sm"
        />
        {missing > 0 && isAdmin && (
          <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-paper px-3 py-2.5 text-sm">
            <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
            {t.menu.onlyMissing(missing)}
          </label>
        )}
        <p className="w-full text-sm text-muted lg:w-auto">
          {t.menu.dishes(items.length)}
          {outOfStock > 0 && ` · ${t.menu.outOfStock(outOfStock)}`}
        </p>
      </div>

      {error && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="lg:grid lg:grid-cols-[280px_1fr] lg:items-start lg:gap-6">
        {/* ---- Категории ---- */}
        <aside className={`${showDishes ? "hidden lg:block" : "block"} lg:sticky lg:top-4`}>
          <h2 className="mb-1 text-lg font-bold">{t.menu.categories}</h2>
          {isAdmin && <p className="mb-3 text-xs text-muted">{t.menu.orderHint}</p>}
          {categories.length === 0 && <p className="mb-3 text-sm text-muted">{t.menu.noCategories}</p>}
          <ul className="space-y-1">
            {categories.map((c, index) => {
              const active = !searching && current?.id === c.id;
              const n = count(c.id);
              const off = items.filter((i) => i.category_id === c.id && !i.available).length;
              return (
                <li
                  key={c.id}
                  draggable={isAdmin && !busy}
                  onDragStart={(e) => {
                    setDragging(c.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (!dragging) return;
                    e.preventDefault();
                    setDropAt(index);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const from = categories.findIndex((x) => x.id === dragging);
                    if (from !== -1) moveCategory(from, index);
                    setDragging(null);
                    setDropAt(null);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setDropAt(null);
                  }}
                  className={`group flex items-center gap-1 rounded-xl transition-opacity ${dragging === c.id ? "opacity-40" : ""} ${
                    dropAt === index && dragging && dragging !== c.id ? "ring-2 ring-accent" : ""
                  }`}
                >
                  {isAdmin && (
                    <span className="hidden cursor-grab select-none px-1 text-muted active:cursor-grabbing lg:block" title={t.menu.orderHint} aria-hidden>
                      ⠿
                    </span>
                  )}
                  <button
                    onClick={() => openCategory(c.id)}
                    aria-current={active ? "true" : undefined}
                    className={`flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-3 text-left transition-colors ${
                      active ? "lg:bg-ink lg:text-cream bg-paper" : "bg-paper hover:bg-line lg:bg-transparent"
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">{localName(c, lang)}</span>
                    {off > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" title={t.menu.outOfStock(off)} />}
                    <span className={`text-sm tabular-nums ${active ? "lg:text-cream/70 text-muted" : "text-muted"}`}>{n}</span>
                    <span className="text-muted lg:hidden">›</span>
                  </button>
                  {isAdmin && (
                    <span className="flex flex-col opacity-60 transition-opacity group-hover:opacity-100">
                      <button
                        disabled={busy || index === 0}
                        onClick={() => moveCategory(index, index - 1)}
                        aria-label={`${t.menu.moveUp}: ${localName(c, lang)}`}
                        title={t.menu.moveUp}
                        className="rounded px-1.5 text-xs leading-5 hover:bg-line disabled:opacity-25"
                      >
                        ▲
                      </button>
                      <button
                        disabled={busy || index === categories.length - 1}
                        onClick={() => moveCategory(index, index + 1)}
                        aria-label={`${t.menu.moveDown}: ${localName(c, lang)}`}
                        title={t.menu.moveDown}
                        className="rounded px-1.5 text-xs leading-5 hover:bg-line disabled:opacity-25"
                      >
                        ▼
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {isAdmin &&
            (editing?.mode === "newCategory" ? (
              <div className="mt-3 rounded-2xl bg-paper">
                <NamesForm
                  title={t.menu.newCategoryTitle}
                  submitLabel={t.common.save}
                  busy={busy}
                  t={t}
                  onCancel={() => setEditing(null)}
                  onSave={(names) => saveCategory(null, names)}
                />
              </div>
            ) : (
              <button
                onClick={() => {
                  setError(null);
                  setEditing({ mode: "newCategory" });
                }}
                className="mt-3 w-full rounded-xl border border-dashed border-line px-3 py-3 text-left font-medium text-accent hover:bg-paper"
              >
                {t.menu.newCategory}
              </button>
            ))}
          {!isAdmin && <p className="mt-4 text-sm text-muted">{t.menu.waiterHint}</p>}
        </aside>

        {/* ---- Блюда ---- */}
        <main className={showDishes ? "block" : "hidden lg:block"}>
          {!searching && (
            <button
              onClick={() => {
                setMobileView("categories");
                setEditing(null);
              }}
              className="mb-3 rounded-lg py-1 pr-2 text-sm font-medium text-accent lg:hidden"
            >
              ‹ {t.menu.allCategories}
            </button>
          )}

          {searching ? (
            <>
              <h2 className="mb-3 text-lg font-bold">{t.menu.searchResults}</h2>
              {matches.length === 0 ? (
                <p className="py-10 text-center text-muted">{t.menu.nothingFound}</p>
              ) : (
                categories.map((c) => {
                  const list = matches.filter((i) => i.category_id === c.id);
                  if (!list.length) return null;
                  return (
                    <section key={c.id} className="mb-5">
                      <h3 className="mb-2 text-sm font-semibold text-muted">{localName(c, lang)}</h3>
                      {dishList(list)}
                    </section>
                  );
                })
              )}
            </>
          ) : current ? (
            <>
              {/* Шапка категории: всё, что касается самой категории */}
              <div className="mb-4 rounded-2xl bg-paper">
                {editing?.mode === "category" && editing.id === current.id ? (
                  <NamesForm
                    title={t.menu.rename}
                    initial={current}
                    submitLabel={t.common.save}
                    busy={busy}
                    t={t}
                    onCancel={() => setEditing(null)}
                    onSave={(names) => saveCategory(current, names)}
                  />
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <h2 className="text-2xl font-bold leading-tight">{localName(current, lang)}</h2>
                      <p className="mt-1 text-sm text-muted">
                        {[current.name_kk, current.name, current.name_en].filter(Boolean).join(" · ")} · {t.menu.dishes(count(current.id))}
                      </p>
                    </div>
                    {isAdmin && (
                      <CategoryActions
                        t={t}
                        busy={busy}
                        empty={count(current.id) === 0}
                        onRename={() => {
                          setError(null);
                          setEditing({ mode: "category", id: current.id });
                        }}
                        onDelete={() => deleteCategory(current)}
                      />
                    )}
                  </div>
                )}
              </div>

              {isAdmin && editing?.mode !== "newDish" && count(current.id) > 0 && (
                <button
                  onClick={() => {
                    setError(null);
                    setEditing({ mode: "newDish", categoryId: current.id });
                  }}
                  className="mb-3 rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent-dark"
                >
                  {t.menu.addDish}
                </button>
              )}

              {editing?.mode === "newDish" && (
                <ItemForm
                  categories={categories}
                  initialCategory={editing.categoryId}
                  error={error}
                  onCancel={() => {
                    setError(null);
                    setEditing(null);
                  }}
                  onSubmit={async (changes, photo) => {
                    if (await saveDish({ mode: "newDish" }, changes, photo)) setEditing(null);
                  }}
                />
              )}

              {count(current.id) === 0 ? (
                editing?.mode !== "newDish" && (
                  <div className="rounded-2xl border border-dashed border-line p-8 text-center">
                    <p className="text-muted">{t.menu.emptyCategory}</p>
                    {isAdmin && (
                      <button
                        onClick={() => setEditing({ mode: "newDish", categoryId: current.id })}
                        className="mt-3 rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent-dark"
                      >
                        {t.menu.addFirstDish}
                      </button>
                    )}
                  </div>
                )
              ) : (
                dishList(items.filter((i) => i.category_id === current.id))
              )}
              {isAdmin && <p className="mt-3 text-xs text-muted">{t.menu.adminHint}</p>}
            </>
          ) : null}
        </main>
      </div>

      {editing?.mode === "dish" &&
        (() => {
          const item = items.find((i) => i.id === editing.id);
          if (!item) return null;
          return (
            <ItemForm
              key={item.id}
              item={item}
              categories={categories}
              error={error}
              onCancel={() => {
                setError(null);
                setEditing(null);
              }}
              onDelete={async () => {
                if (await deleteDish(item)) setEditing(null);
              }}
              onSubmit={async (changes, photo) => {
                if (await saveDish({ mode: "dish", id: item.id }, changes, photo)) setEditing(null);
              }}
            />
          );
        })()}

      {saved && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 flex justify-center px-4">
          <p className="mb-2 rounded-xl bg-ink px-4 py-3 text-sm text-cream shadow-lg">✓ {saved}</p>
        </div>
      )}
    </div>
  );
}

function CategoryActions({
  t,
  busy,
  empty,
  onRename,
  onDelete,
}: {
  t: AdminDictionary;
  busy: boolean;
  empty: boolean;
  onRename: () => void;
  onDelete: () => void;
}) {
  const btn = "rounded-xl bg-cream px-3 py-2 text-sm font-medium hover:bg-line disabled:opacity-40 disabled:hover:bg-cream";
  return (
    <div className="flex flex-wrap gap-2">
      <button disabled={busy} onClick={onRename} className={btn}>
        ✎ {t.menu.rename}
      </button>
      <button
        disabled={busy || !empty}
        onClick={onDelete}
        title={empty ? t.menu.deleteCategory : t.menu.deleteCategoryDisabled}
        className="rounded-xl px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:text-muted disabled:opacity-50 disabled:hover:bg-transparent"
      >
        {t.menu.deleteCategory}
      </button>
    </div>
  );
}

function NamesForm({
  title,
  initial,
  submitLabel,
  busy,
  t,
  onCancel,
  onSave,
}: {
  title: string;
  initial?: Category;
  submitLabel: string;
  busy: boolean;
  t: AdminDictionary;
  onCancel: () => void;
  onSave: (names: Names) => void;
}) {
  const [names, setNames] = useState<Names>({
    name_kk: initial?.name_kk ?? "",
    name: initial?.name ?? "",
    name_en: initial?.name_en ?? "",
  });
  const ph = t.menu.categoryPlaceholders;
  const placeholders: Record<keyof Names, string> = { name_kk: ph.kk, name: ph.ru, name_en: ph.en };
  const namesOk = !!(names.name.trim() && names.name_kk.trim() && names.name_en.trim());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (namesOk) onSave(names);
      }}
      className="space-y-3 p-4"
    >
      <p className="font-semibold">{title}</p>
      <LangFields
        fields={NAME_FIELDS}
        values={names}
        onChange={(key, value) => setNames((n) => ({ ...n, [key]: value }))}
        required
        maxLength={40}
        placeholders={placeholders}
        autoFocusKey="name_kk"
      />
      <div className="flex gap-2">
        <button disabled={busy || !namesOk} className="rounded-xl bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-dark disabled:opacity-50">
          {busy ? t.common.saving : submitLabel}
        </button>
        <button type="button" onClick={onCancel} className="rounded-xl bg-cream px-4 py-2 font-medium hover:bg-line">
          {t.common.cancel}
        </button>
      </div>
    </form>
  );
}

function Thumb({ src, emoji, dim = false }: { src: string | null; emoji: string; dim?: boolean }) {
  const cls = `h-12 w-12 shrink-0 rounded-xl ${dim ? "opacity-40 grayscale" : ""}`;
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- фото уже сжато при загрузке
    <img src={src} alt="" className={`${cls} object-cover`} />
  ) : (
    <span className={`${cls} flex items-center justify-center bg-cream text-2xl`}>{emoji}</span>
  );
}

function ItemRow({ item, canEdit, onEdit, onToggle }: { item: Row; canEdit: boolean; onEdit: () => void; onToggle: () => void }) {
  const { lang, t } = useAdmin();
  const name = localName(item, lang);
  const noTranslation = [!item.name_kk && "KZ", !item.name_en && "EN"].filter(Boolean).join(", ");
  return (
    <li className="flex items-center gap-3 p-3 sm:px-4">
      <Thumb src={item.image_url} emoji={item.emoji} dim={!item.available} />
      <div className="min-w-0 flex-1">
        <p className={`font-medium leading-tight ${item.available ? "" : "text-muted line-through"}`}>{name}</p>
        <p className="text-sm text-muted">
          <span className="font-semibold text-ink">{formatPrice(item.price)}</span>
          {item.weight && ` · ${item.weight}`}
          {canEdit && noTranslation && <span className="ml-1 text-amber-700"> · {t.menu.noTranslation(noTranslation)}</span>}
        </p>
      </div>
      <button
        role="switch"
        aria-checked={item.available}
        aria-label={`${name}: ${t.menu.available}`}
        onClick={onToggle}
        title={item.available ? t.menu.toggleOff : t.menu.toggleOn}
        className="flex shrink-0 items-center gap-2 text-sm"
      >
        <span className="hidden text-muted sm:inline">{item.available ? t.menu.available : t.menu.unavailable}</span>
        <span className={`relative h-7 w-12 rounded-full transition-colors ${item.available ? "bg-green-600" : "bg-line"}`}>
          <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${item.available ? "left-[1.375rem]" : "left-0.5"}`} />
        </span>
      </button>
      {canEdit && (
        <button onClick={onEdit} className="shrink-0 rounded-xl bg-cream px-3 py-2 text-sm font-medium hover:bg-line">
          {t.common.edit}
        </button>
      )}
    </li>
  );
}

function ItemForm({
  item,
  categories,
  initialCategory,
  onCancel,
  onSubmit,
  onDelete,
  error,
}: {
  item?: Row;
  categories: Category[];
  initialCategory?: string;
  error?: string | null;
  onCancel: () => void;
  onSubmit: (changes: Record<string, unknown>, photo: PhotoAction) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const { lang, t } = useAdmin();
  const f = t.menu.form;
  const isNew = !item;
  const initial: Draft = {
    category_id: item?.category_id ?? initialCategory ?? categories[0]?.id ?? "",
    emoji: item?.emoji ?? "🍽️",
    name_kk: item?.name_kk ?? "",
    name: item?.name ?? "",
    name_en: item?.name_en ?? "",
    description_kk: item?.description_kk ?? "",
    description: item?.description ?? "",
    description_en: item?.description_en ?? "",
    price: item ? String(item.price) : "",
    weight: item?.weight ?? "",
  };
  const [draft, setDraft] = useState<Draft>(initial);
  const [photo, setPhoto] = useState<PhotoAction>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Закрыть окно: если что-то уже поменяли — переспросим, чтобы правки не пропали случайно
  const dirty = !!photo || DRAFT_KEYS.some((key) => draft[key].trim() !== initial[key].trim());
  const requestClose = () => {
    if (busy) return;
    if (dirty && !confirm(f.discardChanges)) return;
    onCancel();
  };
  useEffect(() => () => {
    if (photo?.kind === "upload") URL.revokeObjectURL(photo.preview);
  }, [photo]);

  const set = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));
  const setField = (key: string, value: string) => setDraft((d) => ({ ...d, [key]: value }));

  const priceValid = /^\d{1,8}$/.test(draft.price);
  const valid = !!(draft.name.trim() && draft.name_kk.trim() && draft.name_en.trim()) && priceValid && !!draft.category_id;
  const shownPhoto = photo?.kind === "upload" ? photo.preview : photo?.kind === "remove" ? null : (item?.image_url ?? null);

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoError(null);
    setPhotoBusy(true);
    try {
      const blob = await shrinkPhoto(file);
      setPhoto({ kind: "upload", blob, preview: URL.createObjectURL(blob) });
    } catch (err) {
      setPhotoError(err instanceof PhotoError && err.code === "open" ? f.cantOpenPhoto : f.cantProcessPhoto);
    } finally {
      setPhotoBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    const changes: Record<string, unknown> = {};
    for (const key of DRAFT_KEYS) {
      if (!isNew && draft[key].trim() === initial[key].trim()) continue;
      changes[key] = key === "price" ? Number(draft.price) : draft[key];
    }
    if (!isNew && Object.keys(changes).length === 0 && !photo) return onCancel();
    setBusy(true);
    await onSubmit(changes, photo);
    setBusy(false);
  }

  return (
    <Modal onClose={requestClose} closeLabel={t.telegram.close}>
      <form onSubmit={submit} className="space-y-4">
        <p className="pr-10 text-lg font-bold">{item ? f.editing(localName(item, lang)) : f.newDish}</p>

        <div className="flex items-center gap-3">
          {shownPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shownPhoto} alt="" className="h-24 w-24 shrink-0 rounded-xl object-cover" />
          ) : (
            <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-paper text-4xl">{draft.emoji || "🍽️"}</span>
          )}
          <div className="flex flex-col items-start gap-2">
            <input ref={fileInput} type="file" accept="image/*" onChange={pickPhoto} className="hidden" />
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => fileInput.current?.click()}
              className="rounded-xl bg-paper px-3 py-2 text-sm font-medium hover:bg-line disabled:opacity-50"
            >
              {photoBusy ? f.processing : shownPhoto ? f.replacePhoto : f.addPhoto}
            </button>
            {shownPhoto && (
              <button type="button" onClick={() => setPhoto(item?.image_url ? { kind: "remove" } : null)} className="px-1 text-sm text-muted underline-offset-2 hover:underline">
                {f.removePhoto}
              </button>
            )}
            {photoError && <p className="text-sm text-red-700">{photoError}</p>}
            {!shownPhoto && <p className="text-xs text-muted">{f.noPhotoHint}</p>}
          </div>
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-3 sm:max-w-md">
          <label className="block text-sm font-semibold">
            {f.category}
            <select value={draft.category_id} onChange={set("category_id")} className={input}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {localName(c, lang)}
                </option>
              ))}
            </select>
          </label>
          <label className="block w-20 text-sm font-semibold">
            {f.emoji}
            <input value={draft.emoji} onChange={set("emoji")} maxLength={8} className={`${input} text-center`} />
          </label>
        </div>

        <LangFields
          legend={f.name}
          fields={NAME_FIELDS}
          values={draft}
          onChange={setField}
          required
          maxLength={80}
        />

        <LangFields legend={f.description} fields={DESC_FIELDS} values={draft} onChange={setField} multiline maxLength={300} showHint={false} />

        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <label className="block text-sm font-semibold">
            {f.price} <span className="text-red-700">*</span>
            <input
              inputMode="numeric"
              value={draft.price}
              onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value.replace(/[^\d]/g, "") }))}
              placeholder="2500"
              className={`${input} tabular-nums ${draft.price && !priceValid ? "border-red-400" : ""}`}
            />
          </label>
          <label className="block text-sm font-semibold">
            {f.weight}
            <input value={draft.weight} onChange={set("weight")} maxLength={20} placeholder={f.weightPlaceholder} className={input} />
          </label>
        </div>

        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <button disabled={!valid || busy || photoBusy} className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-dark disabled:opacity-50">
            {busy ? t.common.saving : isNew ? f.addToMenu : t.common.save}
          </button>
          <button type="button" onClick={requestClose} className="rounded-xl bg-cream px-4 py-2.5 font-medium hover:bg-line">
            {t.common.cancel}
          </button>
          {onDelete && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onDelete();
                setBusy(false);
              }}
              className="ml-auto rounded-xl px-3 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              {f.deleteDish}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

// Окно поверх страницы: фон затемнён и размыт, на телефоне — почти во весь экран.
// Закрывается крестиком, клавишей Esc или нажатием на фон.
function Modal({ onClose, closeLabel, children }: { onClose: () => void; closeLabel: string; children: React.ReactNode }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    // страница под окном не прокручивается
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-paper p-4 shadow-2xl sm:rounded-3xl sm:p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-lg text-muted hover:bg-cream sm:right-4 sm:top-4"
        >
          ✕
        </button>
        {children}
      </div>
    </div>
  );
}

