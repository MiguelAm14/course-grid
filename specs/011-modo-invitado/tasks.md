---
description: "Task list for GU-01: modo invitado"
---

# Tasks: Modo invitado

**Input**: Design documents from `/specs/011-modo-invitado/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: se incluyen porque la constitución (Principio V) pide cubrir los
requisitos funcionales. Los tests de cada PR se escriben antes de la
implementación y deben fallar primero.

**Organización**: las fases siguen el orden de entrega del plan (research R11),
en PRs medianos:

1. **PR A** (`feat/guest-sessions`): sesiones de invitado en el backend. Es la
   base de US1, y también trae US3 y la parte de servidor de US4 (fase 1).
2. **PR B** (`feat/guest-google-claim`): conservar los datos al entrar con
   Google, US2 (fase 2).
3. **PR C** (`feat/guest-ui`): las pantallas del invitado, que cubren US1, US2 y
   US4 en el frontend (fase 3).
4. **PR D** (`docs/guest-mode`): documentación y cierre (fase 4).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo: distintos archivos, sin dependencias pendientes.
- **[Story]**: historia de la spec:
  - US1: probar la app sin cuenta;
  - US2: conservar lo que hice al entrar con Google;
  - US3: los invitados abandonados se borran solos;
  - US4: salir del modo invitado a propósito.

## Path Conventions

- Backend: `apps/backend/src/`, `apps/backend/test/`. Los imports relativos
  terminan en `.js`.
- Contratos: `packages/shared/src/`. Después de cambiarlos, ejecutar
  `npm run build:shared`.
- Frontend: `apps/frontend/src/`. Cada componente lleva su `.css` con prefijo
  `cg-`. Usa `import type`. Cada vista que espera datos usa `LoadingLine`.
- Mockups aprobados (PNG): carpeta de memoria
  `C:\Users\migue\.claude\projects\d--dev-course-grid\memory\mockups\011-modo-invitado\`.
  Leer el PNG antes de construir cada pantalla.
- Regla de textos (FR-008a): ninguna pantalla menciona los 15 días ni «perder».
  Las únicas excepciones son `PrivacyPage` y la ventana de salir.
- Los tests no llaman a Google: usan `AuthService.signInWithGoogle` directo y
  JWT firmados con el secreto de pruebas (como `docs/auth.md`).

---

## Phase 1: PR A: sesiones de invitado en el backend (US1, US3, US4) 🎯

**Goal**:
- un invitado se crea con `POST /api/auth/guest` y usa todos los endpoints del
  alumno;
- su sesión se renueva al usarla;
- se borra con `DELETE /api/auth/guest` o tras 15 días sin uso (FR-002…FR-006,
  FR-009, FR-016…FR-020).

**Independent Test**: quickstart §2 y §3.

### Tests (escribir primero; deben fallar)

- [X] T001 [P] [US1] Crear `apps/backend/test/guest-session.e2e-spec.ts` ([contracts/guest-session.md](./contracts/guest-session.md)):
  - `POST /auth/guest` sin cookie da `201`, `Set-Cookie` con unos 15 días y
    `user.isGuest: true`, con `email`, `name` y `plan` en `null`;
  - con esa cookie da `200` y el mismo `user.id`; con una cookie inválida crea
    otro;
  - con la cookie funcionan `PUT /account/plan`, el avance, las materias
    elegidas y guardar un horario;
  - `GET /scraper/status` con la cookie da `403`;
  - `DELETE /auth/guest` da `204`, borra la cookie y borra el usuario y sus
    filas; con una sesión de Google da `403` y sin sesión da `401`;
  - con `GUEST_LIMIT_PER_HOUR=3`, el cuarto `POST` sin cookie da `429` con el
    mensaje del contrato.
- [X] T002 [P] [US1] En el mismo archivo, la renovación de `GET /auth/me`:
  - un invitado con `lastSeenAt` de hace 2 h recibe `Set-Cookie` nuevo, un
    `expiresAt` posterior y `lastSeenAt` actualizado;
  - con `lastSeenAt` de hace 10 min no recibe cookie;
  - una cuenta de Google nunca recibe cookie ni cambia su `lastSeenAt`.
- [X] T003 [P] [US3] Crear `apps/backend/test/guest-cleanup.e2e-spec.ts` ([contracts/guest-cleanup.md](./contracts/guest-cleanup.md)):
  - se siembran un invitado usado hace 3 días, uno de hace 16 días con avance y
    horarios, y una cuenta de Google con `lastSeenAt` de hace 100 días;
  - `POST /guests/cleanup` con `X-Refresh-Key` responde `{ deleted: 1 }` y solo
    desaparece el de 16 días, con sus filas;
  - la segunda corrida responde `{ deleted: 0 }`;
  - sin clave ni sesión de administrador da `401`.
- [X] T004 [P] [US1] Crear `apps/backend/test/user-identity-check.e2e-spec.ts`:
  - insertar con SQL un usuario con `isGuest = false` y `email` nulo falla por
    `User_identity_check`;
  - un invitado con `googleId`, `email` y `name` nulos se inserta bien.
- [X] T005 [P] [US1] Crear `apps/backend/src/auth/guest-limiter.spec.ts`, con reloj falso:
  - 30 creaciones por dirección en una hora pasan y la 31 no;
  - la ventana se desliza;
  - direcciones distintas no se afectan;
  - las entradas viejas se limpian.
- [X] T006 [P] [US1] En `apps/backend/src/auth/auth.service.spec.ts`:
  - `createGuest` crea `isGuest` sin datos personales;
  - `touchGuest` solo escribe si pasó más de 1 h y solo para invitados;
  - `deleteGuest` rechaza una cuenta de Google;
  - `toAuthUser` de un invitado da `isGuest: true`, con `email` y `name` en
    `null`;
  - `issueSession` de un invitado expira en `GUEST_SESSION_DAYS`.
- [X] T007 [P] [US1] En `apps/backend/src/auth/auth.controller.spec.ts`:
  - `POST /auth/guest` responde `201`, `200` o `429`;
  - `DELETE /auth/guest` borra y limpia la cookie;
  - `me` vuelve a poner la cookie solo cuando `touchGuest` dice que renovó.
- [X] T008 [P] [US3] Tests unitarios:
  - en `apps/backend/src/scraper/guards/scraper-admin.guard.spec.ts`, una sesión
    con `email: null` da `403`;
  - crear `apps/backend/src/guests/guest-cleanup.service.spec.ts`: el corte es
    `now − GUEST_SESSION_DAYS`, solo borra `isGuest` y registra el número sin
    ids.

### Implementation

- [X] T009 [US1] Esquema y migración ([data-model.md](./data-model.md)):
  - En `apps/backend/prisma/schema.prisma`: `User.googleId String? @unique`,
    `email String? @unique`, `name String?`,
    `isGuest Boolean @default(false)`, `lastSeenAt DateTime @default(now())` y
    `@@index([isGuest, lastSeenAt])`.
  - Generar `prisma/migrations/<timestamp>_guest_users/migration.sql` con
    `npm run db:migrate --workspace=backend -- --name guest_users --create-only`.
  - Agregarle a mano el `CHECK` `User_identity_check`, con un comentario de por
    qué es SQL manual.
  - Aplicar la migración y correr `db:format`, `db:validate` y `prisma
    generate`.
  - Actualizar `docs/database.md` en el mismo cambio.
- [X] T010 [US1] Contratos en `packages/shared/src/`:
  - en `auth.ts`: `AuthUser.isGuest: boolean`, `email: string | null`,
    `name: string | null` y `AuthRedirectResult = 'oauth_failed' | 'merged'`;
  - nuevo `guests.ts` con `GuestCleanupResponse { deleted: number }`;
  - exportar en `index.ts` y correr `npm run build:shared`.
- [X] T011 [US1] Configuración del invitado:
  - en `apps/backend/src/auth/auth.config.ts`: `guestSessionDays`
    (`GUEST_SESSION_DAYS`, 15), `guestLimitPerHour` (`GUEST_LIMIT_PER_HOUR`,
    30) y `guestDebugIp` (`GUEST_DEBUG_IP`);
  - documentar las tres y `TRUST_PROXY` en `apps/backend/.env.example`.
- [X] T012 [US1] Crear `apps/backend/src/auth/guest-limiter.ts`:
  - clase inyectable, una por proceso, con `tryAcquire(address, now)`;
  - ventana deslizante de 1 h con el límite configurado;
  - guarda solo marcas de tiempo por dirección y poda en cada llamada;
  - registrarla en `auth.module.ts`.

  Hace pasar T005.
- [X] T013 [US1] En `apps/backend/src/auth/auth.service.ts`:
  - `toAuthUser` con `isGuest` y los campos nulos;
  - `issueSession(user)` usa `expiresIn` de `GUEST_SESSION_DAYS` si es
    invitado;
  - `createGuest()`;
  - `touchGuest(userId, now)`, que devuelve si renovó;
  - `deleteGuest(userId)`, que lanza si no es invitado;
  - `validateGoogleUser` ajusta los tipos por los campos nulos.

  Hace pasar T006.
- [X] T014 [US1] En `apps/backend/src/auth/auth.controller.ts`:
  - `POST /auth/guest`: reutiliza una sesión válida con `200`; si no, pasa por
    el limitador con `req.ip` (`429` con el mensaje) y crea el invitado con la
    cookie y `201`;
  - `DELETE /auth/guest` con `JwtAuthGuard`: `403` si no es invitado; si no,
    borra y limpia la cookie con `204`;
  - en `me`, si es invitado y `touchGuest` renovó, emite la cookie nueva y la
    nueva `expiresAt`;
  - con `guestDebugIp`, registra la dirección enmascarada a sus dos primeros
    octetos.

  Hace pasar T001, T002 y T007.
- [X] T015 [US1] En `apps/backend/src/app.setup.ts`, aplicar
  `app.set('trust proxy', …)` desde `TRUST_PROXY` (número de saltos) cuando esté
  definida. Sin test propio: se comprobará con `GUEST_DEBUG_IP` en producción (T048).
- [X] T016 [US3] Crear el módulo `apps/backend/src/guests/`:
  - `guest-cleanup.service.ts`: `deleteInactive(now)` con un `deleteMany`, más
    `@Cron(CronExpression.EVERY_DAY_AT_4AM)`;
  - `guests.controller.ts`: `POST /guests/cleanup` con `ScraperAccessGuard` y
    respuesta `GuestCleanupResponse`;
  - `guests.module.ts`;
  - exportar desde `ScraperModule` lo que la guardia necesita y registrar
    `GuestsModule` en `app.module.ts`.

  Hace pasar T003 y T008.
- [X] T017 [US4] En `apps/backend/src/scraper/guards/scraper-admin.guard.ts`,
  comprobar que un `email` nulo nunca coincide; cambiarlo solo si hace falta.
- [X] T018 [US1] Ajustar el resto del backend y los fixtures a los campos nulos:
  - `apps/backend/test/fixtures/auth.fixture.ts` con `isGuest: false`;
  - los specs que construyen `AuthUser`;
  - cualquier uso de `user.email` o `user.name` que suponga texto.
- [X] T019 [US1] Ajustes mínimos en el frontend para que compile con el contrato
  nuevo, sin pantalla nueva:
  - en `components/TopBar.tsx`, las iniciales toleran `name` nulo y el correo
    nulo no se muestra;
  - los fixtures de los tests reciben `isGuest: false`.
- [X] T020 [US3] En `.github/workflows/refresh-catalog.yml`, agregar el paso
  «Delete inactive guests»:
  - va entre «Wake the server» y «Refresh every career»;
  - hace `POST ${APP_URL}/api/guests/cleanup` con el mismo archivo de cabecera
    de la clave;
  - escribe «Invitados borrados: N» en el resumen;
  - lleva `continue-on-error: true` para no frenar el refresh.
- [X] T021 [P] [US1] Documentar en `docs/auth.md`:
  - la sesión de invitado, sus endpoints y la renovación;
  - el límite por dirección y `TRUST_PROXY`;
  - la limpieza.

### Checks del PR A

- [X] T022 En backend: `db:validate`, `db:status` limpio, `lint:check`, test,
  test:e2e y build. En frontend: lint, test y build. Abrir el PR A.

**Checkpoint**: un invitado vive, se renueva y se borra desde la API. Ninguna
pantalla lo ofrece todavía.

---

## Phase 2: PR B: conservar los datos al entrar con Google (US2, P1)

**Goal**: al entrar con Google desde una sesión de invitado, una cuenta nueva
se queda con el invitado y una cuenta existente recibe sus datos, todo o nada
(FR-010…FR-014).

**Independent Test**: quickstart §5 y los e2e de T023.

### Tests (escribir primero; deben fallar)

- [X] T023 [P] [US2] Crear `apps/backend/test/guest-claim.e2e-spec.ts`, que llama a `AuthService.signInWithGoogle` ([contracts/google-claim.md](./contracts/google-claim.md)):
  - **Conversión**: invitado con carrera, avance, materias, exclusiones, rango y
    2 horarios, con un perfil de Google nuevo → el mismo `id` con `googleId`,
    `email` y `name`, `isGuest = false` y todas las filas intactas;
    `merged = false`.
  - **Fusión**: invitado con datos en dos carreras y una cuenta existente con
    datos que se traslapan, con carrera y rango → unión sin duplicados de
    aprobadas, elegidas y exclusiones; todos los horarios de ambos; carrera y
    rango de la cuenta sin cambio; el invitado borrado; `merged = true`.
  - **Cuenta existente sin carrera ni rango**: toma los del invitado.
  - **Correo de otra identidad de Google**: `EmailConflictError` y nada cambia.
  - **Falla forzada a mitad de la fusión** (un espía que lanza en
    `savedSchedule.updateMany` dentro de la transacción): nada cambia y el token
    del invitado sigue valiendo.
- [X] T024 [P] [US2] En `apps/backend/src/auth/strategies/google.strategy.spec.ts`, con `passReqToCallback`:
  - una cookie de invitado pasa su `id`;
  - una cookie de Google o una inválida pasan `null`;
  - `EmailConflictError` y un perfil incompleto siguen dando `false`.
- [X] T025 [P] [US2] En `apps/backend/src/auth/auth.controller.spec.ts`:
  - el callback redirige a `/?auth=merged` cuando hubo fusión y a `/` cuando no;
  - sin usuario, redirige a `/?auth=oauth_failed` sin tocar `cg_session`.

### Implementation

- [X] T026 [US2] En `apps/backend/src/auth/auth.service.ts`, crear
  `signInWithGoogle(profile, guestId)`, que devuelve `{ user, merged }`:
  - valida el perfil y las reglas de correo de hoy;
  - corre en una transacción interactiva de Prisma;
  - aplica los casos de [google-claim.md](./contracts/google-claim.md), con
    `mergeGuestInto(tx, guestId, targetId)` según research R6;
  - `validateGoogleUser` queda como `signInWithGoogle(profile, null)`.

  Hace pasar T023.
- [X] T027 [US2] En `apps/backend/src/auth/strategies/google.strategy.ts`:
  - `passReqToCallback: true`;
  - leer la sesión con `extractSessionToken` y `AuthService.resolveSession`, y
    pasar el `id` solo si `isGuest`;
  - devolver `{ user, merged }` en `request.user`.

  Hace pasar T024.
- [X] T028 [US2] En `apps/backend/src/auth/auth.controller.ts`, el callback
  emite la sesión de Google del usuario resultante y redirige con
  `?auth=merged` si hubo fusión. Hace pasar T025.
- [X] T029 [P] [US2] Documentar en `docs/auth.md` la conversión, la fusión, sus
  reglas y `?auth=merged`.

### Checks del PR B

- [X] T030 En backend: lint:check, test, test:e2e y build. Abrir el PR B.

**Checkpoint**: entrar con Google desde un invitado conserva el 100 % de los datos
de ambos lados (SC-002).

---

## Phase 3: PR C: las pantallas del invitado (US1, US2, US4)

**Goal**: el invitado entra desde la pantalla de inicio de sesión, ve el aviso y
su menú, puede salir borrando todo y ve el aviso de fusión, todo como los
mockups aprobados (FR-001, FR-007, FR-008, FR-008a, FR-012, FR-015, FR-021).

**Independent Test**: quickstart §6.

### Tests (escribir primero; deben fallar)

- [X] T031 [P] [US1] En `apps/frontend/src/pages/LoginPage.test.tsx`:
  - «Continuar como invitado» es un botón secundario bajo «Iniciar sesión con
    Google»;
  - al tocarlo hace `POST /auth/guest` y deja la sesión cargada;
  - mientras espera está desactivado;
  - un `429` muestra la alerta con el mensaje del contrato;
  - no hay ningún texto con «15 días» ni «perder».
- [X] T032 [P] [US1] Crear `apps/frontend/src/components/GuestNotice.test.tsx`:
  - el texto del contrato;
  - «Entrar con Google» apunta a `buildLoginUrl()`;
  - «Cerrar aviso» lo oculta;
  - `AppLayout` lo muestra solo a invitados, sigue oculto al cambiar de pestaña
    y vuelve al montar de nuevo.
- [X] T033 [P] [US1] En `apps/frontend/src/components/TopBar.test.tsx`, el menú de un invitado:
  - botón «Cuenta de invitado» con ícono, sin iniciales;
  - «Invitado» y «Sin cuenta de Google»;
  - la sección «Carrera»;
  - «Entrar con Google» y «Salir del modo invitado», sin «Cerrar sesión»;
  - también sin `StudentDataContext` (pantalla de elegir carrera).
- [X] T034 [P] [US4] Crear `apps/frontend/src/components/LeaveGuestDialog.test.tsx`:
  - el título y el texto del contrato;
  - «Cancelar» y Escape cierran sin llamar a la API;
  - «Borrar y salir» hace `DELETE /auth/guest` y deja la sesión anónima;
  - un error deja la ventana abierta con una alerta;
  - «Entrar con Google» apunta a `buildLoginUrl()`;
  - ventana desde 640 px y hoja inferior debajo.
- [X] T035 [P] [US2] En `apps/frontend/src/auth/SessionRoot.test.tsx`,
  `?auth=merged` muestra «Agregamos lo que hiciste como invitado a tu cuenta.» y
  quita el parámetro de la dirección.
- [X] T036 [P] [US1] Crear o ampliar `apps/frontend/src/pages/PrivacyPage.test.tsx`:
  - la sección «Modo invitado» dice qué se guarda, que se liga al navegador,
    que se borra al salir o tras 15 días sin uso, y qué pasa al entrar con
    Google.

### Implementation

- [X] T037 [US1] En `apps/frontend/src/auth/auth-context.ts` y `AuthProvider.tsx`:
  - `startGuest()`: `POST /auth/guest` y luego fija `user`; lanza `ApiError` con
    el `status`;
  - `leaveGuest()`: `DELETE /auth/guest` y luego deja la sesión anónima.
- [X] T038 [US1] En `apps/frontend/src/pages/LoginPage.tsx` + `.css`: el botón
  «Continuar como invitado» y la alerta de `429`. Comparar con
  `01-entrada-escritorio-claro.png`, `02-entrada-celular-oscuro.png` y
  `03-limite-celular-claro.png`. Hace pasar T031.
- [X] T039 [US1] Crear `apps/frontend/src/components/GuestNotice.tsx` + `.css` y
  mostrarlo en `AppLayout.tsx` arriba del contenido de la hoja. El estado de
  cerrado vive en `AppLayout` y vuelve con cada carga. Comparar con
  `04-aviso-inicio-escritorio-claro.png` y `05-aviso-celular-claro.png`. Hace
  pasar T032.
- [X] T040 [US1] En `apps/frontend/src/components/TopBar.tsx` + `.css`, el menú
  del invitado. «Salir del modo invitado» abre `LeaveGuestDialog`. Comparar con
  `06-menu-invitado-escritorio-oscuro.png`. Hace pasar T033.
- [X] T041 [US4] Crear `apps/frontend/src/components/LeaveGuestDialog.tsx` +
  `.css` sobre `BottomSheet` (con `modal` desde 640 px). Comparar con
  `07-salir-ventana-claro.png`. Hace pasar T034.
- [X] T042 [US2] En `apps/frontend/src/auth/SessionRoot.tsx`, leer
  `?auth=merged`, mostrar el aviso con `showToast` y quitar el parámetro con
  `replace`. Comparar con `08-fusion-aviso-escritorio-claro.png`. Hace pasar
  T035.
- [X] T043 [P] [US1] En `apps/frontend/src/pages/PrivacyPage.tsx`, agregar la
  sección «Modo invitado». Hace pasar T036.
- [X] T044 [US1] Verificación visual con Playwright contra los PNG 01–08, en
  claro y oscuro, a 1280 y 390 px, con la API local. Probar también el recorrido
  de quickstart §6, incluida la fusión con un cliente de Google local si está
  configurado.

### Checks del PR C

- [X] T045 En frontend: lint, test y build. Buscar «15 días» y «perder» en
  `apps/frontend/src`: solo deben aparecer en `PrivacyPage` y
  `LeaveGuestDialog` (FR-008a). Abrir el PR C.

**Checkpoint**: un visitante entra como invitado, usa la app, la conserva con
Google o sale borrando todo (SC-001, SC-002).

---

## Phase 4: PR D: documentación y cierre

- [X] T046 [P] Actualizar `CLAUDE.md`:
  - en `auth/`, los invitados: `POST` y `DELETE /auth/guest`, la renovación en
    `me`, el límite y la conversión o fusión en el callback;
  - el módulo `guests/` y su limpieza;
  - en el frontend, la entrada como invitado, `GuestNotice`, el menú del
    invitado, `LeaveGuestDialog` y el aviso de fusión.
- [X] T047 [P] Actualizar `README.md` (se puede probar sin cuenta) y
  `docs/deployment.md`:
  - `TRUST_PROXY`, `GUEST_SESSION_DAYS` y `GUEST_LIMIT_PER_HOUR` en la tabla de
    Render;
  - el paso de limpieza en el workflow.
- [ ] T048 Paso del responsable en producción, quickstart §4:
  - fijar `TRUST_PROXY` (4) y `GUEST_LIMIT_PER_HOUR` (100) en Render con ayuda de
    `GUEST_DEBUG_IP` y apagarlo después (hecho el 2027-01-01);
  - pendiente: confirmar «Invitados borrados: N» en el resumen del workflow.
- [X] T049 Abrir el PR D. Cambiar la fila GU-01 de `specs/README.md` a «In
  progress» cuando empiece el PR A, y a «Done» después de T050.
- [ ] T050 Validar quickstart §7 una semana después del PR C:
  - ningún invitado con más de 16 días sin uso (SC-003);
  - ningún invitado con nombre o correo (SC-007);
  - el tamaño de los invitados en Neon (SC-006).
- [ ] T051 Marcar GU-01 como Done en `specs/README.md` y todas las tareas
  verificadas `[X]` en este archivo. Actualizar la memoria `career-guest-phase`.

---

## Dependencies & Execution Order

- **Fase 1 (PR A)** no depende de nada. Se despliega sola: ninguna pantalla
  ofrece el modo invitado.
- **Fase 2 (PR B)** depende de PR A (campos nulos, `isGuest`, `resolveSession`).
- **Fase 3 (PR C)** depende de PR A y PR B en producción, para que «Entrar con
  Google» conserve los datos desde el primer día.
- **Fase 4** necesita PR C. T048 necesita PR A desplegado. T050 necesita una
  semana desde PR C.

### Within each PR

- Los tests de cada fase se escriben antes y deben fallar.
- PR A:
  - T009 (migración) va antes de T013 y de todos los e2e.
  - T010 (contratos) va antes de T013, T014, T016, T018 y T019.
  - T011 va antes de T012 y T013.
  - T012 y T013 van antes de T014.
  - T016 va antes de T020.
- PR B: T026 va antes de T027, que va antes de T028.
- PR C:
  - T037 va antes de T038, T040 y T041.
  - T041 va antes de la parte de T040 que abre la ventana.
  - T044 va después de T038–T043.

## Parallel Example: PR A

```text
T001 guest-session e2e | T003 cleanup e2e | T004 CHECK e2e | T005 limiter spec | T006 service spec | T007 controller spec | T008 guard + cleanup specs
T012 limiter | T016 guests module | T021 docs/auth.md
```

## Parallel Example: PR C

```text
T031 LoginPage test | T032 GuestNotice test | T033 TopBar test | T034 LeaveGuestDialog test | T035 SessionRoot test | T036 PrivacyPage test
T039 GuestNotice | T043 PrivacyPage
```

## Implementation Strategy

1. **Primero la base (PR A)**: el invitado existe en el servidor, se renueva y se
   borra solo. Se despliega sin que nadie lo vea.
2. **Sin perder nada (PR B)**: antes de ofrecerlo, entrar con Google ya conserva
   los datos, para que ningún invitado pierda lo que hizo.
3. **MVP visible (PR C)**: «Continuar como invitado», el aviso, el menú y salir
   (US1, US2, US4).
4. **Cierre (PR D)**: documentación, `TRUST_PROXY` en producción y la revisión de
   una semana.
