-- RN-47/48/49. Inventario por artículo, también cuando pertenece a un grupo.
create table public.product_categories (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(btrim(name)) between 1 and 80),
 presentations text[] not null default '{}' check (cardinality(presentations)<=50),
 active boolean not null default true
);
create unique index category_name on public.product_categories (lower(btrim(name)));

insert into public.product_categories(name,presentations) values
 ('Juguetes para perros','{}'),('Juguetes para gatos','{}'),
 ('Arneses','{XS,S,M,L,XL}'),('Pecheras','{XS,S,M,L,XL,XXL}'),
 ('Platos de plástico','{Pequeño,Mediano,Grande}'),('Platos de aluminio','{}'),
 ('Shampoo',array['Sachet','250 ml','400 ml','450 ml']),
 ('Colonias',array['60 ml','120 ml','240 ml']),
 ('Pastillas antipulgas','{}'),('Productos veterinarios permitidos','{}');

create table public.product_groups (
 id uuid primary key default gen_random_uuid(),
 category_id uuid not null references public.product_categories(id),
 name text not null check(length(btrim(name)) between 1 and 120),
 brand text not null default '' check(length(brand)<=60),
 unique(id,category_id)
);
create unique index product_group_model on public.product_groups(category_id,lower(name),lower(brand));

alter table public.products
 add column category_id uuid references public.product_categories(id),
 add column group_id uuid,
 add column variant text check(length(btrim(variant)) between 1 and 60),
 add column brand text check(length(btrim(brand)) between 1 and 60),
 add constraint product_group_category foreign key(group_id,category_id) references public.product_groups(id,category_id),
 add constraint product_classified check ((category_id is null)=(group_id is null) and (variant is null or group_id is not null));
create unique index product_group_variant on public.products(group_id,lower(coalesce(variant,''))) where group_id is not null;
create index product_category on public.products(category_id);

alter table public.inventory_movements add column initial_unit_cost numeric
 check(initial_unit_cost is null or (kind='INITIAL' and initial_unit_cost>0 and initial_unit_cost<1000000000000 and initial_unit_cost=round(initial_unit_cost,2)));

alter table public.sales alter column client_id drop not null,
 add constraint sale_appointment_requires_client check(appointment_id is null or client_id is not null);

create table private.catalog_requests (
 request_id uuid primary key,
 actor uuid not null references public.profiles(id),
 payload jsonb not null,
 product_ids uuid[] not null
);
revoke all on private.catalog_requests from public, anon, authenticated;
alter table public.product_categories enable row level security;
alter table public.product_groups enable row level security;
revoke all on public.product_categories, public.product_groups from public, anon, authenticated;
grant select on public.product_categories, public.product_groups to authenticated;
create policy category_read on public.product_categories for select to authenticated
 using (private.sales_operator() and public.has_permission('products.read'));
create policy product_group_read on public.product_groups for select to authenticated
 using (private.sales_operator() and public.has_permission('products.read'));

-- Ruta única por artículo. Las imágenes no se publican en la portada.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('product-photos','product-photos',false,5242880,array['image/jpeg','image/png','image/webp']);

create function private.product_photo_allowed(path text, editing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select private.sales_operator() and public.has_permission('products.read') and public.has_permission('sales.read')
  and (not editing or public.has_permission('products.manage'))
  and exists(select 1 from public.products p where path=p.id::text||'/photo')
$$;
revoke all on function private.product_photo_allowed(text,boolean) from public,anon;
grant execute on function private.product_photo_allowed(text,boolean) to authenticated;
create policy product_photo_read on storage.objects for select to authenticated
 using(bucket_id='product-photos' and private.product_photo_allowed(name,false));
create policy product_photo_insert on storage.objects for insert to authenticated
 with check(bucket_id='product-photos' and private.product_photo_allowed(name,true));
create policy product_photo_update on storage.objects for update to authenticated
 using(bucket_id='product-photos' and private.product_photo_allowed(name,true))
 with check(bucket_id='product-photos' and private.product_photo_allowed(name,true));
create policy product_photo_delete on storage.objects for delete to authenticated
 using(bucket_id='product-photos' and private.product_photo_allowed(name,true));

create function public.save_product_category(p_id uuid,p_name text,p_presentations text[],p_active boolean)
returns uuid language plpgsql volatile security definer set search_path='' as $$
declare v_id uuid; labels text[];
begin
 perform private.require_sales_permission('products.manage');
 perform private.appointment_lock();
 perform private.require_sales_permission('products.manage');
 perform private.require_sales_permission('products.read');
 select array(select btrim(t) from unnest(p_presentations) t) into labels;
 if coalesce(length(btrim(p_name)),0) not between 1 and 80 or p_active is null
  or cardinality(labels)>50 or exists(select 1 from unnest(labels) t where t is null or length(t) not between 1 and 60)
  or cardinality(labels)<>(select count(distinct lower(t)) from unnest(labels) t) then
   raise exception 'Revisa el nombre y las presentaciones sin repetir.' using errcode='22023';
 end if;
 if p_id is null then
  insert into public.product_categories(name,presentations,active) values(btrim(p_name),labels,p_active) returning id into v_id;
 else
  update public.product_categories set name=btrim(p_name),presentations=labels,active=p_active where id=p_id returning id into v_id;
  if not found then raise exception 'Categoría no encontrada.' using errcode='22023'; end if;
 end if;
 return v_id;
exception when unique_violation then raise exception 'Ya existe una categoría con ese nombre.' using errcode='23505';
end $$;

-- Un solo conjunto paginado para catálogo, compras y venta. Nunca unir por posición dos páginas distintas.
create function public.search_product_catalog(p_search text,p_page integer,p_size integer,p_active boolean,p_category uuid,p_low boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; stock boolean; page_size int:=greatest(1,least(p_size,100));
begin
 perform private.require_sales_permission('products.read');
 stock:=public.has_permission('inventory.read');
 if p_low then perform private.require_sales_permission('inventory.read'); end if;
 with filtered as (
  select p.id,p.name from public.products p
  join public.inventory_balances b on b.product_id=p.id
  left join public.product_categories c on c.id=p.category_id
  where (p_category is null or p.category_id=p_category) and (p_active is null or p.active=p_active)
   and (not p_low or b.quantity<=p.minimum_stock)
   and position(lower(btrim(coalesce(p_search,''))) in lower(concat_ws(' ',p.name,p.sku,p.brand,c.name)))>0
 ), page as (
  select * from filtered order by name,id limit page_size offset (greatest(p_page,1)-1)::bigint*page_size
 )
 select jsonb_build_object(
  'total',(select count(*) from filtered),
  'categories',(select coalesce(jsonb_agg(to_jsonb(c) order by c.name),'[]') from public.product_categories c),
  'summary',case when stock then (select jsonb_build_object('products',count(*),'units',coalesce(sum(b.quantity),0),
   'empty',count(*) filter(where b.quantity=0),'low',count(*) filter(where b.quantity<=p.minimum_stock))
    from public.products p join public.inventory_balances b on b.product_id=p.id) end,
  'rows',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object(
    'price',p.price::text,'model',coalesce(g.name,p.name),'category_name',c.name,
    'has_photo',exists(select 1 from storage.objects o where o.bucket_id='product-photos' and o.name=p.id::text||'/photo'))
    || case when stock then jsonb_build_object('quantity',b.quantity,'initial_loaded',b.initial_loaded,'balance_version',b.version) else '{}'::jsonb end
    order by page.name,page.id) from page join public.products p on p.id=page.id
    join public.inventory_balances b on b.product_id=p.id
    left join public.product_groups g on g.id=p.group_id
    left join public.product_categories c on c.id=p.category_id),'[]'::jsonb)
 ) into result;
 return result;
end $$;

-- La creación del catálogo, mínimos y saldos iniciales se confirma en una transacción.
create function public.save_catalog_products(p_input jsonb) returns uuid[]
language plpgsql volatile security definer set search_path='' as $$
declare
 req uuid:=(p_input->>'request_id')::uuid;
 editing uuid:=(p_input->>'id')::uuid;
 category uuid:=(p_input->>'category_id')::uuid;
 model_name text:=btrim(p_input->>'name');
 maker text:=nullif(btrim(p_input->>'brand'),'');
 enabled boolean:=(p_input->>'active')::boolean;
 lines jsonb:=p_input->'items';
 previous private.catalog_requests; line jsonb; group_key uuid; label text; display_name text;
 saved uuid; ids uuid[]:='{}'; opening int; minimum int;
begin
 perform private.require_sales_permission('products.manage');
 perform private.appointment_lock();
 perform private.require_sales_permission('products.manage');
 perform private.require_sales_permission('products.read');
 if req is null or coalesce(length(model_name),0) not between 1 and 120 or length(maker)>60 or enabled is null
  or jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 50
  or (editing is not null and jsonb_array_length(lines)<>1) or (category is null and jsonb_array_length(lines)>1) then
   raise exception 'Revisa categoría, producto y presentaciones.' using errcode='22023';
 end if;
 select * into previous from private.catalog_requests where request_id=req;
 if found then
  if previous.actor<>auth.uid() or previous.payload<>p_input then
   raise exception 'Reintento con otro contenido o autor.' using errcode='22023';
  end if;
  return previous.product_ids;
 end if;
 if category is not null then
  if not exists(select 1 from public.product_categories c where c.id=category and
    (c.active or exists(select 1 from public.products p where p.id=editing and p.category_id=c.id))) then
    raise exception 'La categoría no está disponible.' using errcode='22023';
  end if;
  select id into group_key from public.product_groups g where g.category_id=category
   and lower(g.name)=lower(model_name) and lower(g.brand)=lower(coalesce(maker,''));
  if not found then
   insert into public.product_groups(category_id,name,brand) values(category,model_name,coalesce(maker,'')) returning id into group_key;
  end if;
 end if;
 for line in select value from jsonb_array_elements(lines) loop
  label:=nullif(btrim(line->>'variant'),'');
  if jsonb_typeof(line)<>'object' or length(label)>60 or (category is null and label is not null)
   or (jsonb_array_length(lines)>1 and label is null)
   or coalesce(line->>'initial_quantity','0') !~ '^[0-9]{1,10}$'
   or coalesce(line->>'minimum_stock','0') !~ '^[0-9]{1,10}$' then
    raise exception 'Revisa las presentaciones y cantidades enteras.' using errcode='22023';
  end if;
  opening:=coalesce((line->>'initial_quantity')::int,0);
  minimum:=(line->>'minimum_stock')::int;
  if (opening>0 and (editing is not null or not enabled)) or (opening=0 and line->>'initial_unit_cost' is not null) then
   raise exception 'El costo inicial requiere una primera carga positiva en un artículo nuevo y activo.' using errcode='22023';
  end if;
  display_name:=case when category is null then model_name else concat_ws(' · ',model_name,maker,label) end;
  if length(display_name)>120 then raise exception 'Nombre, marca y presentación juntos superan los 120 caracteres.' using errcode='22023'; end if;
  saved:=(public.save_product(editing,display_name,line->>'sku',line->>'price',enabled)->>'id')::uuid;
  update public.products set category_id=category,group_id=group_key,variant=label,brand=maker,minimum_stock=minimum where id=saved;
  if opening>0 then
   perform public.record_inventory_movement(jsonb_build_object('product_id',saved,'kind','INITIAL',
    'request_id',gen_random_uuid(),'delta',opening,'expected_version',1,'reason',p_input->>'reason',
    'initial_unit_cost',line->>'initial_unit_cost'));
  end if;
  ids:=array_append(ids,saved);
 end loop;
 insert into private.catalog_requests(request_id,actor,payload,product_ids) values(req,auth.uid(),p_input,ids);
 return ids;
exception when unique_violation then
 raise exception 'Ya existe ese código o esa presentación del producto. Revisa el catálogo.' using errcode='23505';
end $$;

revoke all on function public.save_catalog_products(jsonb), public.save_product_category(uuid,text,text[],boolean),
 public.search_product_catalog(text,integer,integer,boolean,uuid,boolean) from public,anon;
grant execute on function public.save_catalog_products(jsonb), public.save_product_category(uuid,text,text[],boolean),
 public.search_product_catalog(text,integer,integer,boolean,uuid,boolean) to authenticated;

-- El costo de apertura se consulta aparte y no altera el promedio de compras.
create or replace function public.record_inventory_movement(p_input jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare v_product uuid; v_request uuid; v_kind text; v_delta integer; v_reason text;
 v_old public.inventory_movements; v_balance public.inventory_balances; v_id uuid; v_after bigint;
begin
 perform private.require_sales_permission('inventory.read');
 perform private.appointment_lock();
 perform private.require_sales_permission('inventory.read');
 if p_input is null or jsonb_typeof(p_input)<>'object' or
 p_input-array['product_id','request_id','kind','delta','reason','expected_version','initial_unit_cost']<>'{}'::jsonb or
 coalesce(p_input->>'delta','') !~ '^-?[1-9][0-9]{0,9}$' or
 coalesce(p_input->>'expected_version','') !~ '^[1-9][0-9]{0,9}$' then
 raise exception 'Datos de movimiento invalidos' using errcode='22023'; end if;
 v_product:=(p_input->>'product_id')::uuid; v_request:=(p_input->>'request_id')::uuid;
 v_kind:=p_input->>'kind'; v_delta:=(p_input->>'delta')::integer; v_reason:=btrim(p_input->>'reason');
 if v_product is null or v_request is null or v_kind is null or v_kind not in ('INITIAL','RECEIPT','ADJUSTMENT') or
 v_reason is null or length(v_reason) not between 1 and 500 or (v_kind<>'ADJUSTMENT' and v_delta<1) then
 raise exception 'Tipo, cantidad o motivo invalido' using errcode='22023'; end if;
 if v_kind='ADJUSTMENT' then
  perform private.require_sales_permission('inventory.adjust');
  if not private.inventory_owner() then raise exception 'Solo OWNER ajusta inventario' using errcode='42501'; end if;
 else perform private.require_sales_permission('inventory.receive'); end if;
 if p_input->>'initial_unit_cost' is not null and (v_kind<>'INITIAL' or
  p_input->>'initial_unit_cost' !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' or (p_input->>'initial_unit_cost')::numeric<=0) then
   raise exception 'El costo inicial debe ser positivo con hasta dos decimales.' using errcode='22023';
 end if;
 select * into v_old from public.inventory_movements where request_id=v_request;
 if found then
  if v_old.created_by<>auth.uid() or v_old.request_payload<>p_input then raise exception 'Reintento con otro contenido o autor' using errcode='22023'; end if;
  return to_jsonb(v_old);
 end if;
 -- Producto antes de saldo; confirmación y anulación siguen el mismo orden.
 perform 1 from public.products where id=v_product and active for update;
 if not found then raise exception 'Producto no disponible' using errcode='22023'; end if;
 select * into v_balance from public.inventory_balances where product_id=v_product for update;
 -- Revalidar también si un cambio de catálogo nos hizo esperar por la fila.
 perform private.require_sales_permission('inventory.read');
 if v_kind='ADJUSTMENT' then
  perform private.require_sales_permission('inventory.adjust');
  if not private.inventory_owner() then raise exception 'Solo OWNER ajusta inventario' using errcode='42501'; end if;
 else perform private.require_sales_permission('inventory.receive'); end if;
 if v_balance.version is distinct from (p_input->>'expected_version')::integer then raise exception 'El inventario cambio; recarga' using errcode='40001'; end if;
 if v_kind='INITIAL' and (v_balance.initial_loaded or v_balance.version<>1) then raise exception 'La carga inicial ya no esta disponible' using errcode='22023'; end if;
 v_after:=v_balance.quantity::bigint+v_delta;
 if v_after<0 or v_after>2147483647 then raise exception 'Stock insuficiente o fuera de rango' using errcode='22023'; end if;
 insert into public.inventory_movements(product_id,kind,delta,balance_before,balance_after,reason,created_by,request_id,request_payload,initial_unit_cost)
 values(v_product,v_kind,v_delta,v_balance.quantity,v_after::integer,v_reason,auth.uid(),v_request,p_input,(p_input->>'initial_unit_cost')::numeric) returning id into v_id;
 update public.inventory_balances set quantity=v_after::integer,initial_loaded=initial_loaded or v_kind='INITIAL',version=version+1 where product_id=v_product;
 return (select to_jsonb(m) from public.inventory_movements m where id=v_id);
end $$;

create or replace function public.product_purchase_costs(p_product_id uuid,p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
 perform private.require_sales_permission('inventory.read');
 select jsonb_build_object('product_id',p.id,'name',p.name,'price',p.price::text,
  'initial_unit_cost',(select m.initial_unit_cost::text from public.inventory_movements m where m.product_id=p.id and m.kind='INITIAL'),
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

-- Conservar las ventas de mostrador en todos los recorridos, incluidos pagos y reintentos.
create or replace function private.sale_json(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(s)||jsonb_build_object(
  'total',s.total::text,
  'can_cancel_products',private.inventory_owner() and public.has_permission('sales.manage'),
  'client_name',concat_ws(' ',case when s.client_id is null then 'Venta de mostrador' else c.first_name end,c.last_name),
  'service_total',(s.total-private.sale_product_total(s.id))::text,
  'product_total',private.sale_product_total(s.id)::text,
  'confirmed_product_payments',coalesce((select sum(p.amount) from public.sale_payments p where p.sale_id=s.id and p.status='PAID'),0)::text,
  'confirmed_appointment_payments',coalesce((select sum(p.amount) from public.payments p
   where p.appointment_id=s.appointment_id and p.status='PAID' and p.type in ('DEPOSIT','BALANCE')),0)::text,
  'requires_resolution',s.status='CANCELLED' and (
   exists(select 1 from public.payments p where p.appointment_id=s.appointment_id and p.status='PAID' and p.type in ('DEPOSIT','BALANCE'))
   or exists(select 1 from public.sale_payments p where p.sale_id=s.id and p.status='PAID')),
  'items',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object('unit_price',i.unit_price::text,
   'line_total',i.line_total::text) order by i.created_at,i.id) from public.sale_items i where i.sale_id=s.id),'[]'::jsonb))
 from public.sales s left join public.clients c on c.id=s.client_id where s.id=p_id
$$;

create or replace function private.sale_payment_json(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(p)||jsonb_build_object('amount',p.amount::text,'client_name',concat_ws(' ',case when s.client_id is null then 'Venta de mostrador' else c.first_name end,c.last_name))
 from public.sale_payments p join public.sales s on s.id=p.sale_id left join public.clients c on c.id=s.client_id where p.id=p_id
$$;

create or replace function public.search_sales(p_search text default '',p_page integer default 1,p_size integer default 10)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
 perform private.require_sales_permission('sales.read');
 with filtered as (
  select s.id,s.created_at from public.sales s left join public.clients c on c.id=s.client_id
  where position(lower(coalesce(p_search,'')) in lower(concat_ws(' ',case when s.client_id is null then 'Venta de mostrador' else c.first_name end,c.last_name,s.id::text,s.appointment_id::text)))>0),
 page as (select * from filtered order by created_at desc,id desc
  limit greatest(1,least(coalesce(p_size,10),100))
  offset (greatest(1,coalesce(p_page,1))-1)*greatest(1,least(coalesce(p_size,10),100)))
 select jsonb_build_object('rows',coalesce((select jsonb_agg(private.sale_json(id) order by created_at desc,id desc) from page),'[]'::jsonb),
  'total',(select count(*) from filtered)) into v_result;
 return v_result;
end $$;

create or replace function public.create_sale_draft(p_input jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare v_request uuid; v_client uuid; v_appointment uuid; v_sale uuid; v_existing public.sales;
 v_appointment_row public.appointments; v_lines jsonb; v_line jsonb; v_product public.products;
 v_product_id uuid; v_quantity integer; v_total numeric; v_service_total numeric;
begin
 perform private.require_sales_permission('sales.manage');
 perform private.appointment_lock();
 perform private.require_sales_permission('sales.manage');
 if p_input is null or jsonb_typeof(p_input)<>'object' or
    p_input-array['request_id','client_id','appointment_id','products']<>'{}'::jsonb or
    p_input->>'request_id' is null then
  raise exception 'Campos de venta invalidos' using errcode='22023';
 end if;
 v_request:=(p_input->>'request_id')::uuid;
 v_client:=(p_input->>'client_id')::uuid;
 v_appointment:=nullif(p_input->>'appointment_id','')::uuid;
 v_lines:=coalesce(p_input->'products','[]'::jsonb);
 if jsonb_typeof(v_lines)<>'array' or jsonb_array_length(v_lines)>100 or v_request is null or (v_client is null and v_appointment is not null) then
  raise exception 'Detalle de venta invalido' using errcode='22023';
 end if;
 select * into v_existing from public.sales where request_id=v_request;
 if found then
  if v_existing.created_by<>auth.uid() or v_existing.request_payload<>p_input then
   raise exception 'Clave de reintento usada con otro contenido o autor' using errcode='22023';
  end if;
  return private.sale_json(v_existing.id);
 end if;
 if v_client is not null and not exists(select 1 from public.clients c where c.id=v_client and c.deleted_at is null) then
  raise exception 'Cliente no disponible' using errcode='22023';
 end if;
 if v_appointment is not null then
  select * into v_appointment_row from public.appointments where id=v_appointment;
  if not found or v_appointment_row.client_id<>v_client or v_appointment_row.source<>'INTERNAL' or
     v_appointment_row.status<>'COMPLETED' then
   raise exception 'La venta requiere cita interna completada del cliente' using errcode='22023';
  end if;
  select coalesce(sum(price),0) into v_service_total from public.appointment_items where appointment_id=v_appointment;
  if v_service_total<>v_appointment_row.total_price then
   raise exception 'El total de la cita incluye conceptos aun no modelados en venta' using errcode='22023';
  end if;
 end if;
 if v_appointment is null and jsonb_array_length(v_lines)=0 then
  raise exception 'Agrega al menos un articulo' using errcode='22023';
 end if;
 insert into public.sales(client_id,appointment_id,request_id,request_payload,created_by)
 values(v_client,v_appointment,v_request,p_input,auth.uid()) returning id into v_sale;
 if v_appointment is not null then
  insert into public.sale_items(sale_id,kind,appointment_item_id,service_id,description,unit,quantity,unit_price)
  select v_sale,'SERVICE',ai.id,ai.service_id,ai.service_name_snapshot,'UNIT',1,ai.price
  from public.appointment_items ai
  where ai.appointment_id=v_appointment;
 end if;
 for v_line in select value from jsonb_array_elements(v_lines) loop
  if jsonb_typeof(v_line)<>'object' or v_line-array['product_id','quantity']<>'{}'::jsonb or
     coalesce(v_line->>'quantity','') !~ '^([1-9][0-9]{0,5}|1000000)$' then
   raise exception 'Linea de articulo invalida' using errcode='22023';
  end if;
  v_product_id:=(v_line->>'product_id')::uuid;
  v_quantity:=(v_line->>'quantity')::integer;
  select * into v_product from public.products where id=v_product_id and active;
  if not found then raise exception 'Articulo no disponible' using errcode='22023'; end if;
  insert into public.sale_items(sale_id,kind,product_id,description,unit,quantity,unit_price)
  values(v_sale,'PRODUCT',v_product_id,v_product.name,v_product.unit,v_quantity,v_product.price);
 end loop;
 select coalesce(sum(line_total),0) into v_total from public.sale_items where sale_id=v_sale;
 update public.sales set total=v_total where id=v_sale;
 return private.sale_json(v_sale);
end $$;

create or replace function public.confirm_sale(p_id uuid,p_expected_version integer) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare s public.sales; a public.appointments; i public.sale_items; b public.inventory_balances; v_services numeric;
begin
 perform private.require_sales_permission('sales.manage'); perform private.appointment_lock();
 perform private.require_sales_permission('sales.manage');
 select * into s from public.sales where id=p_id;
 if not found then raise exception 'Venta no encontrada' using errcode='22023'; end if;
 if s.status='CONFIRMED' and s.version=p_expected_version+1 then return private.sale_json(p_id); end if;
 if s.version is distinct from p_expected_version then raise exception 'La venta cambio; recarga' using errcode='40001'; end if;
 if s.status<>'DRAFT' or not exists(select 1 from public.sale_items where sale_id=p_id) then raise exception 'La venta no es un borrador con detalle' using errcode='22023'; end if;
 if s.client_id is not null and not exists(select 1 from public.clients where id=s.client_id and deleted_at is null) then raise exception 'Cliente no disponible' using errcode='22023'; end if;
 if s.total<>(select sum(line_total) from public.sale_items where sale_id=p_id) then raise exception 'Total de venta inconsistente' using errcode='22023'; end if;
 if s.appointment_id is not null then
  select * into a from public.appointments where id=s.appointment_id;
  select coalesce(sum(line_total),0) into v_services from public.sale_items where sale_id=p_id and kind='SERVICE';
  if a.status<>'COMPLETED' or a.source<>'INTERNAL' or a.client_id<>s.client_id or v_services<>a.total_price then
   raise exception 'La cita o subtotal de servicios cambio' using errcode='22023'; end if;
 elsif exists(select 1 from public.sale_items where sale_id=p_id and kind='SERVICE') then raise exception 'Servicio sin cita' using errcode='22023'; end if;
 -- Orden determinista compartido: mutex, productos por UUID y luego saldos.
 perform 1 from public.products p where p.id in(select product_id from public.sale_items where sale_id=p_id and kind='PRODUCT') order by p.id for update;
 perform private.require_sales_permission('sales.manage');
 for i in select * from public.sale_items where sale_id=p_id and kind='PRODUCT' order by product_id loop
  if not exists(select 1 from public.products where id=i.product_id and active) then raise exception 'Producto inactivo' using errcode='22023'; end if;
  select * into b from public.inventory_balances where product_id=i.product_id for update;
  if not found or b.quantity<i.quantity then raise exception 'Stock insuficiente para %',i.description using errcode='22023'; end if;
  insert into public.inventory_movements(product_id,kind,delta,balance_before,balance_after,reason,created_by,sale_id,sale_item_id)
  values(i.product_id,'SALE',-i.quantity,b.quantity,b.quantity-i.quantity,'Confirmacion de venta',auth.uid(),p_id,i.id);
  update public.inventory_balances set quantity=quantity-i.quantity,version=version+1 where product_id=i.product_id;
 end loop;
 update public.sales set status='CONFIRMED',updated_at=clock_timestamp(),version=version+1 where id=p_id;
 return private.sale_json(p_id);
end $$;
