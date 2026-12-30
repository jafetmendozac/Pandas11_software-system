-- RN-29: el cierre solo es válido contra el resumen que se contó.
-- Las RPC de movimientos y verificación ya bloquean la sesión antes de insertar.
create function private.advance_cash_session_version() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  update public.cash_sessions
     set version = version + 1
   where id = new.session_id and status = 'OPEN';
  return new;
end;
$$;

revoke all on function private.advance_cash_session_version() from public, anon, authenticated;

create trigger cash_movement_advances_version
after insert on public.cash_movements
for each row execute function private.advance_cash_session_version();
