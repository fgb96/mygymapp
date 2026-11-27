# Cuaderno de gym

App web para apuntar entrenamientos en familia: rutinas, series y pesos, un calendario con varias actividades por día, historial y la ficha de cada ejercicio.

- **Frontend**: HTML, CSS y JS estáticos servidos con GitHub Pages. No necesita ningún paso de compilación.
- **Datos y login**: Supabase, en el plan gratuito. Postgres + Auth con reglas RLS.

## Permisos

- **El primer usuario que se registra es el administrador.** Ve y edita los datos de todos y es el único que puede invitar.
- **El resto de miembros** solo ven y editan lo suyo. Pueden crear rutinas y ejercicios propios.
- **Para entrar hay que estar invitado.** El administrador mete el correo en la app (Perfil → Invitar), y la persona se registra con ese mismo correo. Una cuenta creada con un correo no invitado no tiene acceso a nada.

## Puesta en marcha

1. Crea un proyecto en Supabase y ejecuta, en este orden, `supabase/schema.sql`, `supabase/seed.sql` y `supabase/migrate-fran.sql` (en una base ya creada antes de noviembre de 2026, ejecuta también `supabase/migrate-status.sql`). El último define los datos iniciales del administrador, que se cargan solos cuando se registra.
2. En Supabase ve a Authentication → Sign In / Providers → Email y desactiva **Confirm email**. El correo por defecto de Supabase solo llega a los miembros del equipo; la protección real la da la invitación.
3. En Authentication → URL Configuration pon la URL de GitHub Pages como **Site URL**.
4. Rellena `config.js` con la URL del proyecto y la `anon` key (Project Settings → API). La anon key es pública por diseño.
5. Activa GitHub Pages en Settings → Pages, eligiendo la rama `main` y la carpeta `/ (root)`.

## Estructura de datos

| Tabla | Qué guarda |
|---|---|
| `profiles` | Miembros: nombre, color, si es administrador y su ficha (nacimiento, estatura, peso, salud y dolores). |
| `invitations` | Correos invitados. |
| `exercises` | Catálogo de ejercicios con su explicación (qué es, cómo se hace, errores típicos). |
| `routines` | Rutinas: lista ordenada de ids de ejercicio. Si `owner` es null, la rutina es para todos. |
| `sessions` | Un día de entrenamiento por persona. En `exercises` (jsonb) va `[{id, name, sets:[{reps, weight, at}]}]`. |
| `plans` | Actividades planificadas, varias por día: rutina, caminar, cardio, piscina, descanso u otro. `status` guarda el resultado: `hecho`, `parcial`, `fallido` o null si está pendiente. |
| `coach_notes` | Nota del entrenador para cada persona. |
