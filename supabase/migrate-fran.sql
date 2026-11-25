-- Datos de Fran traídos de la primera versión de la app. Se cargan solos al registrarse el administrador (ver handle_new_user en schema.sql).
create or replace function public.seed_admin_data(a uuid) returns void
language plpgsql security definer set search_path = public as $mig$
begin
  insert into public.sessions(user_id,date,title,notes,exercises) values (a,'2026-11-24',$q$Pecho + hombro + bíceps$q$,$q$Noté más el hombro que el pecho en el press de banca, y el pecho ligero. Press militar sentado con el banco a 65–70°. Elevaciones sin peso apuntado.$q$,$q$[{"id": "press-banca", "name": "Press de banca con barra", "sets": [{"reps": 15, "weight": 16}, {"reps": 15, "weight": 18}, {"reps": 13, "weight": 20}, {"reps": 13, "weight": 20}, {"reps": 13, "weight": 20}]}, {"id": "press-militar-pie", "name": "Press militar de pie con mancuernas", "sets": [{"reps": 10, "weight": 5}, {"reps": 10, "weight": 5}, {"reps": 10, "weight": 5}]}, {"id": "elevaciones-laterales", "name": "Elevaciones laterales", "sets": [{"reps": 8, "weight": null}, {"reps": 8, "weight": null}, {"reps": 8, "weight": null}]}, {"id": "curl-mancuernas", "name": "Curl de bíceps con mancuernas", "sets": [{"reps": 10, "weight": 5}, {"reps": 10, "weight": 5}, {"reps": 10, "weight": 5}]}]$q$::jsonb) on conflict (user_id,date) do nothing;
  insert into public.sessions(user_id,date,title,notes,exercises) values (a,'2026-11-25',$q$Espalda + hombro + tríceps$q$,'',$q$[{"id": "jalon-pecho", "name": "Jalón al pecho en polea alta", "sets": []}, {"id": "remo-barra", "name": "Remo con barra", "sets": []}, {"id": "remo-mancuerna", "name": "Remo con mancuerna a una mano", "sets": []}, {"id": "pajaros", "name": "Pájaros tumbado en el banco", "sets": []}, {"id": "extension-triceps-polea", "name": "Extensión de tríceps en polea alta", "sets": []}, {"id": "patada-triceps", "name": "Patada de tríceps", "sets": []}]$q$::jsonb) on conflict (user_id,date) do nothing;
  if not exists (select 1 from public.plans where user_id=a) then
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-11-24','rutina',$q$11111111-0000-4000-8000-000000000004$q$::uuid,null,null);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-11-25','rutina',$q$11111111-0000-4000-8000-000000000005$q$::uuid,null,$q$Polea suave en la primera serie$q$);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-11-26','caminar',null,$q$Caminar$q$,$q$~1 h a ritmo cómodo$q$);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-11-27','rutina',$q$11111111-0000-4000-8000-000000000003$q$::uuid,null,$q$Primera vez: pesos ligeros y técnica$q$);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-11-28','piscina',null,$q$Piscina$q$,null);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-11-29','descanso',null,$q$Descanso$q$,null);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-11-30','rutina',$q$11111111-0000-4000-8000-000000000001$q$::uuid,null,$q$Primer día de PPL$q$);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-12-01','caminar',null,$q$Caminar$q$,$q$~1 h$q$);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-12-02','rutina',$q$11111111-0000-4000-8000-000000000002$q$::uuid,null,null);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-12-03','caminar',null,$q$Caminar$q$,$q$~1 h$q$);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-12-04','rutina',$q$11111111-0000-4000-8000-000000000003$q$::uuid,null,null);
    insert into public.plans(user_id,date,type,routine_id,label,note) values (a,'2026-12-06','descanso',null,$q$Descanso$q$,null);
  end if;
  insert into public.coach_notes(user_id,text) values (a,$q$Desde el lunes 30 pasas a PPL (empuje, tirón, pierna), sin dos días de pesas seguidos. El calendario es una propuesta: cámbialo si no te encaja.$q$) on conflict (user_id) do nothing;
end $mig$;
revoke all on function public.seed_admin_data(uuid) from public, anon, authenticated;
