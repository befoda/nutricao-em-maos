-- nutriOS v53 — portal do aluno: treino prescrito + cargas por série
-- Rodar UMA vez no Supabase SQL Editor. Não apaga dados existentes.
create extension if not exists pgcrypto;
alter table public.habit_invites add column if not exists workout_snapshot jsonb not null default '[]'::jsonb;

create table if not exists public.patient_workout_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  patient_id text not null,
  submitted_by uuid not null references auth.users(id) on delete cascade,
  workout_id text not null default '',
  session_id text not null default '',
  exercise_id text not null,
  exercise_name text not null default 'Exercício',
  log_date date not null,
  sets jsonb not null default '[]'::jsonb,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, patient_id, log_date, exercise_id)
);
create index if not exists patient_workout_logs_owner_patient_date_idx
  on public.patient_workout_logs (owner_id, patient_id, log_date desc);
alter table public.patient_workout_logs enable row level security;
drop policy if exists "workout logs owner read" on public.patient_workout_logs;
create policy "workout logs owner read" on public.patient_workout_logs for select to authenticated using (owner_id = auth.uid());
drop policy if exists "workout logs patient read own" on public.patient_workout_logs;
create policy "workout logs patient read own" on public.patient_workout_logs for select to authenticated using (submitted_by = auth.uid());

create or replace function public.get_patient_portal(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_invite public.habit_invites%rowtype; v_habits jsonb; v_logs jsonb;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para abrir o portal.'; end if;
  select * into v_invite from public.habit_invites
   where token_hash = encode(digest(p_token, 'sha256'), 'hex') and active = true and expires_at > now() limit 1;
  if not found then raise exception 'Link expirado ou revogado. Peça um novo link.'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.checkin_date desc), '[]'::jsonb) into v_habits from (
    select checkin_date, adherence, trained from public.habit_submissions
     where owner_id = v_invite.owner_id and patient_id = v_invite.patient_id order by checkin_date desc limit 120) x;
  select coalesce(jsonb_agg(to_jsonb(y) order by y.log_date desc), '[]'::jsonb) into v_logs from (
    select workout_id, session_id, exercise_id, exercise_name, log_date, sets, completed
      from public.patient_workout_logs
     where owner_id = v_invite.owner_id and patient_id = v_invite.patient_id order by log_date desc limit 500) y;
  return jsonb_build_object('workouts', coalesce(v_invite.workout_snapshot, '[]'::jsonb), 'habits', v_habits, 'logs', v_logs);
end; $$;

create or replace function public.submit_workout_log(
  p_token text, p_date date, p_workout_id text, p_session_id text,
  p_exercise_id text, p_exercise_name text, p_sets jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_invite public.habit_invites%rowtype; v_sets jsonb; v_completed boolean;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para salvar o treino.'; end if;
  if p_date is null or p_date > current_date + 1 or p_exercise_id is null or length(p_exercise_id) > 120 then raise exception 'Registro inválido.'; end if;
  if p_sets is null or jsonb_typeof(p_sets) <> 'array' or jsonb_array_length(p_sets) < 1 or jsonb_array_length(p_sets) > 12 then raise exception 'Séries inválidas.'; end if;
  select * into v_invite from public.habit_invites
   where token_hash = encode(digest(p_token, 'sha256'), 'hex') and active = true and expires_at > now() limit 1;
  if not found then raise exception 'Link expirado ou revogado. Peça um novo link.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'kg', case when (elem->>'kg') ~ '^\d+(\.\d+)?$' then least(1000, greatest(0, (elem->>'kg')::numeric)) else null end,
      'reps', case when (elem->>'reps') ~ '^\d+$' then least(200, greatest(0, (elem->>'reps')::integer)) else null end,
      'done', coalesce((elem->>'done')::boolean, false)) order by ord), '[]'::jsonb),
    bool_and(coalesce((elem->>'done')::boolean, false))
    into v_sets, v_completed
    from jsonb_array_elements(p_sets) with ordinality as t(elem, ord);
  insert into public.patient_workout_logs(owner_id, patient_id, submitted_by, workout_id, session_id, exercise_id, exercise_name, log_date, sets, completed, updated_at)
  values (v_invite.owner_id, v_invite.patient_id, auth.uid(), left(coalesce(p_workout_id,''),120), left(coalesce(p_session_id,''),120),
          p_exercise_id, left(coalesce(p_exercise_name,'Exercício'),100), p_date, v_sets, coalesce(v_completed,false), now())
  on conflict (owner_id, patient_id, log_date, exercise_id)
  do update set submitted_by=excluded.submitted_by, workout_id=excluded.workout_id, session_id=excluded.session_id,
    exercise_name=excluded.exercise_name, sets=excluded.sets, completed=excluded.completed, updated_at=now();
end; $$;

revoke all on function public.get_patient_portal(text) from public, anon;
revoke all on function public.submit_workout_log(text,date,text,text,text,text,jsonb) from public, anon;
grant execute on function public.get_patient_portal(text) to authenticated;
grant execute on function public.submit_workout_log(text,date,text,text,text,text,jsonb) to authenticated;
select 'patient_workout_logs' as tabela, count(*) as registros from public.patient_workout_logs;
