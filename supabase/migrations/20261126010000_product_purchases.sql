-- Compras comerciales: cada compra cuenta una vez por producto en el promedio.
create table public.purchases (
 id uuid primary key default gen_random_uuid(),
 purchased_on date not null,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default clock_timestamp(),
 request_id uuid not null unique,
 request_payload jsonb not null
);
create table public.purchase_items (
 id uuid primary key default gen_random_uuid(),
 purchase_id uuid not null references public.purchases(id),
 product_id uuid not null references public.products(id),
 product_name text not null,
 quantity integer not null check(quantity between 1 and 1000000),
 unit_cost numeric not null check(unit_cost>0 and unit_cost<'Infinity'::numeric and unit_cost=round(unit_cost,2)),
 line_total numeric generated always as (quantity*unit_cost) stored,
 movement_id uuid not null unique references public.inventory_movements(id),
 unique(purchase_id,product_id)
);
create index purchase_product_history on public.purchase_items(product_id,purchase_id);
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
revoke all on public.purchases,public.purchase_items from public,anon,authenticated;
grant select on public.purchases,public.purchase_items to authenticated;
create policy purchases_read on public.purchases for select to authenticated
 using(private.sales_operator() and public.has_permission('sales.read') and public.has_permission('inventory.read'));
create policy purchase_items_read on public.purchase_items for select to authenticated
 using(private.sales_operator() and public.has_permission('sales.read') and public.has_permission('inventory.read'));

create function public.record_purchase(p_input jsonb) returns uuid
language plpgsql volatile security definer set search_path='' as $$
declare v_request uuid; v_date date; v_id uuid; v_old public.purchases;
 v_line jsonb; v_product public.products; v_balance public.inventory_balances;
 v_movement jsonb; v_quantity integer; v_cost numeric;
begin
 perform private.require_sales_permission('inventory.read');
 perform private.require_sales_permission('inventory.receive');
 perform private.appointment_lock();
 perform private.require_sales_permission('inventory.receive');
 if p_input is null or jsonb_typeof(p_input)<>'object' or
 p_input-array['request_id','purchased_on','items']<>'{}'::jsonb or
 coalesce(p_input->>'purchased_on','') !~ '^\d{4}-\d{2}-\d{2}$' or
 jsonb_typeof(p_input->'items') is distinct from 'array' then
 raise exception 'Revisa fecha y productos de la compra' using errcode='22023'; end if;
 v_request:=(p_input->>'request_id')::uuid;
 v_date:=(p_input->>'purchased_on')::date;
 if v_request is null or jsonb_array_length(p_input->'items') not between 1 and 100 then
 raise exception 'La compra requiere entre 1 y 100 productos' using errcode='22023'; end if;
 select * into v_old from public.purchases where request_id=v_request;
 if found then
  if v_old.created_by<>auth.uid() or v_old.request_payload<>p_input then
   raise exception 'Reintento con otro contenido o autor' using errcode='22023'; end if;
  return v_old.id;
 end if;
 if v_date>(clock_timestamp() at time zone 'America/Lima')::date then
 raise exception 'La fecha de compra no puede ser futura' using errcode='22023'; end if;
 if exists(select 1 from jsonb_array_elements(p_input->'items') e group by e->>'product_id' having count(*)>1) then
 raise exception 'Incluye cada producto una sola vez por compra' using errcode='22023'; end if;
 insert into public.purchases(purchased_on,created_by,request_id,request_payload)
 values(v_date,auth.uid(),v_request,p_input) returning id into v_id;
 -- Mismo orden de bloqueos que ventas e inventario.
 for v_line in select value from jsonb_array_elements(p_input->'items') order by value->>'product_id' loop
  if jsonb_typeof(v_line)<>'object' or v_line-array['product_id','quantity','unit_cost']<>'{}'::jsonb or
   coalesce(v_line->>'quantity','') !~ '^[1-9][0-9]{0,6}$' or
   coalesce(v_line->>'unit_cost','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' then
   raise exception 'Revisa producto, cantidad entera y costo unitario con hasta dos decimales' using errcode='22023'; end if;
  v_quantity:=(v_line->>'quantity')::integer; v_cost:=(v_line->>'unit_cost')::numeric;
  if v_quantity>1000000 or v_cost<=0 then raise exception 'Cantidad o costo fuera de rango' using errcode='22023'; end if;
  select * into v_product from public.products where id=(v_line->>'product_id')::uuid and active for update;
  if not found then raise exception 'Producto no disponible' using errcode='22023'; end if;
  select * into strict v_balance from public.inventory_balances where product_id=v_product.id for update;
  v_movement:=public.record_inventory_movement(jsonb_build_object('product_id',v_product.id,
   'request_id',gen_random_uuid(),'kind','RECEIPT','delta',v_quantity,
   'reason','Compra del '||v_date::text,'expected_version',v_balance.version));
  insert into public.purchase_items(purchase_id,product_id,product_name,quantity,unit_cost,movement_id)
   values(v_id,v_product.id,v_product.name,v_quantity,v_cost,(v_movement->>'id')::uuid);
 end loop;
 return v_id;
end $$;

create function public.product_purchase_costs(p_product_id uuid,p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
 perform private.require_sales_permission('inventory.read');
 select jsonb_build_object('product_id',p.id,'name',p.name,'price',p.price::text,
  'purchase_count',(select count(*) from public.purchase_items i where i.product_id=p.id),
  'average_cost',(select round(avg(unit_cost),2)::text from public.purchase_items where product_id=p.id),
  'suggested_price',(select round(avg(unit_cost)*2,2)::text from public.purchase_items where product_id=p.id),
  'rows',coalesce((select jsonb_agg(to_jsonb(h) order by h.purchased_on desc,h.created_at desc,h.id desc) from (
   select i.id,c.purchased_on,c.created_at,i.quantity,i.unit_cost::text,i.line_total::text,
    concat_ws(' ',pr.first_name,pr.last_name) as actor_name
   from public.purchase_items i join public.purchases c on c.id=i.purchase_id
   join public.profiles pr on pr.id=c.created_by where i.product_id=p.id
   order by c.purchased_on desc,c.created_at desc,i.id desc limit 10 offset (greatest(1,coalesce(p_page,1))-1)*10
  ) h),'[]'::jsonb)) into v_result from public.products p where p.id=p_product_id;
 if v_result is null then raise exception 'Producto no encontrado' using errcode='22023'; end if;
 return v_result;
end $$;

create function public.set_product_sale_price(p_id uuid,p_expected_price text,p_price text) returns void
language plpgsql volatile security definer set search_path='' as $$
declare v_product public.products; v_price numeric;
begin
 perform private.require_sales_permission('products.manage');
 perform private.appointment_lock();
 select * into v_product from public.products where id=p_id for update;
 perform private.require_sales_permission('products.manage');
 if v_product.id is null then raise exception 'Producto no encontrado' using errcode='22023'; end if;
 if coalesce(p_price,'') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' or
 coalesce(p_expected_price,'') !~ '^[0-9]+(\.[0-9]+)?$' then raise exception 'Precio inválido' using errcode='22023'; end if;
 v_price:=p_price::numeric;
 -- Un reintento confirmado puede devolver éxito sin volver a escribir.
 if v_product.price=v_price then return; end if;
 if v_product.price<>(p_expected_price::numeric) then raise exception 'El precio cambió. Recarga antes de guardar' using errcode='40001'; end if;
 update public.products set price=v_price,updated_at=clock_timestamp() where id=p_id;
end $$;
revoke all on function public.record_purchase(jsonb),public.product_purchase_costs(uuid,integer),public.set_product_sale_price(uuid,text,text) from public,anon;
grant execute on function public.record_purchase(jsonb),public.product_purchase_costs(uuid,integer),public.set_product_sale_price(uuid,text,text) to authenticated;
