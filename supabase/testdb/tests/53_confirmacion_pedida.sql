-- 0172: la cita guarda quién y cuándo pidió la confirmación.
do $$
begin
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'agenda_citas' and column_name in ('confirm_asked_at', 'confirm_asked_by')) <> 2 then
    raise exception 'faltan las columnas de confirmación pedida en agenda_citas';
  end if;
end $$;
