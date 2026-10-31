-- Оригинальное меню кемпинга «Кочевники» (по фото бумажного меню).
-- Как применить: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- ВНИМАНИЕ: удаляет текущие блюда и категории (тестовое меню) и ставит оригинальное.
-- Старые заказы не пострадают — названия блюд в них сохранены.
-- Цены, наличие, фото и описания потом удобно менять в панели (/admin → Меню).

begin;

delete from menu_items;
delete from categories;

insert into categories (id, name, name_kk, name_en, sort) values
  ('soups', 'Первые блюда', 'Бірінші тағамдар', 'Soups', 0),
  ('mains', 'Вторые блюда', 'Екінші тағамдар', 'Main courses', 1),
  ('sides', 'Гарниры', 'Гарнирлер', 'Side dishes', 2),
  ('shashlik', 'Шашлыки', 'Шашлықтар', 'Shashlik', 3),
  ('salads', 'Салаты', 'Салаттар', 'Salads', 4),
  ('bakery', 'Выпечка', 'Тоқаштар мен нан', 'Pastries & bread', 5),
  ('drinks', 'Напитки', 'Сусындар', 'Drinks', 6);

insert into menu_items (id, category_id, name, name_kk, name_en, description, description_kk, description_en, price, weight, emoji, available, sort) values
  ('borsch', 'soups', 'Борщ', 'Борщ', 'Borscht', '', null, null, 1200, null, '🍲', true, 0),
  ('rassolnik', 'soups', 'Рассольник', 'Рассольник', 'Rassolnik (pickle soup)', '', null, null, 1200, null, '🍲', true, 1),
  ('solyanka', 'soups', 'Солянка', 'Солянка', 'Solyanka', '', null, null, 1200, null, '🍲', true, 2),
  ('pelmeni', 'soups', 'Пельмени', 'Пельмен', 'Pelmeni (dumplings)', '', null, null, 2200, null, '🥟', true, 3),
  ('lapsha', 'soups', 'Лапша по-домашнему', 'Үй кеспесі', 'Homemade noodle soup', '', null, null, 1200, null, '🍜', true, 4),
  ('okroshka', 'soups', 'Окрошка', 'Окрошка', 'Okroshka (cold soup)', '', null, null, 1200, null, '🥣', true, 5),
  ('myaso_kaz', 'soups', 'Мясо по-казахски', 'Қазақша ет', 'Kazakh-style meat', '', null, null, 2400, null, '🍖', true, 6),
  ('kuyrdak1', 'mains', 'Куырдак №1', 'Қуырдақ №1', 'Kuyrdak No. 1', '', null, null, 2400, null, '🍖', true, 7),
  ('kuyrdak2', 'mains', 'Куырдак №2', 'Қуырдақ №2', 'Kuyrdak No. 2', '', null, null, 2400, null, '🍖', true, 8),
  ('syrne', 'mains', 'Сырне', 'Сырне', 'Syrne (braised lamb)', '', null, null, 2700, null, '🍖', true, 9),
  ('kazan_kebab', 'mains', 'Казан кебаб', 'Қазан кебаб', 'Kazan kebab', '', null, null, 2700, null, '🍖', true, 10),
  ('beef_veg', 'mains', 'Говядина с овощами', 'Көкөніс қосылған сиыр еті', 'Beef with vegetables', '', null, null, 2400, null, '🥩', true, 11),
  ('lamb_veg', 'mains', 'Баранина с овощами', 'Көкөніс қосылған қой еті', 'Lamb with vegetables', '', null, null, 2400, null, '🍖', true, 12),
  ('thai_meat', 'mains', 'Мясо по-тайски', 'Тайша ет', 'Thai-style meat', '', null, null, 2400, null, '🥘', true, 13),
  ('manty', 'mains', 'Манты', 'Манты', 'Manty', '', null, null, 2400, null, '🥟', true, 14),
  ('golubtsy', 'mains', 'Голубцы', 'Голубцы', 'Stuffed cabbage rolls', '', null, null, 2000, null, '🥬', true, 15),
  ('stuffed_pepper', 'mains', 'Перец фаршированный', 'Толтырылған бұрыш', 'Stuffed peppers', '', null, null, 2000, null, '🫑', true, 16),
  ('lagman', 'mains', 'Лагман домашний', 'Үй лағманы', 'Homemade lagman', '', null, null, 2500, null, '🍜', true, 17),
  ('lagman_guyru', 'mains', 'Лагман гуйру', 'Гуйру лағман', 'Guyru lagman', '', null, null, 2700, null, '🍜', true, 18),
  ('okorochka', 'mains', 'Окорочка', 'Тауық сирағы', 'Chicken legs', '', null, null, 2400, null, '🍗', true, 19),
  ('chicken_chop', 'mains', 'Куриная отбивная', 'Тауық етінен отбивной', 'Chicken schnitzel', '', null, null, 2000, null, '🍗', true, 20),
  ('plov', 'mains', 'Плов', 'Палау', 'Plov', '', null, null, 1900, null, '🍛', true, 21),
  ('brizol', 'mains', 'Бризоль', 'Бризоль', 'Brizol (meat in omelette)', '', null, null, 2200, null, '🍳', true, 22),
  ('french_meat', 'mains', 'Мясо по-французски', 'Французша ет', 'French-style baked meat', '', null, null, 2200, null, '🧀', true, 23),
  ('kotlety', 'mains', 'Котлеты', 'Котлеттер', 'Cutlets', '', null, null, 1700, null, '🍖', true, 24),
  ('tefteli', 'mains', 'Тефтели', 'Тефтельдер', 'Meatballs', '', null, null, 1700, null, '🍖', true, 25),
  ('gulyash', 'mains', 'Гуляш', 'Гуляш', 'Goulash', '', null, null, 2200, null, '🍲', true, 26),
  ('eggs_sausage', 'mains', 'Яичница с колбасой', 'Шұжық қосылған қуырылған жұмыртқа', 'Fried eggs with sausage', '', null, null, 1500, null, '🍳', true, 27),
  ('vareniki', 'mains', 'Вареники (творог, картошка)', 'Вареник (сүзбе, картоп)', 'Vareniki (cottage cheese, potato)', '', null, null, 1700, null, '🥟', true, 28),
  ('mashed', 'sides', 'Картофельное пюре', 'Картоп езбесі', 'Mashed potatoes', '', null, null, 500, null, '🥔', true, 29),
  ('rice', 'sides', 'Рис', 'Күріш', 'Rice', '', null, null, 500, null, '🍚', true, 30),
  ('buckwheat', 'sides', 'Гречка', 'Қарақұмық', 'Buckwheat', '', null, null, 500, null, '🌾', true, 31),
  ('pasta', 'sides', 'Макароны (рожки)', 'Макарон (мүйізше)', 'Pasta (elbows)', '', null, null, 500, null, '🍝', true, 32),
  ('shashlik_mix', 'shashlik', 'Баранина, утка, индейка', 'Қой еті, үйрек, күркетауық', 'Lamb, duck, turkey', '', null, null, 3000, null, '🍢', true, 33),
  ('chicken_grill', 'shashlik', 'Курица гриль', 'Гриль тауық', 'Grilled chicken', '', null, null, 3500, null, '🍗', true, 34),
  ('fresh_salad', 'salads', 'Свежий салат', 'Балғын салат', 'Fresh salad', '', null, null, 700, null, '🥗', true, 35),
  ('korean_carrot', 'salads', 'Морковь по-корейски', 'Корейше сәбіз', 'Korean-style carrot salad', '', null, null, 700, null, '🥕', true, 36),
  ('khe', 'salads', 'Хе', 'Хе', 'Khe (Korean-style marinated salad)', '', null, null, 700, null, '🥢', true, 37),
  ('vinegret', 'salads', 'Винегрет', 'Винегрет', 'Vinaigrette (beet salad)', '', null, null, 700, null, '🥗', true, 38),
  ('olivier', 'salads', 'Оливье', 'Оливье', 'Olivier salad', '', null, null, 700, null, '🥗', true, 39),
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
  ('kompot', 'drinks', 'Компот', 'Компот', 'Kompot (fruit drink)', '', null, null, 300, null, '🍹', true, 59);

commit;

-- Проверка: сколько блюд в каждой категории
-- select c.name, count(*) from menu_items m join categories c on c.id = m.category_id group by c.name, c.sort order by c.sort;
