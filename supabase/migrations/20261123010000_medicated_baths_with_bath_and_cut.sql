-- Los dos baños medicados también acompañan a Baño y corte (RN-43).
do $$ begin
  if not exists (
    select 1 from public.services
    where id = 'd0400000-0000-4000-8000-000000000313'
      and name = 'Baño y corte' and kind = 'MAIN'
  ) or not exists (
    select 1 from public.services
    where id = 'd0400000-0000-4000-8000-000000000315'
      and name = 'Baño medicado para parásitos externos' and kind = 'ADD_ON'
  ) or not exists (
    select 1 from public.services
    where id = 'd0400000-0000-4000-8000-000000000317'
      and name = 'Baño medicado para piel delicada' and kind = 'ADD_ON'
  ) then
    raise exception 'El catálogo de baños no coincide con el esperado; conciliar antes de ampliar compatibilidad';
  end if;
end $$;

insert into public.service_addon_allowed (addon_id, main_id) values
  ('d0400000-0000-4000-8000-000000000315', 'd0400000-0000-4000-8000-000000000313'),
  ('d0400000-0000-4000-8000-000000000317', 'd0400000-0000-4000-8000-000000000313')
on conflict (addon_id, main_id) do nothing;

update public.services
set description = 'Adicional a Baño estético o Baño y corte.', updated_at = clock_timestamp()
where id = 'd0400000-0000-4000-8000-000000000317'
  and description = 'Adicional al baño estético.';
