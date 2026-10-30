-- Необязательно: автоудаление старых заказов.
-- Сейчас это НЕ нужно: один заказ занимает около 1 КБ, бесплатных 500 МБ хватит
-- на сотни тысяч заказов. Включайте, только если база начнёт приближаться к лимиту.
--
-- Как включить: Supabase → SQL Editor → New query → вставить этот файл → Run.
-- Каждую ночь в 03:00 (по UTC) удаляются заказы старше 180 дней.
-- Срок можно поменять: '180 days' → например '90 days'.

create extension if not exists pg_cron;

select cron.schedule(
  'delete-old-orders',
  '0 3 * * *',
  $$ delete from public.orders where created_at < now() - interval '180 days' $$
);

-- Посмотреть, сколько занимает база:
--   select pg_size_pretty(pg_database_size(current_database()));
-- Выключить автоудаление:
--   select cron.unschedule('delete-old-orders');
