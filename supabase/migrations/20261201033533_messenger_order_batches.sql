alter table public.clicko_orders add column batch_id uuid;

create unique index clicko_orders_batch_sku_idx
  on public.clicko_orders (batch_id, sku) where batch_id is not null;

create function public.clicko_reserve_cart_order(
  p_batch_id uuid,
  p_items jsonb,
  p_customer text default ''
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  requested_skus text[];
  existing_skus text[];
  input_count integer;
  distinct_count integer;
  valid_items boolean;
  inserted_count integer;
begin
  if (select auth.uid()) is null or not (select public.clicko_current_user_is_admin()) then
    raise exception using errcode = '42501', message = 'Admin access required';
  end if;

  if p_batch_id is null or p_batch_id = '00000000-0000-0000-0000-000000000000'
    or length(coalesce(p_customer, '')) > 120
    or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Invalid reservation request';
  end if;

  input_count := jsonb_array_length(p_items);
  if input_count not between 1 and 20 then
    raise exception using errcode = '22023', message = 'Select 1 to 20 products';
  end if;

  select array_agg(i.sku order by i.sku), count(distinct i.sku),
    bool_and(i.sku is not null and i.sku ~ '^CLK-[A-Z0-9][A-Z0-9_-]*$'
      and length(i.sku) <= 64 and i.price is not null
      and i.price between 0 and 9999999999.99 and i.price = round(i.price, 2))
  into requested_skus, distinct_count, valid_items
  from jsonb_to_recordset(p_items) as i(sku text, price numeric);

  if distinct_count <> input_count or valid_items is distinct from true then
    raise exception using errcode = '22023', message = 'Invalid or duplicate SKU or price';
  end if;

  -- Retrying the same request after a lost response returns its original reference.
  perform pg_advisory_xact_lock(hashtextextended(p_batch_id::text, 613407));
  select array_agg(o.sku order by o.sku) into existing_skus
  from public.clicko_orders o where o.batch_id = p_batch_id;
  if existing_skus is not null then
    if existing_skus is distinct from requested_skus then
      raise exception using errcode = '22023', message = 'Reservation reference already in use';
    end if;
    return p_batch_id;
  end if;

  -- The existing order trigger locks and reserves each matched product.
  insert into public.clicko_orders (
    sku, product_name, customer_label, sell_price, cost_snapshot, status, batch_id
  )
  select p.sku, p.name, trim(coalesce(p_customer, '')), i.price, c.cost, 'pending', p_batch_id
  from jsonb_to_recordset(p_items) as i(sku text, price numeric)
  join public.clicko_products p on p.sku = i.sku
  left join public.clicko_product_costs c on c.sku = p.sku
  where p.stock_status = 'available' and not p.sold and not p.is_hidden and p.price = i.price
  order by p.sku;
  get diagnostics inserted_count = row_count;

  -- Recheck prices after the trigger locks the rows. A failure rolls back the entire insert and every stock change.
  if inserted_count <> input_count or exists (
    select 1
    from jsonb_to_recordset(p_items) as i(sku text, price numeric)
    join public.clicko_products p on p.sku = i.sku
    where p.price is distinct from i.price or p.stock_status <> 'reserved'
  ) then
    raise exception using errcode = 'P0001', message = 'CLICKO_REVIEW_REQUIRED';
  end if;

  return p_batch_id;
end;
$function$;

revoke execute on function public.clicko_reserve_cart_order(uuid, jsonb, text) from public, anon;
grant execute on function public.clicko_reserve_cart_order(uuid, jsonb, text) to authenticated;
notify pgrst, 'reload schema';
