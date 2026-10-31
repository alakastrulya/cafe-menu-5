-- Схема базы для меню кафе.
-- Как применить: Supabase → SQL Editor → New query → вставить весь файл → Run.

-- ===== Таблицы =====

create table if not exists categories (
  id   text primary key,
  name text not null,
  sort int  not null default 0
);

create table if not exists menu_items (
  id          text primary key,
  category_id text not null references categories(id) on delete cascade,
  name        text not null,
  description text not null default '',
  price       int  not null check (price >= 0),   -- в тенге
  weight      text,
  emoji       text not null default '🍽️',
  image_url   text,                                -- позже: фото блюда
  available   boolean not null default true,
  sort        int not null default 0
);

create table if not exists orders (
  id         uuid primary key default gen_random_uuid(),
  number     bigint generated always as identity,
  table_no   text not null,
  phone      text not null,
  name       text not null default '',
  comment    text not null default '',
  lines      jsonb not null,          -- [{id, name, price, qty}]
  total      int  not null,
  status     text not null default 'new'
             check (status in ('new', 'cooking', 'served', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists orders_created_at_idx on orders (created_at desc);

-- Переводы меню: казахский (kk) и английский (en).
-- Если перевод пустой, на сайте покажется русское название.
alter table categories add column if not exists name_kk text;
alter table categories add column if not exists name_en text;
alter table menu_items add column if not exists name_kk text;
alter table menu_items add column if not exists name_en text;
alter table menu_items add column if not exists description_kk text;
alter table menu_items add column if not exists description_en text;

-- ===== Доступ (Row Level Security) =====
-- Меню может читать кто угодно. Заказы создаёт наш сервер секретным ключом,
-- а видеть и менять статус могут только сотрудники (см. раздел «Персонал»).

alter table categories enable row level security;
alter table menu_items enable row level security;
alter table orders     enable row level security;

drop policy if exists "menu is public" on categories;
create policy "menu is public" on categories for select using (true);

drop policy if exists "menu items are public" on menu_items;
create policy "menu items are public" on menu_items for select using (true);

-- Включаем realtime для заказов (пригодится для панели официанта)
do $$ begin
  alter publication supabase_realtime add table orders;
exception when duplicate_object then null;
end $$;

-- Realtime для меню: открытое у гостя меню обновляется само после правок в панели
do $$ begin
  alter publication supabase_realtime add table menu_items;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table categories;
exception when duplicate_object then null;
end $$;

-- ===== Персонал (панель /admin) =====
-- Сотрудник = пользователь Supabase Auth, добавленный в таблицу staff.
-- Обычно сотрудников приглашают прямо в панели (раздел «Сотрудники»), а они сами
-- регистрируются. Вручную через SQL нужно добавить только самого первого владельца:
--   1) Authentication → Users → Add user (почта + пароль, галочка Auto Confirm User);
--   2) insert into staff (user_id, name, role, email, phone)
--      select id, 'Имя', 'owner', email, '77011234567' from auth.users where email = 'ваша@почта';
--   Телефон — только цифры, с 7 в начале. Входить можно по телефону (или по этой почте).

create table if not exists staff (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text not null default '',
  created_at timestamptz not null default now()
);

alter table staff enable row level security;

-- Роли:
--   owner  — владелец: всё, включая назначение администраторов и других владельцев;
--   admin  — администратор: меню, заказы, приглашение официантов;
--   waiter — официант: заказы и отметка «есть / нет в наличии».
alter table staff add column if not exists role text not null default 'admin';
alter table staff alter column role set default 'waiter';
alter table staff add column if not exists email text;
alter table staff add column if not exists phone text;
alter table staff drop constraint if exists staff_role_check;
alter table staff add constraint staff_role_check check (role in ('owner', 'admin', 'waiter'));

-- Переход на роль «владелец»: если владельца ещё нет, им становятся текущие администраторы
update staff set role = 'owner'
where role = 'admin' and not exists (select 1 from staff where role = 'owner');

-- Почта сотрудника — для списка в панели
update staff s set email = u.email
from auth.users u
where u.id = s.user_id and s.email is null;

-- Приглашения: администратор указывает почту, имя и телефон, сотрудник сам
-- регистрируется и подтверждает себя этим телефоном. Доступ — только у сервера.
create table if not exists staff_invites (
  email      text primary key,           -- в нижнем регистре
  name       text not null default '',
  phone      text not null,              -- только цифры, 7XXXXXXXXXX
  role       text not null default 'waiter' check (role in ('owner', 'admin', 'waiter')),
  invited_by uuid references auth.users(id) on delete set null,
  attempts   int not null default 0,     -- неверные попытки ввода телефона
  created_at timestamptz not null default now()
);
alter table staff_invites enable row level security;

-- Telegram-бот для сотрудников
alter table staff add column if not exists telegram_chat_id bigint;
alter table staff add column if not exists tg_lang text;                    -- язык бота: kk / ru / en
alter table staff add column if not exists tg_notify boolean not null default true;
alter table staff add column if not exists tg_state jsonb;                  -- что бот ждёт от сотрудника (цену, фото…)
alter table staff add column if not exists tg_link_token text;              -- одноразовая ссылка из панели
alter table staff add column if not exists tg_link_expires timestamptz;
create unique index if not exists staff_telegram_chat_id_key on staff (telegram_chat_id);
create unique index if not exists staff_tg_link_token_key on staff (tg_link_token);

-- Какие сообщения о заказе отправлены в какие чаты — чтобы обновлять их при смене статуса
create table if not exists telegram_messages (
  order_id   uuid not null references orders(id) on delete cascade,
  chat_id    bigint not null,
  message_id bigint not null,
  primary key (order_id, chat_id)
);
alter table telegram_messages enable row level security;

-- Язык, выбранный в боте до подключения (пока человек ещё не привязан к сотруднику)
create table if not exists telegram_pending (
  chat_id    bigint primary key,
  lang       text not null,
  created_at timestamptz not null default now()
);
alter table telegram_pending enable row level security;

create or replace function public.is_staff()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff where user_id = auth.uid());
$$;

revoke execute on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

drop policy if exists "staff can see themselves" on staff;
create policy "staff can see themselves" on staff
  for select to authenticated using (user_id = (select auth.uid()));

-- Сотрудники видят все заказы и могут менять только их статус
drop policy if exists "staff read orders" on orders;
create policy "staff read orders" on orders
  for select to authenticated using ((select public.is_staff()));

drop policy if exists "staff update orders" on orders;
create policy "staff update orders" on orders
  for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

revoke insert, update, delete on orders from anon, authenticated;
grant update (status) on orders to authenticated;

-- ===== Фото блюд =====
-- Публичная папка в Supabase Storage: фото видны всем гостям,
-- а загружать и удалять их может только сервер сайта (по секретному ключу).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-photos', 'menu-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true;

-- ===== Стартовое меню =====

insert into categories (id, name, sort) values
  ('breakfast', 'Завтраки', 0),
  ('salads', 'Салаты', 1),
  ('hot', 'Горячее', 2),
  ('desserts', 'Десерты', 3),
  ('drinks', 'Напитки', 4)
on conflict (id) do nothing;

insert into menu_items (id, category_id, name, description, price, weight, emoji, available, sort) values
  ('b1', 'breakfast', 'Сырники со сметаной', 'Три сырника, сметана и ягодный соус', 2200, '250 г', '🥞', true, 0),
  ('b2', 'breakfast', 'Омлет с овощами', 'Три яйца, томаты, перец, зелень, тост', 1900, '280 г', '🍳', true, 1),
  ('b3', 'breakfast', 'Овсяная каша', 'На молоке, с бананом и мёдом', 1500, '300 г', '🥣', true, 2),
  ('s1', 'salads', 'Цезарь с курицей', 'Романо, курица гриль, пармезан, гренки', 2900, '260 г', '🥗', true, 3),
  ('s2', 'salads', 'Греческий', 'Свежие овощи, фета, маслины, орегано', 2500, '250 г', '🫒', true, 4),
  ('s3', 'salads', 'Тёплый салат с говядиной', 'Говядина, баклажан, кунжутный соус', 3400, '240 г', '🥩', false, 5),
  ('h1', 'hot', 'Лагман', 'Домашняя лапша, говядина, овощи', 2800, '400 г', '🍜', true, 6),
  ('h2', 'hot', 'Плов', 'Рис, баранина, морковь, нут', 3200, '350 г', '🍛', true, 7),
  ('h3', 'hot', 'Паста карбонара', 'Спагетти, бекон, сливочный соус, пармезан', 3100, '320 г', '🍝', true, 8),
  ('h4', 'hot', 'Манты', '5 штук, с тыквой и мясом', 2600, '5 шт', '🥟', true, 9),
  ('d1', 'desserts', 'Чизкейк', 'Классический нью-йорк', 1900, '150 г', '🍰', true, 10),
  ('d2', 'desserts', 'Медовик', 'Домашний, со сметанным кремом', 1700, '160 г', '🍯', true, 11),
  ('dr1', 'drinks', 'Капучино', '300 мл', 1200, null, '☕', true, 12),
  ('dr2', 'drinks', 'Чай с чабрецом', 'Чайник 600 мл', 1400, null, '🫖', true, 13),
  ('dr3', 'drinks', 'Лимонад облепиховый', '500 мл', 1600, null, '🍹', true, 14),
  ('dr4', 'drinks', 'Свежевыжатый апельсин', '300 мл', 1800, null, '🍊', true, 15)
on conflict (id) do nothing;

-- ===== Переводы стартового меню (казахский и английский) =====
-- Заполняются только пустые поля, поэтому ваши правки не перезапишутся.

update categories c set
  name_kk = coalesce(c.name_kk, v.name_kk),
  name_en = coalesce(c.name_en, v.name_en)
from (values
  ('breakfast', 'Таңғы ас', 'Breakfast'),
  ('salads', 'Салаттар', 'Salads'),
  ('hot', 'Ыстық тағамдар', 'Main courses'),
  ('desserts', 'Десерттер', 'Desserts'),
  ('drinks', 'Сусындар', 'Drinks')
) as v(id, name_kk, name_en)
where c.id = v.id;

update menu_items m set
  name_kk = coalesce(m.name_kk, v.name_kk),
  name_en = coalesce(m.name_en, v.name_en),
  description_kk = coalesce(m.description_kk, v.description_kk),
  description_en = coalesce(m.description_en, v.description_en)
from (values
  ('b1', 'Қаймақпен сырниктер', 'Syrniki with sour cream', 'Үш сырник, қаймақ және жидек соусы', 'Three cottage cheese pancakes, sour cream and berry sauce'),
  ('b2', 'Көкөніс қосылған омлет', 'Vegetable omelette', 'Үш жұмыртқа, қызанақ, бұрыш, көк шөп, тост', 'Three eggs, tomatoes, peppers, herbs, toast'),
  ('b3', 'Сұлы ботқасы', 'Oatmeal', 'Сүтке пісірілген, банан және бал қосылған', 'Cooked with milk, with banana and honey'),
  ('s1', 'Тауық етімен «Цезарь»', 'Chicken Caesar', 'Романо, грильдегі тауық еті, пармезан, гренкалар', 'Romaine, grilled chicken, parmesan, croutons'),
  ('s2', 'Грек салаты', 'Greek salad', 'Балғын көкөністер, фета, зәйтүн, орегано', 'Fresh vegetables, feta, olives, oregano'),
  ('s3', 'Сиыр етімен жылы салат', 'Warm beef salad', 'Сиыр еті, баклажан, күнжіт соусы', 'Beef, eggplant, sesame dressing'),
  ('h1', 'Лағман', 'Lagman', 'Үй кеспесі, сиыр еті, көкөністер', 'Hand-pulled noodles, beef, vegetables'),
  ('h2', 'Палау', 'Plov', 'Күріш, қой еті, сәбіз, ноқат', 'Rice, lamb, carrots, chickpeas'),
  ('h3', 'Карбонара пастасы', 'Pasta carbonara', 'Спагетти, бекон, кілегей соусы, пармезан', 'Spaghetti, bacon, cream sauce, parmesan'),
  ('h4', 'Манты', 'Manti', '5 дана, асқабақ пен ет салынған', '5 dumplings with pumpkin and meat'),
  ('d1', 'Чизкейк', 'Cheesecake', 'Классикалық «Нью-Йорк»', 'Classic New York style'),
  ('d2', 'Балды торт', 'Honey cake', 'Үйде пісірілген, қаймақ кремімен', 'Homemade, with sour cream frosting'),
  ('dr1', 'Капучино', 'Cappuccino', '300 мл', '300 ml'),
  ('dr2', 'Жебіршөп қосылған шай', 'Thyme tea', 'Шәйнек, 600 мл', 'Teapot, 600 ml'),
  ('dr3', 'Шырғанақ лимонады', 'Sea buckthorn lemonade', '500 мл', '500 ml'),
  ('dr4', 'Жаңа сығылған апельсин шырыны', 'Fresh orange juice', '300 мл', '300 ml')
) as v(id, name_kk, name_en, description_kk, description_en)
where m.id = v.id;

-- ===== Профиль, вход по телефону, сброс пароля =====
-- Вход в панель — по телефону и паролю. Почта больше не нужна: новым сотрудникам
-- аккаунт входа создаётся с технической почтой, которую никто не видит.
alter table staff add column if not exists last_name text not null default '';
alter table staff add column if not exists owner_since timestamptz;          -- с какого момента владелец (старший владелец главнее)
alter table staff add column if not exists login_attempts int not null default 0;
alter table staff add column if not exists login_locked_until timestamptz;
alter table staff add column if not exists reset_code_hash text;             -- код сброса пароля из Telegram (хеш)
alter table staff add column if not exists reset_expires timestamptz;
alter table staff add column if not exists reset_attempts int not null default 0;
update staff set owner_since = created_at where role = 'owner' and owner_since is null;

-- Один телефон — один сотрудник
do $$ begin
  create unique index if not exists staff_phone_key on staff (phone);
exception when unique_violation then
  raise notice 'Есть сотрудники с одинаковым телефоном — исправьте номера и запустите файл снова';
end $$;

-- Приглашения теперь по телефону, без почты
alter table staff_invites add column if not exists last_name text not null default '';
alter table staff_invites add column if not exists code text;               -- шестизначный код из приглашения
-- старым приглашениям (по почте) выдаём код, чтобы ими можно было воспользоваться
update staff_invites set code = (100000 + floor(random() * 900000))::int::text where code is null;
do $$
begin
  if exists (
    select 1 from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indrelid = 'public.staff_invites'::regclass and i.indisprimary and a.attname = 'email'
  ) then
    delete from staff_invites a using staff_invites b where a.phone = b.phone and a.created_at < b.created_at;
    alter table staff_invites drop constraint staff_invites_pkey;
    alter table staff_invites alter column email drop not null;
    alter table staff_invites add primary key (phone);
  end if;
end $$;

-- ===== Кто и когда менял заказ =====
alter table orders add column if not exists cooking_by text;
alter table orders add column if not exists cooking_at timestamptz;
alter table orders add column if not exists served_by text;
alter table orders add column if not exists served_at timestamptz;
alter table orders add column if not exists cancelled_by text;
alter table orders add column if not exists cancelled_at timestamptz;
-- Позиция, которой не оказалось в наличии, остаётся в lines с пометкой removed = true

-- Сразу обновить кеш схемы Supabase API, чтобы новые колонки были видны без ожидания
notify pgrst, 'reload schema';
