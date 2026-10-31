-- Автообновление меню у гостей (один раз).
-- Как применить: Supabase → SQL Editor → New query → вставить → Run.
-- После этого фото, цены, «нет в наличии» и названия, изменённые в панели или в боте,
-- появляются у гостей на открытой странице меню сами, без перезагрузки.

do $$ begin
  alter publication supabase_realtime add table menu_items;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter publication supabase_realtime add table categories;
exception when duplicate_object then null;
end $$;
