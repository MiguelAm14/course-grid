---
description: "Task list for DE-01: despliegue en la nube con plan gratuito"
---

# Tasks: Despliegue en la nube con plan gratuito

**Input**: Design documents from `/specs/009-despliegue-nube/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: se incluyen porque la constitución (Principio V) pide cubrir los
requisitos funcionales. Los tests de cada PR se escriben antes de la
implementación y deben fallar primero.

**Organización**: el orden de entrega lo aprobó el responsable del producto el
2026-12-19:

1. **Paso 0, puerta**: prueba del portal desde un runner de GitHub (fase 1).
   Desde la enmienda del 2026-12-19 (portal caído por vacaciones), la puerta ya
   no bloquea el código. Bloquea anunciar la app y encender la actualización
   programada (FR-001).
2. **PR A** (`feat/refresh-key`): la llave de actualización, la ruta de salud,
   `no-store` y el workflow (fase 2).
3. **PR B** (`feat/render-deploy`): `render.yaml`, la URL del API para
   producción y el aviso de carga (fase 3).
4. **Pasos manuales del responsable**: Blueprint, secretos, Google OAuth y el
   refresh real, que es la puerta definitiva (fase 4).
5. **PR C** (`docs/deployment-guide`): la guía y las notas de producción
   (fase 5). Después, el cierre (fase 6).

Las fases siguen el orden de entrega, no el de las historias. Cada tarea lleva su
historia.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo: distintos archivos, sin dependencias pendientes.
- **[Story]**: historia de la spec: US1 (usar la app desde internet), US2 (la
  oferta se actualiza sola), US3 (desplegar sin sorpresas).

## Path Conventions

- Backend: `apps/backend/src/`, `apps/backend/test/`.
- Contratos: `packages/shared/src/`. Después de cambiarlos, ejecutar `npm run build:shared`.
- Frontend: `apps/frontend/src/`.
- Workflows: `.github/workflows/`. Configuración de Render: `render.yaml` en la raíz.
- Mientras corre el servidor de desarrollo del backend, no usar
  `npm run build --workspace=backend`. Usar
  `npx tsc -p tsconfig.build.json --noEmit` desde `apps/backend`.

---

## Phase 1: Puerta: el portal responde desde la nube (FR-001)

**Purpose**: saber antes de escribir código si el portal del Tec atiende a
servidores fuera de México (research R1).

- [X] T001 (2026-12-19: primera corrida no concluyente, el portal no respondía ni desde México) Crear la rama `chore/portal-probe` con `.github/workflows/portal-probe.yml`, que corre en `push` a esa rama. Hace `curl -sS -A "Mozilla/5.0" --max-time 60 https://apps2.itlalaguna.edu.mx/horarios/login.aspx`, imprime el código HTTP y cuenta las apariciones de `__VIEWSTATE`. El job falla si son 0 (quickstart §1).
- [ ] T002 Cuando el portal vuelva a cargar en el navegador, volver a correr la prueba (`gh run rerun` o un push a la rama) y reportar el resultado al responsable. Si pasa, borrar la rama local y remota sin mergearla. Si falla mientras el portal sí carga desde México, no anunciar la app ni encender el horario, y esperar la decisión del responsable (alternativa: actualizar desde una computadora en México contra Neon).

**Checkpoint**: el runner obtuvo la página del portal con `__VIEWSTATE`.

---

## Phase 2: PR A: llave de actualización y ruta de salud (US2, US1)

**Goal**: el refresh acepta una llave propia, existe `GET /api/health`, y ninguna
respuesta del API se guarda en caché.

**Independent Test**: quickstart §2, en local, con `SCRAPER_REFRESH_KEY`
configurada.

### Tests (escribir primero; deben fallar)

- [X] T003 [P] [US2] Escribir pruebas unitarias en `apps/backend/src/scraper/guards/scraper-access.guard.spec.ts` (contrato [refresh-key.md](./contracts/refresh-key.md)):
  - una llave válida pasa sin sesión;
  - una llave equivocada, o de otra longitud, cae en la revisión de sesión y administrador;
  - una llave configurada de menos de 32 caracteres se ignora;
  - sin llave configurada se comporta como hoy;
  - la comparación no lanza error con longitudes distintas.
- [X] T004 [P] [US2] Crear `apps/backend/src/scraper/scraper.config.spec.ts` (hoy no existe) con los casos de `refreshKey`:
  - se lee de `SCRAPER_REFRESH_KEY` y se recorta;
  - vale `null` si falta o mide menos de 32 caracteres.
- [X] T005 [P] [US2] Agregar a `apps/backend/test/scraper-refresh.e2e-spec.ts`:
  - con `X-Refresh-Key` válida y sin sesión → `200`, y la corrida queda `SCHEDULED`;
  - con `force: true` → `MANUAL`;
  - con una llave equivocada y sin sesión → `401`;
  - `GET /api/scraper/status` con la llave y sin sesión → `401`.
- [X] T006 [P] [US1] Escribir `apps/backend/test/health.e2e-spec.ts` (contrato [health.md](./contracts/health.md)): `GET /api/health` → `200`, cuerpo `{ "status": "ok" }` y encabezado `Cache-Control: no-store`. Además, una ruta existente (`GET /api/catalog/plans`) también trae `Cache-Control: no-store` (research R7).

### Implementation

- [X] T007 [P] [US1] Agregar `HealthResponse { status: 'ok' }` en `packages/shared/src/health.ts`, exportarlo desde `packages/shared/src/index.ts` y ejecutar `npm run build:shared`.
- [X] T008 [US1] Extraer la configuración de la app de `apps/backend/src/main.ts` a `configureApp(app)` en `apps/backend/src/app.setup.ts`: prefijo global `api`, cookie parser, CORS y lo que haya hoy. Agregar un middleware que pone `Cache-Control: no-store` en toda respuesta. Usarla en `main.ts` y en los e2e nuevos (T005, T006), para que las pruebas vean el mismo encabezado que producción.
- [X] T009 [US1] Crear `apps/backend/src/health/health.controller.ts` y `health.module.ts`: `GET /health` sin guard y sin tocar Prisma, que devuelve `HealthResponse`. Registrar el módulo en `apps/backend/src/app.module.ts`.
- [X] T010 [US2] Agregar `refreshKey: string | null` a `apps/backend/src/scraper/scraper.config.ts`: se lee de `SCRAPER_REFRESH_KEY` y se exige un mínimo de 32 caracteres, si no, `null`. Al arrancar, registrar un aviso cuando la variable existe pero es demasiado corta, sin imprimir su valor.
- [X] T011 [US2] Crear `apps/backend/src/scraper/guards/scraper-access.guard.ts`:
  - si `refreshKey` no es `null` y el encabezado `x-refresh-key` coincide, comparado con `crypto.timingSafeEqual` sobre buffers de igual longitud, permite la petición y marca `request.refreshKeyAuth = true`;
  - si no, delega en `JwtAuthGuard` y luego en `ScraperAdminGuard`.
- [X] T012 [US2] En `apps/backend/src/scraper/scraper.controller.ts`:
  - `POST refresh` usa `ScraperAccessGuard` en lugar de `JwtAuthGuard, ScraperAdminGuard`;
  - el disparador es `SCHEDULED` cuando la petición vino con llave y sin `force`, y `MANUAL` en los demás casos;
  - `GET status` queda igual;
  - registrar el guard en `apps/backend/src/scraper/scraper.module.ts`.
- [X] T013 [P] [US2] Documentar `SCRAPER_REFRESH_KEY` en `apps/backend/.env.example`: opcional, ≥ 32 caracteres, cómo generarla con `openssl rand -hex 32`, y que vacía deshabilita la llave.

### Workflow de actualización (contrato [refresh-workflow.md](./contracts/refresh-workflow.md))

- [X] T014 [US2] Crear `.github/workflows/refresh-catalog.yml`:
  - `schedule`: `15 12 * * *`, una vez al día;
  - `workflow_dispatch` con `force` (boolean, por defecto `false`) y `plans` (texto opcional);
  - `permissions: contents: read`, `concurrency: refresh-catalog` sin cancelar, `timeout-minutes: 15`;
  - pasos:
    1. despertar con `curl --fail --retry 3 --max-time 120 "$APP_URL/api/health"`;
    2. por cada plan de `inputs.plans || vars.SCRAPER_PLANS`, `POST $APP_URL/api/scraper/refresh` con `X-Refresh-Key` tomada de `secrets.SCRAPER_REFRESH_KEY` vía `env`, nunca en la línea de comando ni con `echo`;
    3. escribir una línea por plan en `$GITHUB_STEP_SUMMARY` («actualizado» con estado y número de grupos, o «vigente, no hacía falta»);
    4. fallar si algún plan respondió fuera de 2xx.
  - Si `APP_URL` o el secreto faltan, el job termina con un mensaje claro y en verde, para no fallar mientras no hay despliegue.
  - La corrida programada solo hace algo si la variable `SCRAPER_SCHEDULE_ENABLED` vale `true` (enmienda del 2026-12-19). La manual siempre corre.
- [X] T015 [US2] Revisar el workflow con `actionlint`, si está disponible, o con `gh workflow view` después del push. Confirmar que ningún paso imprime el secreto. (`actionlint` no estaba instalado: se validó el YAML y se corrió el paso del refresh en un contenedor Alpine con `bash`, `curl` y `jq` contra el backend compilado. Con la llave correcta reporta «vigente» y sale con 0; con una equivocada reporta 401 y sale con 1; en ambos casos borra el archivo de la llave.)

### Checks del PR A

- [X] T016 Ejecutar `npm run lint:check`, `npm test`, `npm run test:e2e` y `npm run build`, todos con `--workspace=backend`. Comprobar quickstart §2 en local y abrir el PR A (inglés, plantilla Summary / Changes / Verification / Notes).

**Checkpoint**: PR A mergeado. El workflow existe en `main` y termina en verde sin
hacer nada mientras `APP_URL` no esté definida.

---

## Phase 3: PR B: configuración de despliegue y aviso de carga (US1, US3)

**Goal**: Render puede crear los dos servicios desde el repositorio, y el alumno ve
un aviso mientras el servidor despierta.

**Independent Test**: lint, pruebas y build del frontend. Validar `render.yaml`
contra la documentación de Blueprints. El despliegue real es la fase 5.

### Tests (escribir primero; deben fallar)

- [X] T017 [P] [US1] En `apps/frontend/src/auth/SessionRoot.test.tsx`:
  - mientras la sesión carga se ve «Cargando…» y aún no se ve el aviso;
  - con temporizadores falsos, después de 5 s aparece «Estamos encendiendo el servidor; puede tardar hasta un minuto.»;
  - si la sesión termina antes, el aviso nunca aparece.

### Implementation

- [X] T018 [US1] En `apps/frontend/src/auth/SessionRoot.tsx`:
  - mostrar el aviso de T017 después de 5 s de carga, con un temporizador que se limpia al desmontar;
  - el texto va en un `<p>` dentro de la misma región de carga, con `role="status"` para que el lector de pantalla lo anuncie;
  - el estilo, en el CSS existente con el prefijo `cg-`, sin cambiar el diseño.
- [X] T019 [P] [US1] Documentar en `apps/frontend/.env.example` que en producción `VITE_API_URL=/api`, el mismo sitio a través de la reescritura de Render. Confirmar que `apps/frontend/src/lib/api.ts` funciona con una URL relativa, tanto en `apiFetch` como en `googleLoginUrl`.
- [X] T020 [US3] Crear `render.yaml` en la raíz (research R10, [data-model.md](./data-model.md)):
  - **web service** `course-grid-api`:
    - `runtime: node`, `plan: free`, `region: ohio`, `branch: main`, `autoDeploy: true`;
    - `buildCommand: npm ci --include=dev && npm run build --workspace=backend && npm run db:deploy --workspace=backend`;
    - `startCommand: npm run start:prod --workspace=backend`;
    - `healthCheckPath: /api/health`;
    - `envVars`:
      - `NODE_VERSION=24`, `COOKIE_SECURE=true`, `JWT_EXPIRES_IN=7d`;
      - `SCRAPER_CACHE_TTL_HOURS=70`, `SCRAPER_REFRESH_ENABLED=false`;
      - `SCRAPER_RETRY_ATTEMPTS=3`, `SCRAPER_STALE_RUN_MINUTES=15`;
      - con `sync: false`: `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `FRONTEND_URL` y `SCRAPER_ADMIN_EMAILS`;
      - con `generateValue: true`, al revisar la documentación de Render: `JWT_SECRET` y `SCRAPER_REFRESH_KEY`.
    - `autoDeployTrigger: checksPass` en lugar de `autoDeploy: true` (campo vigente: despliega solo si pasa el CI) y un `buildFilter` por servicio.
  - **static site** `course-grid`:
    - `buildCommand: npm ci --include=dev && npm run build --workspace=frontend`;
    - `staticPublishPath: apps/frontend/dist`;
    - `envVars`: `NODE_VERSION=24` y `VITE_API_URL=/api`;
    - `routes`, en este orden:
      1. `rewrite /api/*` → `https://course-grid-api.onrender.com/api/*`;
      2. `rewrite /*` → `/index.html`.
  - Un comentario dice que el destino de la primera regla se corrige si Render asigna otro nombre al servicio.
- [X] T021 [US3] Comprobar que `render.yaml` es YAML válido y que usa solo campos de la especificación de Blueprints de Render (consultar la documentación vigente). Comprobar también que `npm ci --include=dev && npm run build --workspace=frontend` con `VITE_API_URL=/api` produce `apps/frontend/dist/index.html`.

### Checks del PR B

- [X] T022 Ejecutar `npm run lint`, `npm test` y `npm run build`, todos con `--workspace=frontend`. Verificar con Playwright que, con el backend apagado, se ve «Cargando…» y a los 5 s el aviso, en claro y oscuro y en escritorio y celular, sin errores de axe. Abrir el PR B.

**Checkpoint**: PR B mergeado. `render.yaml` está en `main`.

---

## Phase 4: Pasos manuales del responsable (US1, US2, US3)

**Purpose**: crear los servicios y probar la app real. El refresh desde Render es la
puerta definitiva (research R1). Estos pasos los hace el responsable, con la guía
que se escribe en la fase 5 o con las notas del PR B.

- [X] T023 [US3] Crear el proyecto en Neon, región AWS us-east-2, y copiar la cadena de conexión **directa** con `sslmode=require` (research R4). Hecho el 2026-12-20: el proyecto quedó en PostgreSQL 18 y las migraciones corren sin cambios.
- [X] T024 [US3] En Render, crear el Blueprint desde el repositorio. Llenar las variables `sync: false` del web service ([data-model.md](./data-model.md)). `JWT_SECRET` y `SCRAPER_REFRESH_KEY` los genera Render; la llave se copia al secreto de GitHub en T026. Esperar a que ambos servicios estén en vivo y que el log del build termine con `prisma migrate deploy` exitoso. Si Render asignó otro nombre al web service, corregir el destino de la reescritura `/api/*`.
- [X] T037 [US1] Copiar una sola vez a Neon la oferta del último scraping local (FR-001a, [data-model.md](./data-model.md)): solo datos de `AcademicPlan`, `Subject`, `Professor`, `CourseOffering`, `ClassSession` y `ScrapeRun`, después de que el primer despliegue aplicó las migraciones. Nunca `User` ni tablas de alumnos. Validar quickstart §2b.
- [X] T025 [US1] En Google Cloud Console, en el cliente OAuth existente:
  - agregar `https://<web>.onrender.com` a los orígenes autorizados;
  - agregar `https://<web>.onrender.com/api/auth/google/callback` a las URI de redirección;
  - mientras no esté el aviso de privacidad (T039), dejar la pantalla de consentimiento en **Testing** y agregar como usuarios de prueba a quienes prueben la app; pasarla a **In production** en T040.
- [ ] T026 [US2] En GitHub, crear el secreto `SCRAPER_REFRESH_KEY` y las variables `APP_URL=https://<web>.onrender.com` y `SCRAPER_PLANS=1`. Cuando el portal vuelva, correr `gh workflow run refresh-catalog.yml -f force=true` (quickstart §3). **Puerta definitiva**: si falla dos veces por error del portal, detener y decidir con el responsable.
- [ ] T027 [US1] Validar quickstart §4, inicio de sesión y mismo sitio, en Chrome, Firefox, Safari de iPhone e incógnito. Si falla el regreso de Google o la cookie, aplicar el plan alternativo de R2: el backend sirve el SPA. Eso agrega una tarea de código antes de seguir.
- [ ] T028 [US1] Validar quickstart §5 (arranque en frío) y §6, pasos 1 y 2 (vigencia y llave equivocada).
- [X] T040 [US1] Cuando T039 esté desplegado, en Google Cloud Console → Branding: página de inicio `https://<web>.onrender.com`, política de privacidad `https://<web>.onrender.com/privacidad`, dominio autorizado `<web>.onrender.com`, sin logo. Luego en Audience, **Publish app** para pasar a **In production** (FR-020).
- [ ] T038 [US2] Cuando pasen T002, T026 y T040, crear la variable `SCRAPER_SCHEDULE_ENABLED=true` en GitHub. Desde ese momento la app se puede anunciar a los alumnos (FR-001).

**Checkpoint**: la app funciona en la dirección pública y la oferta está cargada.

---

## Phase 4b: PR de privacidad (US1, enmienda del 2026-12-20)

**Goal**: Google pide un aviso de privacidad para publicar la pantalla de consentimiento (FR-020).

- [X] T039 [US1] Agregar la página pública `/privacidad` en `apps/frontend/src/pages/PrivacyPage.tsx` y `PrivacyPage.css`, con el texto aprobado (spec, sesión de privacidad), fuera de `SessionRoot` en `apps/frontend/src/App.tsx` para que abra con o sin sesión. Enlazarla desde `apps/frontend/src/pages/LoginPage.tsx`. Pruebas en `PrivacyPage.test.tsx`, `LoginPage.test.tsx` y `App.test.tsx` (la ruta abre sin pedir la sesión). Verificar con Playwright en claro y oscuro, 1280 px y 375 px.

- [X] T041 [US1] Animación de la espera del servidor (sesión «animación de carga»): componente `apps/frontend/src/components/LoadingWeek.tsx` y `LoadingWeek.css`, usado por `SessionLoading` en `apps/frontend/src/auth/SessionRoot.tsx`. Decorativo (`aria-hidden`), aparece tras 300 ms y queda fijo con «reducir movimiento». Pruebas en `SessionRoot.test.tsx` y verificación con Playwright en claro y oscuro, 1280 px y 375 px (FR-006).

---

## Phase 5: PR C: documentación (US3)

**Goal**: cualquier persona reconstruye el despliegue solo con la guía (FR-018,
SC-006).

- [X] T029 [US3] Escribir `docs/deployment.md`:
  - arquitectura en producción: sitio estático con reescritura, web service y Neon;
  - tabla de variables de [data-model.md](./data-model.md);
  - pasos en Neon, Render (Blueprint), Google Cloud y GitHub, con lo aprendido en la fase 4;
  - cómo lanzar el refresh a mano y forzarlo;
  - cómo rotar la llave;
  - cómo revisar las cuotas gratuitas;
  - qué pasa si una migración falla (R5);
  - el arranque en frío.
- [X] T030 [P] [US2] Actualizar `docs/web-scraper.md`: en producción el refresh lo dispara el workflow una vez al día, con vigencia de 70 h y la llave `X-Refresh-Key`, y el cron interno está apagado.
- [X] T031 [P] [US1] Actualizar `docs/auth.md`: en producción la cookie es del sitio estático gracias a la reescritura, y la URL de regreso de Google apunta a ese dominio.
- [X] T032 [P] [US3] Actualizar `docs/database.md` (Neon, conexión directa, `migrate deploy` en el build) y `README.md` (enlace a la guía y dirección pública).
- [X] T033 [P] Actualizar `CLAUDE.md`:
  - una línea de despliegue en la arquitectura;
  - `GET /api/health`;
  - la llave del refresh en la descripción de `scraper/`.
- [X] T034 Revisar los enlaces y abrir el PR C.

---

## Phase 6: Cierre

- [ ] T035 Validar quickstart §6, paso 3: 9 días de corridas, con una actualización cada 3 días y ningún fallo dos días seguidos (SC-003, SC-004). Validar §7: un merge a `main` se despliega solo y aplica las migraciones.
- [ ] T036 Marcar DE-01 como Done en `specs/README.md` y todas las tareas verificadas `[X]` en este archivo. Al final del primer mes, revisar quickstart §8 (cuotas, SC-007).

---

## Dependencies & Execution Order

- **Fase 1 (puerta)**: desde la enmienda del 2026-12-19 bloquea solo T038 (encender el horario y anunciar la app). El código y el despliegue de prueba privado siguen sin esperarla.
- **Fase 2 (PR A)** y **fase 3 (PR B)** son independientes entre sí y pueden ir en paralelo, pero se mergean en orden A → B para mantener PRs chicos.
- **Fase 4** necesita A y B en `main`. T026 es la puerta definitiva: si falla, se detiene antes de anunciar la app.
- **Fase 4b (privacidad)** solo necesita B en `main`. T040 necesita T039 desplegado, y T038 necesita T040: no se anuncia la app mientras Google la tenga en «Testing».
- **Fase 5 (PR C)** necesita la fase 4, porque la guía recoge lo aprendido al desplegar.
- **Fase 6** necesita que pasen 9 días desde T026.

### Within each PR

- Los tests (T003–T006, T017) se escriben antes y deben fallar.
- T007 (contrato) va antes de T009. T008 va antes de T009 y de los e2e. T010 va antes de T011, que va antes de T012.

## Parallel Example: PR A

```text
T003 guard spec  |  T004 config spec  |  T005 e2e refresh  |  T006 e2e health  |  T007 shared contract  |  T013 .env.example
```

## Parallel Example: PR C

```text
T030 web-scraper.md  |  T031 auth.md  |  T032 database.md + README  |  T033 CLAUDE.md
```

## Implementation Strategy

1. **Puerta primero**: 10 minutos de workflow evitan construir un despliegue que no podría actualizar la oferta.
2. **MVP**: PR A + PR B + fase 4 dejan la app pública con la oferta al día (US1 y US2).
3. **Después**: la guía (US3) y la validación de 9 días cierran la fase.
