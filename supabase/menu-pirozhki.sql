-- Пирожки — отдельными позициями (жареные и печёные × картошка / капуста / ливер).
-- Для тех, кто УЖЕ запустил menu-kochevniki.sql. Если ещё не запускали —
-- просто запустите menu-kochevniki.sql (в нём пирожки уже разбиты), этот файл не нужен.
-- Как применить: Supabase → SQL Editor → New query → вставить весь файл → Run.

begin;

-- старые общие позиции «Пирожки жареные» / «Пирожки печёные»
delete from menu_items where id in ('pirozhki_fried', 'pirozhki_baked');

-- вся выпечка и напитки заново (новые пирожки + порядок в списке); цены, которые вы
-- успели поменять в панели у остальной выпечки и напитков, этим файлом НЕ перезаписываются
insert into menu_items (id, category_id, name, name_kk, name_en, description, description_kk, description_en, price, weight, emoji, available, sort) values
  ('pirozhki_fried_potato', 'bakery', 'Пирожок жареный с картошкой', 'Картоп салынған қуырылған бәліш', 'Fried pirozhok with potato', '', null, null, 300, null, '🥟', true, 40),
  ('pirozhki_fried_cabbage', 'bakery', 'Пирожок жареный с капустой', 'Қырыққабат салынған қуырылған бәліш', 'Fried pirozhok with cabbage', '', null, null, 300, null, '🥟', true, 41),
  ('pirozhki_fried_liver', 'bakery', 'Пирожок жареный с ливером', 'Бауыр салынған қуырылған бәліш', 'Fried pirozhok with liver', '', null, null, 300, null, '🥟', true, 42),
  ('pirozhki_baked_potato', 'bakery', 'Пирожок печёный с картошкой', 'Картоп салынған пеште пісірілген бәліш', 'Baked pirozhok with potato', '', null, null, 350, null, '🥐', true, 43),
  ('pirozhki_baked_cabbage', 'bakery', 'Пирожок печёный с капустой', 'Қырыққабат салынған пеште пісірілген бәліш', 'Baked pirozhok with cabbage', '', null, null, 350, null, '🥐', true, 44),
  ('pirozhki_baked_liver', 'bakery', 'Пирожок печёный с ливером', 'Бауыр салынған пеште пісірілген бәліш', 'Baked pirozhok with liver', '', null, null, 350, null, '🥐', true, 45),
  ('belyashi', 'bakery', 'Беляши', 'Беляш', 'Belyashi (fried meat pies)', '', null, null, 350, null, '🥟', true, 46),
  ('buns', 'bakery', 'Булочки', 'Тоқаш', 'Buns', '', null, null, 200, null, '🍞', true, 47),
  ('sausage_roll', 'bakery', 'Сосиска в тесте', 'Қамырдағы сосиска', 'Sausage roll', '', null, null, 300, null, '🌭', true, 48),
  ('samsa', 'bakery', 'Самса', 'Самса', 'Samsa', '', null, null, 400, null, '🥟', true, 49),
  ('honey_cake', 'bakery', 'Медовое пирожное', 'Балды пирожный', 'Honey cake', '', null, null, 400, null, '🍯', true, 50),
  ('lepeshka', 'bakery', 'Лепешка', 'Лепешка', 'Flatbread', '', null, null, 150, null, '🫓', true, 51),
  ('bread', 'bakery', 'Хлеб', 'Нан', 'Bread', '', null, null, 20, null, '🍞', true, 52),
  ('tea_black', 'drinks', 'Чай чёрный', 'Қара шай', 'Black tea', '', null, null, 200, null, '🫖', true, 53),
  ('tea_milk', 'drinks', 'Чай с молоком', 'Сүт қосылған шай', 'Tea with milk', '', null, null, 250, null, '🫖', true, 54),
  ('tea_lemon', 'drinks', 'Чай с лимоном', 'Лимон қосылған шай', 'Tea with lemon', '', null, null, 300, null, '🍋', true, 55),
  ('coffee_black', 'drinks', 'Кофе чёрный', 'Қара кофе', 'Black coffee', '', null, null, 250, null, '☕', true, 56),
  ('coffee_milk', 'drinks', 'Кофе с молоком', 'Сүт қосылған кофе', 'Coffee with milk', '', null, null, 400, null, '☕', true, 57),
  ('coffee_3in1', 'drinks', 'Кофе 3 в 1', 'Кофе 3-і 1-де', 'Coffee 3-in-1', '', null, null, 300, null, '☕', true, 58),
  ('kompot', 'drinks', 'Компот', 'Компот', 'Kompot (fruit drink)', '', null, null, 300, null, '🍹', true, 59)
on conflict (id) do update set sort = excluded.sort;

commit;
