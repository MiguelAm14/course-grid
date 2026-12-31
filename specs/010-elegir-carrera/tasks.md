---
description: "Task list for CA-01: elegir carrera"
---

# Tasks: Elegir carrera

**Input**: Design documents from `/specs/010-elegir-carrera/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: se incluyen porque la constitución (Principio V) pide cubrir los
requisitos funcionales. Los tests de cada PR se escriben antes de la
implementación y deben fallar primero.

**Organización**: las fases siguen el orden de entrega del plan, en PRs
medianos:

1. **PR A** (`feat/all-careers-refresh`): las 11 carreras con cuidado, que es la
   US2 (fase 1). Le sigue el refresh forzado en producción (fase 2).
2. **PR B** (`feat/account-career`): la carrera de la cuenta en el backend. Es la
   base de US1 y US3 (fase 3).
3. **PR C** (`feat/choose-career`): elegir la carrera en el frontend, US1
   (fase 4). Se construye sobre la rama de PR B.
4. **PR D** (`feat/change-career`): cambiar de carrera en el frontend, US3
   (fase 5).
5. **PR E** (`docs/career-selection`): documentación y cierre (fase 6).

PR B se mergea solo cuando PR C esté listo, y PR C justo después (research R8).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo: distintos archivos, sin dependencias pendientes.
- **[Story]**: historia de la spec:
  - US1: elegir mi carrera al entrar;
  - US2: la oferta de las 11 se mantiene al día con cuidado;
  - US3: cambiar de carrera sin perder nada.

## Path Conventions

- Backend: `apps/backend/src/`, `apps/backend/test/`. Los imports relativos
  terminan en `.js`.
- Contratos: `packages/shared/src/`. Después de cambiarlos, ejecutar
  `npm run build:shared`.
- Frontend: `apps/frontend/src/`. Cada componente lleva su `.css` con prefijo
  `cg-`. Usa `import type`.
- Mockups aprobados (PNG): carpeta de memoria
  `C:\Users\migue\.claude\projects\d--dev-course-grid\memory\mockups\010-elegir-carrera\`.
  Leer el PNG antes de construir cada pantalla.
- Mientras corre el servidor de desarrollo del backend, no usar
  `npm run build --workspace=backend`. Usar
  `npx tsc -p tsconfig.build.json --noEmit` desde `apps/backend`.

---

## Phase 1: PR A: las 11 carreras, con cuidado (US2, P1) 🎯

**Goal**: el refresh lee la lista de carreras de la página que ya descarga, cubre
todas las carreras conocidas y nunca manda dos peticiones al portal con menos de
20 s entre ellas. Ante una señal de bloqueo se detiene (FR-001…FR-010).

**Independent Test**: quickstart §2. Forzar tres carreras seguidas: el log
muestra peticiones separadas por 30 ± 10 s. Un 403 simulado en la segunda deja la
tercera sin pedir y registra `PORTAL_BLOCKED`.

### Tests (escribir primero; deben fallar)

- [ ] T001 [P] [US2] En `apps/backend/src/scraper/horarios-html.parser.spec.ts`, probar `parsePlanOptions(html)`:
  - Agregar a `PORTAL_PAGE_HTML` un `<select id="plan">` con una opción vacía y las 11 carreras de la tabla de la spec (claves `3 6 9 Z a 1 2 4 8 5 7`, nombres en mayúsculas sin acentos).
  - Devuelve 11 `{ code, name }` en el orden de la página, con los nombres recortados.
  - Conserva `a` en minúscula, ignora la opción vacía y deja solo la primera de dos claves repetidas.
  - Devuelve `[]` si no hay `select#plan` (contrato [scraper-refresh.md](./contracts/scraper-refresh.md), «Parser»).
- [ ] T002 [P] [US2] Crear `apps/backend/src/scraper/portal-pacer.spec.ts` con reloj, `sleep` y `random` falsos:
  - La primera petición no espera.
  - La segunda espera hasta `fin de la anterior + gap`, con `gap` entre `30 − 10` y `30 + 10` s según `random`.
  - Dos llamadas simultáneas nunca se ejecutan a la vez.
  - Un error de la función no rompe la cadena.
  - Tras un `PORTAL_BLOCKED`, cualquier llamada durante 6 h lanza `PORTAL_BLOCKED` sin invocar la función. Pasadas las 6 h vuelve a invocarla (research R3, R5).
- [ ] T003 [P] [US2] En `apps/backend/src/scraper/portal.client.spec.ts`, probar la detección de bloqueo:
  - Lanzan `ScrapeError` `PORTAL_BLOCKED` con **un solo** intento:
    - 403;
    - 429;
    - 200 con `cf-chl` en el cuerpo y sin `#tablaHorarios`;
    - 503 con `challenge-platform`.
  - Un 500 sin página de verificación se sigue reintentando como hoy.
  - Cada intento pasa por el pacer (tabla del contrato [scraper-refresh.md](./contracts/scraper-refresh.md)).
- [ ] T004 [P] [US2] En `apps/backend/src/scraper/scrape-error.spec.ts`, probar `PORTAL_BLOCKED`:
  - `classifyScrapeError` lo conserva.
  - `toHttpException` da **503** (`ServiceUnavailableException`), y `PORTAL_UNAVAILABLE` sigue en 502.
  - `formatErrorMessage`/`parseErrorMessage` hacen el viaje de ida y vuelta con el código nuevo.
- [ ] T005 [P] [US2] En `apps/backend/src/scraper/scraper-refresh.service.spec.ts`, probar:
  - Tras leer la página se llama a `persistence.upsertPlanNames` con la lista del parser, también cuando la página no trae grupos de esa carrera (`EMPTY_RESULT`).
  - Un `PORTAL_BLOCKED` del scraper deja la corrida `FAILED` con ese código.
  - Un acierto de caché no llama al scraper.
- [ ] T006 [P] [US2] En `apps/backend/src/scraper/scrape-scheduler.service.spec.ts`, probar el recorrido:
  - Refresca solo las carreras vencidas, una por una, en orden de clave.
  - Después de cada refresco vuelve a leer `academicPlan.findMany` e incluye las carreras nuevas vencidas en la misma corrida.
  - Al primer `PORTAL_BLOCKED` se detiene: no llama a las restantes y registra en el log cuáles quedaron sin intentar.
  - Con `refreshEnabled=false` no hace nada.
- [ ] T007 [P] [US2] En `apps/backend/test/scraper-refresh.e2e-spec.ts` (y `test/fixtures/portal.fixture.ts`, que gana el `<select id="plan">` de las 11):
  - Tras refrescar el plan 1 con el doble del portal, `GET /api/catalog/plans` lista 11 carreras con su nombre, y las 10 sin refrescar tienen `activeOfferings: 0`.
  - Un doble que lanza `PORTAL_BLOCKED` hace que `POST /api/scraper/refresh` responda **503**, y `GET /api/scraper/status?plan=` muestre `errorCode: 'PORTAL_BLOCKED'`.
  - Un segundo refresco que renombra una carrera actualiza `name` sin crear otra.

### Implementation

- [ ] T008 [US2] Agregar `'PORTAL_BLOCKED'` a `ScrapeErrorCode` en `packages/shared/src/catalog.ts`, con un comentario: 403, 429 o página de verificación, nunca se reintenta. Ejecutar `npm run build:shared`.
- [ ] T009 [US2] Configuración del pacer:
  - En `apps/backend/src/scraper/scraper.config.ts`, agregar `portalGapSeconds` (`SCRAPER_PORTAL_GAP_SECONDS`, por defecto 30) y `portalJitterSeconds` (`SCRAPER_PORTAL_JITTER_SECONDS`, por defecto 10). Validar que `jitter < gap` y que ambos son ≥ 0; si no, usar los valores por defecto y registrar un aviso.
  - En `apps/backend/src/scraper/constants.ts`, agregar `PORTAL_BLOCK_WINDOW_MS = 6 * 60 * 60 * 1000`.
  - Documentar ambas variables en `apps/backend/.env.example`, con la nota «en local se pueden bajar; en producción no se definen».
- [ ] T010 [US2] Crear `apps/backend/src/scraper/portal-pacer.ts`, un `@Injectable()` singleton:
  - `run<T>(fn: () => Promise<T>): Promise<T>` encadena las llamadas en una promesa, así que nunca corren dos a la vez.
  - Espera `gap + uniform(−jitter, +jitter)`, sorteado en cada llamada y medido desde que **terminó** la anterior.
  - Si la llamada lanza `PORTAL_BLOCKED`, guarda `blockedUntil = now + PORTAL_BLOCK_WINDOW_MS`. Mientras dure, lanza `ScrapeError('PORTAL_BLOCKED', 'El portal bloqueó las peticiones; se reintenta después de <hora>.')` sin llamar a `fn`.
  - Recibe reloj, `sleep` y `random` inyectables, y registrarlo en `scraper.module.ts`. Hace pasar T002.
- [ ] T011 [US2] En `apps/backend/src/scraper/portal.client.ts`:
  - Envolver cada intento de `getHtml` en `pacer.run`.
  - Detectar el bloqueo (403, 429, o un cuerpo con `cf-chl`, `challenge-platform`, `cf_chl_opt` o `<title>Just a moment...` sin `tablaHorarios`, en respuestas 2xx o de error) y lanzar `ScrapeError('PORTAL_BLOCKED', …)`.
  - Pasar a `withRetry` un `shouldRetry` que excluya `PORTAL_BLOCKED` y los 403/429.
  - Hace pasar T003.
- [ ] T012 [P] [US2] Agregar `parsePlanOptions(html): PortalPlanOption[]` a `apps/backend/src/scraper/horarios-html.parser.ts`, con `PortalPlanOption` como interfaz local del backend: lee `select#plan option[value]` según el contrato. Hace pasar T001.
- [ ] T013 [US2] En `apps/backend/src/scraper/horarios-scraper.service.ts`, reemplazar `fetchOfferings` por `fetchPage(planCode): Promise<{ offerings: CourseOffering[]; plans: PortalPlanOption[] }>`: una sola descarga que se parsea dos veces. Actualizar los usos y su spec.
- [ ] T014 [US2] Agregar `upsertPlanNames(plans)` a `apps/backend/src/scraper/catalog-persistence.service.ts`:
  - Crea las carreras nuevas con su nombre y actualiza `name` solo si cambió.
  - Nunca borra ni toca las carreras que no vienen en la lista (FR-003).
  - Corre en su propia transacción corta, separada de la de la oferta (research R2).
- [ ] T015 [US2] En `apps/backend/src/scraper/scraper-refresh.service.ts` y `scrape-error.ts`:
  - Guardar la lista con `upsertPlanNames` justo después de `fetchPage`, antes de validar si hay grupos.
  - Agregar `PORTAL_BLOCKED` a `KNOWN_CODES` y mapearlo a 503 en `toHttpException`.
  - Hace pasar T004 y T005.
- [ ] T016 [US2] En `apps/backend/src/scraper/scrape-scheduler.service.ts`, cambiar `refreshStalePlans` por un recorrido:
  - Repite: leer las carreras y su último éxito, tomar la primera vencida que no se haya intentado en esta corrida, refrescarla con `SCHEDULED`.
  - Termina cuando no quedan vencidas sin intentar.
  - Ante `PORTAL_BLOCKED`, sale del ciclo y registra en el log las claves sin intentar.
  - Devuelve cuántas refrescó. Hace pasar T006.
- [ ] T017 [US2] Reescribir el paso de refresco de `.github/workflows/refresh-catalog.yml` según [refresh-workflow.md](./contracts/refresh-workflow.md):
  - Quitar el input `plans` y `vars.SCRAPER_PLANS`, y actualizar el comentario de cabecera.
  - Subir `timeout-minutes` a 25.
  - Hacer el ciclo «leer `GET /api/catalog/plans` → primera clave no intentada → `POST /api/scraper/refresh`», hasta que no quede ninguna o llegue un 503.
  - Escribir en el resumen una línea por carrera: «actualizada (N grupos)», «vigente, no hacía falta», «portal bloqueado (HTTP 503)», «falló (HTTP code) mensaje» o «no intentada por el bloqueo».
  - Terminar en rojo si hubo fallos o bloqueo.
  - La llave sigue yendo solo en el archivo de cabecera. Revisar el YAML con `actionlint` si está disponible, o a mano.
- [ ] T018 [P] [US2] Actualizar `docs/web-scraper.md`:
  - la lista de carreras sale del `<select id="plan">`;
  - el pacer (30 ± 10 s, variables, por qué);
  - `PORTAL_BLOCKED` y la ventana de 6 h;
  - el recorrido de todas las carreras en el cron y en el workflow;
  - ya no existe `SCRAPER_PLANS`.

### Checks del PR A

- [ ] T019 [US2] En backend: `lint:check`, unit, e2e y build. Abrir el PR A con la tabla de verificación de la plantilla.

**Checkpoint**: PR A mergeado y desplegado. El frontend actual sigue igual, con el
plan 1.

---

## Phase 2: Paso manual del responsable: la oferta de las 11 (US2)

- [ ] T020 [US2] Con PR A desplegado, seguir quickstart §3:
  1. Correr «Refresh catalog» a mano con `force` encendido.
  2. Comprobar en el resumen que las 11 carreras quedan «actualizada», en unos 6–8 minutos.
  3. Comprobar con `GET /api/catalog/plans` en producción que las 11 tienen `activeOfferings > 0`.
  4. Borrar la variable `SCRAPER_PLANS` del repositorio.

  Si aparece «portal bloqueado», detener la fase y consultar al responsable.

**Checkpoint**: las 11 carreras tienen oferta en producción.

---

## Phase 3: PR B: la carrera de la cuenta en el backend (base de US1 y US3)

**Goal**: cada cuenta guarda una carrera. Las cuentas existentes con datos del
plan 1 quedan con el plan 1. Todo lo del alumno usa esa carrera en el servidor y
nada se borra al cambiarla (FR-011, FR-014, FR-016…FR-019).

**Independent Test**: quickstart §4.5 y los e2e de esta fase.
- Una cuenta con datos en dos carreras cambia con `PUT /api/account/plan` y solo
  ve los datos de la carrera actual.
- Al regresar, todo sigue igual.
- Sin carrera, los endpoints del alumno responden 409.

### Tests (escribir primero; deben fallar)

- [ ] T021 [P] [US1] Crear `apps/backend/test/user-plan-backfill.e2e-spec.ts`. Siembra:
  - usuario con aprobadas del plan 1 y selecciones del plan `a`;
  - usuario solo con una exclusión del plan `a`;
  - usuario con un horario guardado del plan `Z` y aprobadas del plan `a`;
  - usuario solo con rango de horas;
  - usuario sin datos.

  Ejecuta el bloque marcado `-- FR-019 backfill` del `migration.sql` de la migración `…_user_plan`, leído del archivo, y espera `1`, `a`, `NULL`, `NULL`, `NULL` (data-model, «Migration»).
- [ ] T022 [P] [US1] Crear `apps/backend/test/account.e2e-spec.ts` (contrato [account-plan.md](./contracts/account-plan.md)):
  - `PUT /api/account/plan` responde:
    - 200 `{ plan }` y es idempotente;
    - 400 sin `plan`, con cadena vacía o con más de 10 caracteres;
    - 401 sin sesión;
    - 404 con una clave desconocida;
    - `A` ≠ `a`.
  - Después, `GET /api/auth/me` devuelve `user.plan` con la clave nueva.
  - Una cuenta nueva devuelve `plan: null`.
- [ ] T023 [P] [US3] Crear `apps/backend/test/career-scope.e2e-spec.ts` (contrato [student-scope.md](./contracts/student-scope.md)). Con dos carreras, cada una con materias y grupos, y un usuario con aprobadas, selecciones, una exclusión y un horario guardado en cada carrera:
  - Con la carrera X, estos endpoints solo muestran lo de X:
    - `GET /progress/subjects` (con y sin `?plan=Y`, que se ignora);
    - `GET /preferences`;
    - `POST /schedules/generate`;
    - `GET /saved-schedules`.
  - Las escrituras con una materia o grupo de Y responden 404.
  - Al cambiar a Y y volver a X, todo sigue idéntico (SC-005).
  - El rango de horas es el mismo en ambas (FR-018).
  - Sin carrera, cada endpoint del alumno responde 409 «Elige tu carrera primero.».
- [ ] T024 [P] [US1] Tests unitarios:
  - En `apps/backend/src/auth/auth.service.spec.ts`, `toAuthUser` incluye `plan` (clave o `null`) y `resolveSession` carga la carrera.
  - En `apps/backend/src/catalog/catalog.service.spec.ts`, `listPlans` ordena por `name` ascendente, con las carreras sin nombre al final y desempate por `code`.
- [ ] T025 [P] [US1] Crear `apps/backend/src/common/student-plan.spec.ts`: `requirePlan(user)` devuelve la clave, o lanza `ConflictException('Elige tu carrera primero.')` si `user.plan` es `null`.

### Implementation

- [ ] T026 [US1] En `apps/backend/prisma/schema.prisma`, agregar a `User` el campo `planId String? @db.Uuid`, la relación `plan AcademicPlan? @relation(fields: [planId], references: [id], onDelete: SetNull)` y `@@index([planId])`. Agregar `users User[]` en `AcademicPlan`.
  - Generar la migración `…_user_plan` con `npm run db:migrate --workspace=backend -- --create-only --name user_plan`.
  - Agregarle al final el bloque `-- FR-019 backfill`: un `UPDATE "User"` que toma el plan con `code = '1'` si está entre las carreras de los datos del usuario, si no la única carrera distinta, y si no deja `NULL`. Las carreras salen de la unión de `ApprovedSubject`, `SubjectSelection`, `ProfessorExclusion` y `SavedScheduleItem → CourseOffering`, todas vía `Subject.planId` (research R9).
  - Aplicarla y correr `db:validate`. Hace pasar T021.
- [ ] T027 [P] [US1] Actualizar `docs/database.md`: el campo `User.planId`, la relación, el backfill de FR-019, y que los datos del alumno quedan separados por carrera a través de la materia, sin columna propia.
- [ ] T028 [US1] Contratos compartidos y build:
  - En `packages/shared/src/auth.ts`, agregar `plan: string | null` a `AuthUser`, con un comentario.
  - Crear `packages/shared/src/account.ts` con `AccountPlanRequest { plan: string }` y `AccountPlanResponse { plan: string }`, y exportarlo en `index.ts`.
  - Ejecutar `npm run build:shared`.
- [ ] T029 [US1] En `apps/backend/src/auth/auth.service.ts`, hacer que `resolveSession` y el alta o login de Google carguen `include: { plan: { select: { code: true } } }`, y que `toAuthUser` devuelva `plan: user.plan?.code ?? null`. Ajustar los demás usos de `toAuthUser` y sus tipos. Hace pasar la parte de auth de T024.
- [ ] T030 [US1] Crear el módulo `apps/backend/src/account/` y registrarlo en `app.module.ts`:
  - `account.module.ts`;
  - `account.controller.ts`: `@Controller('account')`, `@UseGuards(JwtAuthGuard)`, `@Put('plan')`;
  - `account.service.ts`: busca el `AcademicPlan` por clave exacta, lanza `NotFoundException('El plan "<code>" no existe.')` y actualiza `User.planId`;
  - `dto/update-account-plan.dto.ts`: `@IsString() @IsNotEmpty() @MaxLength(10)`, con trim.

  Hace pasar T022.
- [ ] T031 [US1] Crear `apps/backend/src/common/student-plan.ts` con `requirePlan(user: AuthUser): string`. Hace pasar T025.
- [ ] T032 [US1] En `apps/backend/src/progress/` (controller y service):
  - `GET /progress/subjects` usa `requirePlan(user)` e ignora `?plan`. Deja `plan` opcional en el DTO de query.
  - `setApproval` busca la materia con `plan: { code }` y responde 404 si no es de la carrera.
  - Actualizar `test/progress.e2e-spec.ts` y el spec unitario para que el usuario de prueba tenga carrera.
- [ ] T033 [US1] En `apps/backend/src/preferences/` (controller y service):
  - `getPreferences(userId, planCode)` filtra selecciones y exclusiones con `subject: { plan: { code } }`, y el rango de horas no cambia.
  - `addSelection` y `addExclusion` validan que la materia sea de la carrera, o responden 404.
  - Los DELETE siguen idempotentes.
  - Actualizar `test/preferences.e2e-spec.ts` y el spec unitario.
- [ ] T034 [US1] En `apps/backend/src/schedules/schedules.service.ts` y su controller, pasar la carrera de `requirePlan(user)` a `preferences.getPreferences`. Actualizar `test/schedules.e2e-spec.ts` y los specs unitarios del servicio. El motor puro no cambia.
- [ ] T035 [US1] En `apps/backend/src/saved-schedules/` (controller y service):
  - `list` filtra con `items: { some: { offering: { subject: { plan: { code } } } } }`.
  - `create` verifica que cada grupo sea de la carrera, o responde 404 «Alguna de las secciones no existe.».
  - `rename` y `remove` no cambian.
  - Actualizar `test/saved-schedules.e2e-spec.ts`.

  Con T032–T034, hace pasar T023.
- [ ] T036 [P] [US1] En `apps/backend/src/catalog/catalog.service.ts`, `listPlans` ordena con `orderBy: [{ name: { sort: 'asc', nulls: 'last' } }, { code: 'asc' }]`. Hace pasar la parte de catálogo de T024 y el contrato [catalog-plans.md](./contracts/catalog-plans.md).
- [ ] T037 [P] [US1] Actualizar `docs/auth.md`: `AuthUser.plan`, `PUT /api/account/plan`, el 409 sin carrera, y que la carrera no va en el JWT.

### Checks del PR B

- [ ] T038 [US1] En backend: `db:validate`, `lint:check`, unit, e2e y build. En frontend: build, para comprobar que `AuthUser.plan` no rompe los tipos. Abrir el PR B **como borrador**, con la nota de que se mergea junto con PR C (research R8).

**Checkpoint**: PR B verde y en espera de PR C.

---

## Phase 4: PR C: elegir la carrera al entrar (US1, P1) 🎯 MVP

**Goal**: un alumno sin carrera ve «¿Qué carrera estudias?» antes de las
pestañas, elige y entra a su carrera. Inicio muestra la carrera, y una carrera
sin grupos muestra el aviso gris (FR-012, FR-013a, FR-014, FR-015).

**Independent Test**: quickstart §4.
- Una cuenta nueva elige Industrial y ve solo materias de Industrial.
- Al volver a entrar desde otro navegador ya no se le pregunta.
- Una cuenta con datos del plan 1 entra directo.

### Tests (escribir primero; deben fallar)

- [ ] T039 [P] [US1] Crear `apps/frontend/src/lib/plan-names.test.ts`:
  - `formatPlanName` convierte los 11 nombres del portal: «INGENIERIA EN SISTEMAS COMPUTACIONALES» → «Ingeniería en Sistemas Computacionales», «LICENCIATURA EN ADMINISTRACION» → «Licenciatura en Administración».
  - `shortPlanName` da Eléctrica, Electrónica, Energías Renovables, Gestión Empresarial, Semiconductores, Sistemas, Industrial, Mecánica, Mecatrónica, Química y Administración.
  - Una palabra desconocida solo gana mayúscula inicial.
  - Sin nombre, ambas devuelven «Carrera <clave>» (contrato [catalog-plans.md](./contracts/catalog-plans.md)).
- [ ] T040 [P] [US1] En `apps/frontend/src/auth/SessionRoot.test.tsx`:
  - Con `user.plan === null`, se ve «¿Qué carrera estudias?», las cuatro pestañas desactivadas y el menú de cuenta con «Cerrar sesión», y no se piden avance, preferencias ni guardados.
  - Con carrera, se ve la app como hoy.
- [ ] T041 [P] [US1] Crear `apps/frontend/src/pages/ChoosePlanPage.test.tsx`:
  - Lista las carreras en el orden recibido, con nombre formateado y «Clave X · N grupos» o «Sin grupos aún».
  - «Continuar» está desactivado hasta elegir. Al confirmar llama a `PUT /account/plan` y luego a `setUserPlan`.
  - Un error del API muestra un mensaje y deja reintentar.
  - Con lista vacía, explica que la oferta aún no se ha cargado.
  - Mientras carga, muestra `LoadingLine` «Cargando carreras…».
- [ ] T042 [P] [US1] En `apps/frontend/src/pages/HomePage.test.tsx`:
  - Arriba del título se ve el nombre de la carrera.
  - La línea de la oferta dice «Oferta de <nombre corto> actualizada el …».
  - Con `activeOfferings: 0` se ve «Aún no hay grupos cargados para <carrera>.» en el aviso informativo (rol `status`), no en el de error.
- [ ] T043 [P] [US1] En `apps/frontend/src/data/StudentDataProvider.test.tsx`:
  - La carrera sale de `user.plan` y no de `DEFAULT_PLAN_CODE`.
  - El provider expone `plans` y `currentPlan` (el `CatalogPlanSummary` de la carrera).
  - `/catalog/subjects` se pide con `?plan=<carrera>`.

### Implementation

- [ ] T044 [P] [US1] Crear `apps/frontend/src/lib/plan-names.ts` con `formatPlanName(name, code)` y `shortPlanName(name, code)`, según research R10:
  - diccionario de palabras con acento;
  - conectores en minúscula;
  - prefijos que se quitan;
  - excepciones de dos palabras.

  Hace pasar T039.
- [ ] T045 [US1] En `apps/frontend/src/auth/auth-context.ts` y `AuthProvider.tsx`, agregar `setUserPlan(plan: string): void`, que actualiza `user.plan` sin volver a pedir la sesión.
- [ ] T046 [P] [US1] Crear `apps/frontend/src/components/PlanOptions.tsx` + `PlanOptions.css`:
  - un `radiogroup` con nombre accesible;
  - cada opción muestra el nombre formateado y «Clave X · N grupos» o «Sin grupos aún»;
  - dos columnas desde 640 px y una en celular;
  - teclado con flechas;
  - props `plans`, `value`, `currentCode?` (muestra la insignia «Actual») y `onChange`.

  Comparar con `01-elegir-escritorio-claro.png`.
- [ ] T047 [US1] Crear `apps/frontend/src/pages/ChoosePlanPage.tsx` + `ChoosePlanPage.css`:
  - Título «¿Qué carrera estudias?» y lead «Así te mostramos solo tus materias y grupos. Puedes cambiarla después desde tu cuenta.».
  - `PlanOptions`.
  - «Continuar» desactivado hasta elegir, fijo abajo en celular (`02-elegir-celular-oscuro.png`).
  - Hace pasar T041.
- [ ] T048 [US1] Puerta de la carrera:
  - En `apps/frontend/src/components/FolderTabs.tsx` y `AppLayout.tsx`, agregar el modo `disabled`: las pestañas se ven apagadas, no son enlaces y llevan `aria-disabled`.
  - En `apps/frontend/src/auth/SessionRoot.tsx`, con sesión y `user.plan === null`, mostrar `AppLayout` desactivado con `ChoosePlanPage`, sin `StudentDataProvider`.

  Hace pasar T040.
- [ ] T049 [US1] En `apps/frontend/src/data/StudentDataProvider.tsx` y `student-data-context.ts`:
  - Tomar la carrera de `useAuth().user.plan`.
  - Pedir `/catalog/plans` y exponer `plans` y `currentPlan`.
  - Pedir `/progress/subjects` sin `?plan`.
  - Quitar `DEFAULT_PLAN_CODE` y `pickDefaultPlan` de `apps/frontend/src/lib/plans.ts`, y borrar el archivo si queda vacío.
  - Actualizar `PreferencesPage.tsx`, `ProgressPage.tsx` y `lib/subject-search.ts`, que usan la clave para `/catalog/subjects`.

  Hace pasar T043.
- [ ] T050 [P] [US1] Crear `apps/frontend/src/components/PlanEmptyNotice.tsx` + `PlanEmptyNotice.css`: aviso gris de fondo suave, `role="status"`, con el texto exacto «Aún no hay grupos cargados para <nombre formateado>.» (`06-sin-grupos-escritorio-claro.png`).
- [ ] T051 [US1] En `apps/frontend/src/pages/HomePage.tsx` + `.css`:
  - una línea superior en mayúsculas con el nombre formateado, arriba del `h1`;
  - `offerText` pasa a «Oferta de <nombre corto> actualizada el …»;
  - `PlanEmptyNotice` cuando `currentPlan.activeOfferings === 0`.

  Mostrar el mismo aviso en `ProgressPage`, `PreferencesPage` y `SchedulesPage` en lugar de su estado vacío. Comparar con `07-inicio-carrera-escritorio-claro.png` y `08-inicio-carrera-celular-claro.png`. Hace pasar T042.
- [ ] T052 [US1] Verificación visual con Playwright (memoria `ui-verification-playwright`): onboarding en escritorio claro y en celular oscuro, Inicio con carrera en escritorio y celular, y el aviso sin grupos. Comparar con los PNG 01, 02, 06, 07 y 08 y corregir las diferencias.

### Checks del PR C

- [ ] T053 [US1] En frontend: lint, test y build. En backend: nada cambia desde PR B. Abrir el PR C sobre la rama de PR B. Cuando ambos estén verdes, el responsable mergea PR B y enseguida PR C (research R8).

**Checkpoint**: en producción, una cuenta nueva elige carrera y una existente
entra directo a Sistemas (SC-001, SC-006).

---

## Phase 5: PR D: cambiar de carrera sin perder nada (US3, P2)

**Goal**: desde el menú de cuenta se ve la carrera y se cambia. Un aviso permite
deshacer y las pestañas se recargan con los datos de la nueva carrera (FR-013,
FR-013b, FR-016, FR-017).

**Independent Test**: quickstart §5.
1. Cambiar de Industrial a Mecatrónica: no aparece nada de Industrial.
2. Regresar: todo está como se dejó.
3. «Deshacer» dentro de 6 s regresa a la carrera anterior.

### Tests (escribir primero; deben fallar)

- [ ] T054 [P] [US3] Crear `apps/frontend/src/components/TopBar.test.tsx`. El menú de cuenta tiene:
  - la sección «Carrera» con el nombre formateado;
  - el botón «Cambiar carrera», que abre el diálogo;
  - «Cerrar sesión», que sigue como antes.
- [ ] T055 [P] [US3] Crear `apps/frontend/src/components/ChangePlanDialog.test.tsx`:
  - La carrera actual lleva la insignia «Actual».
  - El botón dice «Cambiar a <nombre corto>» y está desactivado mientras la elegida es la actual.
  - Al confirmar, llama a `PUT /account/plan` y a `setUserPlan`, y muestra el aviso «Ahora ves <nombre formateado>.» con «Deshacer». «Deshacer» llama de nuevo con la clave anterior.
  - Escape y «Cancelar» cierran el diálogo sin cambiar nada.
  - Bajo 640 px (`matchMedia`) se usa `BottomSheet`.
- [ ] T056 [P] [US3] En `apps/frontend/src/data/StudentDataProvider.test.tsx`:
  - Cuando cambia `user.plan`, se descartan el avance, las preferencias y los guardados anteriores, y se vuelven a pedir.
  - Las páginas muestran `LoadingLine` mientras tanto.
  - Los contadores de las pestañas usan los datos nuevos.

### Implementation

- [ ] T057 [US3] En `apps/frontend/src/data/StudentDataProvider.tsx`, recargar todo cuando cambie `user.plan`:
  - limpiar el estado para que cada página muestre su `LoadingLine`;
  - ignorar las respuestas que lleguen de la carrera anterior.

  Hace pasar T056.
- [ ] T058 [US3] Crear `apps/frontend/src/components/ChangePlanDialog.tsx` + `ChangePlanDialog.css`:
  - Diálogo modal desde 640 px y `BottomSheet` debajo.
  - Título «Cambiar carrera».
  - `PlanOptions` con `currentCode`.
  - La nota «Tus datos de cada carrera se guardan. Si regresas, los encuentras como los dejaste.».
  - Los botones «Cancelar» y «Cambiar a <nombre corto>».
  - Al confirmar: `PUT /account/plan`, `setUserPlan`, cerrar el diálogo y `showToast` con `undo` (6 s).

  Comparar con `04-cambiar-ventana-escritorio-claro.png` y `05-cambiar-celular-claro.png`. Hace pasar T055.
- [ ] T059 [US3] En `apps/frontend/src/components/TopBar.tsx` + `TopBar.css`, agregar al menú de cuenta la sección «Carrera» (nombre formateado y botón «Cambiar carrera», que abre `ChangePlanDialog`). Comparar con `03-menu-cuenta-escritorio-oscuro.png`. Hace pasar T054.
- [ ] T060 [US3] Verificación visual con Playwright, contra los PNG 03, 04, 05 y 06:
  - el menú de cuenta en escritorio oscuro;
  - el diálogo en escritorio claro;
  - la hoja en celular claro;
  - el aviso «Ahora ves…» con «Deshacer».

  Probar también el recorrido completo de quickstart §5 en local.

### Checks del PR D

- [ ] T061 [US3] En frontend: lint, test y build. Abrir el PR D.

**Checkpoint**: cambiar y regresar conserva el 100 % de los datos (SC-005).

---

## Phase 6: PR E: documentación y cierre

- [ ] T062 [P] Actualizar `CLAUDE.md`:
  - el módulo `account/` y `PUT /account/plan`;
  - que los datos del alumno se filtran por la carrera de la cuenta;
  - el pacer y `PORTAL_BLOCKED` en la línea de `scraper/`;
  - el workflow que recorre todas las carreras;
  - en el frontend, la pantalla de elegir carrera, `lib/plan-names` y que ya no hay plan fijo.
- [ ] T063 [P] Actualizar `README.md` (la app sirve a las 11 carreras) y `docs/deployment.md` (sin `SCRAPER_PLANS`, timeout de 25 min, la corrida tarda 6–8 min).
- [ ] T064 Abrir el PR E. Cambiar la fila CA-01 de `specs/README.md` a «In progress» cuando empiece PR A, y a «Done» después de T065.
- [ ] T065 Validar quickstart §3.6: 9 días seguidos con al menos una actualización exitosa de cada carrera cada 3 días, y sin «portal bloqueado» (SC-002, SC-003). Revisar el tamaño de la base en Neon, por debajo del 10 % del plan (SC-007).
- [ ] T066 Marcar CA-01 como Done en `specs/README.md` y todas las tareas verificadas `[X]` en este archivo. Actualizar la memoria `career-guest-phase` y seguir con la spec 011 (modo invitado).

---

## Dependencies & Execution Order

- **Fase 1 (PR A)** no depende de nada y va primero. Se despliega sola: el
  frontend actual sigue con el plan 1.
- **Fase 2** necesita PR A desplegado. Conviene terminarla antes de mergear PR B
  y PR C, para que las 11 carreras tengan grupos cuando los alumnos puedan
  elegirlas.
- **Fase 3 (PR B)** no depende de la fase 1 en código y puede avanzar en
  paralelo, pero se mergea después de PR A.
- **Fase 4 (PR C)** depende de PR B (`AuthUser.plan`, `PUT /account/plan`). PR B
  y PR C se mergean juntos, B primero.
- **Fase 5 (PR D)** depende de PR C (`PlanOptions`, `setUserPlan`,
  `currentPlan`).
- **Fase 6** necesita PR D. T065 necesita 9 días desde T020.

### Within each PR

- Los tests de cada fase se escriben antes y deben fallar.
- PR A:
  - T008 (contrato) va antes de T011 y T015.
  - T009 va antes de T010, que va antes de T011.
  - T012 va antes de T013, que va antes de T015.
  - T014 va antes de T015.
  - T016 va después de T015.
- PR B:
  - T026 (migración) va antes de T029 y de todos los e2e.
  - T028 (contratos) va antes de T029 y T030.
  - T031 va antes de T032–T035.
- PR C:
  - T044, T045 y T046 van antes de T047.
  - T048 necesita T047.
  - T049 va antes de T051.
- PR D: T057 y T058 van antes de T059.

## Parallel Example: PR A

```text
T001 parser spec | T002 pacer spec | T003 portal client spec | T004 scrape-error spec | T005 refresh spec | T006 scheduler spec | T007 e2e
T012 parsePlanOptions | T018 docs/web-scraper.md
```

## Parallel Example: PR B

```text
T021 backfill e2e | T022 account e2e | T023 scope e2e | T024 auth + catalog specs | T025 requirePlan spec
T027 docs/database.md | T036 plans order | T037 docs/auth.md
```

## Parallel Example: PR C

```text
T039 plan-names test | T040 SessionRoot test | T041 ChoosePlanPage test | T042 HomePage test | T043 provider test
T044 plan-names | T046 PlanOptions | T050 PlanEmptyNotice
```

## Implementation Strategy

1. **Primero la oferta (PR A + fase 2)**: sin grupos de las 11 carreras, elegir
   carrera no sirve, y se puede desplegar sin tocar a los alumnos.
2. **MVP (PR B + PR C)**: cada alumno elige su carrera y ve solo lo suyo. Las
   cuentas existentes siguen en Sistemas sin notarlo (US1).
3. **Después (PR D)**: cambiar de carrera con deshacer (US3).
4. **Cierre (PR E)**: documentación y la validación de 9 días.
