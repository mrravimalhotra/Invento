-- 0129: packing start and packing end on a packaging issue (FB-0066, 25 Dec 2026).
-- Ravi: packing starts on one date and can take several days (start and end); issuing to the
-- Store or R&D is done afterwards and may be on another date (the issue date, 0092).
--
-- packaging_issues gets packing_start and packing_end. Issues saved before this keep both empty
-- ("Not recorded" on the list); nothing is guessed. Production issues have no packing, so they
-- never carry them. Order: start <= end <= issue date (0092 already refuses a future issue date).
-- The app requires both dates for Store and R&D. The dates are for information only: stock still
-- moves on the day of saving, and FIFO and every other rule are unchanged.
-- create_packaging_issue (0092) and create_packaging_issues (0093) are repeated with only the
-- two dates added; p_header of the latter may now carry packing_start and packing_end.

begin;

alter table public.packaging_issues
  add column packing_start date,
  add column packing_end   date,
  add constraint packaging_issues_packing_dates_check check (
    (packing_start is null and packing_end is null)
    or (packing_start is not null and packing_end is not null
        and packing_start <= packing_end and packing_end <= issue_date
        and department <> 'production'));

create or replace function public.create_packaging_issue(p_issue jsonb, p_materials jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  m jsonb;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_issue_date date := coalesce(nullif(p_issue->>'issue_date', '')::date, v_today);
  v_start date := nullif(p_issue->>'packing_start', '')::date;
  v_end   date := nullif(p_issue->>'packing_end', '')::date;
begin
  if v_issue_date > v_today then
    raise exception 'Issue date cannot be in the future.' using errcode = '22023';
  end if;
  if (v_start is null) <> (v_end is null) then
    raise exception 'Enter both the packing start and the packing end.' using errcode = '22023';
  end if;
  if v_start is not null then
    if p_issue->>'department' = 'production' then
      raise exception 'A Production issue has no packing dates.' using errcode = '22023';
    end if;
    if v_end < v_start then
      raise exception 'Packing end is before packing start.' using errcode = '22023';
    end if;
    if v_issue_date < v_end then
      raise exception 'Issue date is before packing end.' using errcode = '22023';
    end if;
  end if;

  insert into public.packaging_issues
    (code, finished_product_batch_id, pack_size, pack_size_qty, pack_size_unit, fp_qty_consumed,
     unit_count, department, transaction_type, qc_qty, stability_qty, rnd_qty, issue_date,
     packing_start, packing_end)
  values
    (p_issue->>'code',
     (p_issue->>'finished_product_batch_id')::uuid,
     p_issue->>'pack_size',
     nullif(p_issue->>'pack_size_qty', '')::numeric,
     nullif(p_issue->>'pack_size_unit', ''),
     nullif(p_issue->>'fp_qty_consumed', '')::numeric,
     (p_issue->>'unit_count')::numeric,
     p_issue->>'department',
     'pack',
     nullif(p_issue->>'qc_qty', '')::numeric,
     nullif(p_issue->>'stability_qty', '')::numeric,
     nullif(p_issue->>'rnd_qty', '')::numeric,
     v_issue_date, v_start, v_end)
  returning id into v_id;

  for m in select * from jsonb_array_elements(coalesce(p_materials, '[]'::jsonb))
  loop
    insert into public.packaging_issue_items (packaging_issue_id, item_id, quantity, unit)
    values (v_id, (m->>'item_id')::uuid, (m->>'quantity')::numeric, m->>'unit');
  end loop;

  return v_id;
end $$;

create or replace function public.create_packaging_issues(p_header jsonb, p_lines jsonb)
returns text[]
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_dept  text := p_header->>'department';
  v_date  text := nullif(p_header->>'issue_date', '');
  v_n     int;
  v_i     int := 0;
  v_line  jsonb;
  v_codes text[] := '{}';
  v_code  text;
begin
  if v_dept is null or v_dept not in ('store', 'rnd') then
    raise exception 'Several lines can only be saved for Store or R&D.' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Add at least one line.' using errcode = '22023';
  end if;
  v_n := jsonb_array_length(p_lines);
  if v_n < 1 then
    raise exception 'Add at least one line.' using errcode = '22023';
  end if;
  if v_n > 30 then
    raise exception 'A packaging issue can have at most 30 lines (you have %).', v_n using errcode = '22023';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_i := v_i + 1;
    begin
      v_code := public.get_next_packaging_issue_code();
      perform public.create_packaging_issue(
        jsonb_build_object(
          'code', v_code,
          'finished_product_batch_id', v_line->>'finished_product_batch_id',
          'pack_size', v_line->>'pack_size',
          'pack_size_qty', v_line->>'pack_size_qty',
          'pack_size_unit', v_line->>'pack_size_unit',
          'fp_qty_consumed', v_line->>'fp_qty_consumed',
          'unit_count', v_line->>'unit_count',
          'department', v_dept,
          'issue_date', v_date,
          'packing_start', p_header->>'packing_start',
          'packing_end', p_header->>'packing_end'),
        coalesce(v_line->'materials', '[]'::jsonb));
      v_codes := v_codes || v_code;
    exception when others then
      -- Name the line, keep the original error class so the app still shows the message.
      raise exception 'Line %: %', v_i, sqlerrm using errcode = sqlstate;
    end;
  end loop;

  return v_codes;
end $$;

do $$
begin
  if position('Packing end is before packing start' in pg_get_functiondef('public.create_packaging_issue(jsonb,jsonb)'::regprocedure)) = 0
     or position('packing_end' in pg_get_functiondef('public.create_packaging_issues(jsonb,jsonb)'::regprocedure)) = 0 then
    raise exception '0129 self-check failed: the packing dates are not saved.';
  end if;
  if has_function_privilege('anon', 'public.create_packaging_issue(jsonb,jsonb)', 'execute')
     or has_function_privilege('anon', 'public.create_packaging_issues(jsonb,jsonb)', 'execute') then
    raise exception '0129 self-check failed: anon can run a packaging save function.';
  end if;
end $$;

commit;
