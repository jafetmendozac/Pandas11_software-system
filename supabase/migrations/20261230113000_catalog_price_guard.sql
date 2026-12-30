-- RN-46. Comprobar el precio leído al abrir la edición, sin alterar altas ni reintentos.
create or replace function public.save_catalog_products(p_input jsonb) returns uuid[]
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
 current_price numeric;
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
 if editing is not null then
  if coalesce(p_input->>'expected_price','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' then
   raise exception 'Vuelve a abrir el producto para comprobar el precio original.' using errcode='22023';
  end if;
  select price into current_price from public.products where id=editing for update;
  if not found then raise exception 'Producto no encontrado.' using errcode='22023'; end if;
  if current_price<>(p_input->>'expected_price')::numeric then
   raise exception 'El precio cambió. Actualiza el catálogo y vuelve a abrir el producto antes de guardar.' using errcode='40001';
  end if;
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
