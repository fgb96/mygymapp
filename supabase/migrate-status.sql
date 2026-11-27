-- Estado de cada actividad planificada: hecho, parcial o fallido (null = pendiente).
-- "done" se mantiene sincronizado (done = status = 'hecho') por compatibilidad.
alter table public.plans add column if not exists status text
  check (status is null or status in ('hecho','parcial','fallido'));
update public.plans set status = 'hecho' where done and status is null;
