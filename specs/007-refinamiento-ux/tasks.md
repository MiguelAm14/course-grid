---
description: "Task list for UX-01: refinamiento de la experiencia de usuario"
---

# Tasks: Refinamiento de la experiencia de usuario

**Input**: Design documents from `/specs/007-refinamiento-ux/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: incluidos porque la constitución (Principio V) exige verificación antes
de cerrar. En cada historia, los tests se escriben antes de la implementación y
deben fallar primero.

**Organization**: tareas agrupadas por historia de usuario en orden de prioridad
(P1 → P2 → P3). No hay migración de Prisma. El único cambio de backend está en
US6 (renombrar, FR-034/035).

**Referencia visual**: lienzo <https://claude.ai/artifact/QkWCDBkSwcshEL9HZ3hTtX>
(«Tira de opciones v2», variante barras; «Las demás pantallas, con la crítica
aplicada»). La spec define el comportamiento y el lienzo el aspecto.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo (distintos archivos, sin dependencias pendientes)
- **[Story]**:
  - US1: Horarios en calendario
  - US2: navegación y tema
  - US3: Materias
  - US4: Inicio
  - US5: Mi avance
  - US6: Guardados
- Todas las rutas son relativas a la raíz del repo.

## Path Conventions

- **Frontend**: `apps/frontend/src/`
  - `components/` (visual, un `.css` por componente con prefijo `cg-`)
  - `lib/` (funciones puras)
  - `styles/`, `theme/`, `data/`, `pages/`
- **Backend**: `apps/backend/src/saved-schedules/`; e2e en `apps/backend/test/`.
- **Contratos compartidos**: `packages/shared/src/`.

## Reglas comunes a todas las tareas de frontend

- `import type` para tipos (`verbatimModuleSyntax`).
- Sin variables ni parámetros sin usar.
- Prettier con `singleQuote` y `trailingComma: all`.
- Textos de interfaz en español, en voz activa y con el mismo verbo en el botón y en su aviso: «Guardar» → «Guardado».
- Colores solo mediante los tokens de `styles/tokens.css`, nunca con valores fijos en los componentes.
- Objetivos táctiles de al menos 44 × 44 px.
- Foco visible.
- Sin animaciones con `prefers-reduced-motion: reduce`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: dependencia, documento HTML y contrato compartido.

- [X] T001 Registrar la aprobación de la spec por el responsable del producto (Principio III): `**Status**: Approved` en `specs/007-refinamiento-ux/spec.md`, estado `Approved` de UX-01 en `specs/README.md` y fecha en la sección Traceability.
- [X] T002 Instalar la fuente autoalojada en el frontend: `npm install @fontsource-variable/libre-franklin --workspace=frontend` (actualiza `apps/frontend/package.json` y `package-lock.json`). Confirmar en el `README` del paquete instalado el nombre exacto de la familia CSS (se espera `"Libre Franklin Variable"`) y anotarlo para T005.
- [X] T003 [P] Actualizar `apps/frontend/index.html`:
  - `lang="es"` y `<title>Course Grid</title>`.
  - `<meta name="color-scheme" content="light dark">`.
  - Un `<script>` en línea en `<head>`, antes del módulo, que lea `localStorage.getItem('cg-theme')`. Si vale `'light'` o `'dark'`, lo usa; si no, usa `matchMedia('(prefers-color-scheme: dark)')`. Con eso fija `document.documentElement.dataset.theme`.
  - El script va dentro de `try/catch`, para que funcione aunque `localStorage` no esté disponible (research R3, FR-004).
- [X] T004 [P] Agregar `export interface RenameScheduleRequest { name: string; }` en `packages/shared/src/saved-schedules.ts`, con el comentario `/** Cuerpo de PATCH /api/saved-schedules/:id. */`. Verificar que `packages/shared/src/index.ts` lo re-exporta y ejecutar `npm run build:shared` ([contracts/shared-types.md](./contracts/shared-types.md)).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: sistema visual, funciones de presentación y componentes que usan
varias historias.

**⚠️ CRITICAL**: ninguna historia puede empezar hasta completar esta fase.

### Sistema visual

- [X] T005 [P] Crear `apps/frontend/src/styles/tokens.css` con variables CSS bajo `:root[data-theme='light']` y `:root[data-theme='dark']` (research R1):
  - **Claro**: `--cg-desk: #E8EDF3`, `--cg-sheet: #FFFFFF`, `--cg-border: #C5D0DC`, `--cg-soft: #EEF2F6`, `--cg-ink: #1D2B4F`, `--cg-muted: #4A5878`, `--cg-warn: #B3261E`.
  - **Oscuro (grafito)**: `--cg-desk: #141618`, `--cg-sheet: #1D2023`, `--cg-border: #363B41`, `--cg-ink: #ECEEF0`, `--cg-muted: #A9B0B8`, y un `--cg-warn` legible sobre la hoja oscura con contraste AA.
  - **Marcatextos `--cg-hl-0`…`--cg-hl-8`**:
    - Claro: `#FFE45C #9CCBFF #FF9EC4 #9BE59B #FFB86B #C9B3FF #86E0D6 #FF9A8F #D6EE6E`.
    - Oscuro: `#F2D64B #8FBEF2 #F291B8 #8ED98E #F5AE62 #BBA6F2 #7AD3C9 #F08C80 #C7DF5E`.
    - En modo oscuro el bloque de materia usa el color con alfa `33` de relleno y alfa `B3` de borde, con el texto en `--cg-ink`.
  - **Guardado**: `--cg-saved` con el amarillo `hl-0`. Por FR-006, el amarillo con marcador significa «guardado» y no se usa para nada más.
  - **Tipografía**: familia de T002 con respaldo `system-ui, sans-serif`, escala de tamaños, espaciado y radios.
- [X] T006 [P] Crear `apps/frontend/src/styles/base.css`:
  - Reset mínimo.
  - `body` con fondo `--cg-desk` y texto `--cg-ink`.
  - `:focus-visible` con contorno de 2 px visible en ambos temas.
  - `@media (prefers-reduced-motion: reduce)`, que anula transiciones y animaciones.
  - Clase `.cg-visually-hidden`.
  - Mínimo de 44 px para botones y controles.
  - Sin desplazamiento horizontal de página (SC-008).
- [X] T007 Actualizar `apps/frontend/src/main.tsx` para importar `@fontsource-variable/libre-franklin`, `./styles/tokens.css` y `./styles/base.css`. Se eliminó `./index.css` (plantilla de Vite que chocaba con el nuevo diseño) en esta misma tarea; `App.css` se elimina en T078.

### Funciones de presentación (puras)

- [X] T008 [P] Escribir los tests (fallando) de `apps/frontend/src/lib/subject-colors.test.ts` para `assignColors(subjectIds, stored)` según [data-model.md](./data-model.md#subjectcolormap):
  - «Cada materia conserva su índice guardado si ninguna otra del conjunto lo usa».
  - «Las que no tienen índice, o chocan, toman el primer índice libre en orden de clave».
  - «Con más de 9 materias, los índices se repiten en orden».
  - Quitar o agregar materias no cambia el color de las demás.
  - Con 9 materias o menos no hay choques.
  - Un `localStorage` vacío o corrupto (`cg-subject-colors`) no rompe nada.
- [X] T009 Implementar `apps/frontend/src/lib/subject-colors.ts` hasta que T008 pase:
  - `assignColors` (pura).
  - `loadStoredColors()` y `saveStoredColors()` con la clave `cg-subject-colors` y `try/catch`.
  - Un hook `useSubjectColors(subjectIds)` que devuelve `Record<subjectId, number>` y guarda los índices nuevos.
- [X] T010 [P] Escribir los tests (fallando) de `apps/frontend/src/lib/schedule-view.test.ts` con combinaciones de ejemplo basadas en `ScheduleCombination` y `SavedScheduleResponse`. Casos de `toBars`, que devuelve `CalendarBar[]`:
  - Un grupo de lunes a jueves a la misma hora y en el mismo salón produce **1** barra (`startDay 0`, `endDay 3`).
  - Lunes y miércoles a la misma hora producen **2** barras.
  - Lunes a martes de 10 a 11 y miércoles de 12 a 13 producen 2 barras.
  - La conversión de `HH:MM` a minutos es correcta.

  Casos de `toFacts`, que devuelve `CombinationFacts`:
  - `entryMin` es el inicio más temprano y `exitMin` el fin más tarde.
  - `freeMinutesWeekly` suma los huecos entre la primera y la última clase de cada día.
  - `freeGapsByDay` lista los huecos.
  - `days` incluye el sábado solo si hay clases ese día.
  - El rango de horas del eje incluye la hora de salida.

  Casos de `autoName`:
  - «Sales a las 14:00, 1 h libre».
  - «Sales a las 13:00, sin huecos».
  - «Sales a las 15:00, 2 h 30 min libres» (plurales y minutos).

  Casos de `combinationSignature(offeringIds)`:
  - Es la misma firma sin importar el orden, para detectar «Guardado».
- [X] T011 Implementar `apps/frontend/src/lib/schedule-view.ts` hasta que T010 pase (research R6).
  - Funciones puras, sin React.
  - No filtrar, ordenar ni descartar combinaciones (FR-041).
  - Aceptar tanto secciones de `ScheduleCombination` como de `SavedScheduleResponse` mediante un tipo de entrada mínimo común.

### Componentes compartidos

- [X] T012 [P] Escribir los tests (fallando) de `apps/frontend/src/components/WeekCalendar.test.tsx`:
  - Hay una columna por día de `days`, con «Sábado» solo si hay clases.
  - Cada barra muestra materia y salón y su `aria-label` incluye materia, grupo, días y horario.
  - Los huecos se rotulan «Hora libre».
  - `variant="mini"` muestra las iniciales de los días y oculta los textos largos.
  - `highlightedSubjectId` marca la barra correspondiente.
  - `onSubjectFocus` se llama al pasar el cursor, tocar o enfocar una barra.
  - Con la prop `singleDay`, se muestra un solo día y hay un selector de día accesible.
- [X] T013 Implementar `apps/frontend/src/components/WeekCalendar.tsx` y `WeekCalendar.css` hasta que T012 pase:
  - Grid CSS con filas por minuto proporcionales.
  - Barras con color `--cg-hl-N` y nombre que se ajusta en varias líneas o se recorta con `title`, sin salirse.
  - Huecos con rayado y el texto «Hora libre».
  - Barras enfocables (`button`).
  - Debajo de 640 px, modo de un día con selector (FR-036, research R12).
  - Usa `toBars` y `toFacts` de T011 y colores de T009.
- [X] T014 [P] Escribir los tests (fallando) de `apps/frontend/src/components/ToastProvider.test.tsx`:
  - `showToast({ message, action?, undo?, durationMs = 6000 })` muestra el aviso en una región `role="status"` con `aria-live="polite"`.
  - «Deshacer» llama a `undo` y cierra el aviso.
  - Al expirar se llama a `onExpire`.
  - Un aviso nuevo reemplaza al anterior y confirma (llama a `onExpire` de) el previo.
  - Con temporizadores falsos, el aviso sigue visible a los 5 s (SC-007).
- [X] T015 Implementar `apps/frontend/src/components/ToastProvider.tsx` (contexto + hook `useToast`) y `ToastProvider.css` hasta que T014 pase.
  - El aviso no bloquea la pantalla (FR-008, FR-039).
  - En `pagehide` llama a `onExpire` de los avisos pendientes (research R8).
- [X] T016 [P] Escribir los tests y luego implementar `apps/frontend/src/components/SaveStatus.tsx` (+ `.css`, `.test.tsx`):
  - Recibe `status: 'idle' | 'saving' | 'saved' | 'error'` y `errorMessage`.
  - Muestra «Guardando…», «Cambios guardados» o el error dentro de `role="status"` (FR-007, FR-039).
- [X] T017 [P] Escribir los tests y luego implementar `apps/frontend/src/components/SegmentedControl.tsx` (+ `.css`, `.test.tsx`):
  - Grupo `role="radiogroup"` con opciones `role="radio"` y `aria-checked`.
  - Las flechas mueven la selección; cada opción muestra un `count` opcional.
- [X] T018 [P] Escribir los tests y luego implementar `apps/frontend/src/components/BottomActionBar.tsx` (+ `.css`, `.test.tsx`):
  - Contenedor de la acción principal, fijo abajo por debajo de 640 px y en línea por encima.
  - Reserva espacio para no tapar contenido (FR-036).
- [X] T019 [P] Escribir los tests y luego implementar `apps/frontend/src/components/Button.tsx` (+ `.css`, `.test.tsx`) con variantes:
  - `primary`: tinta sólida, el siguiente paso.
  - `secondary`: contorno.
  - `saved`: amarillo con icono de marcador y `aria-pressed`.
  - `danger`.

  Debe respetar FR-006: el sólido solo para el siguiente paso y el amarillo solo para guardado.

### Datos del alumno

- [X] T020 [P] Escribir los tests (fallando) de `apps/frontend/src/data/StudentDataProvider.test.tsx` con `fetch` simulado. Al montar, carga:
  - `/catalog/plans`, eligiendo el plan con `pickDefaultPlan` de `lib/plans.ts`.
  - `/progress/subjects?plan=<code>`.
  - `/preferences`.
  - `/saved-schedules`.

  Además:
  - Expone `selectedCount`, `savedCount`, `approvedCount` y `hasInactiveSaved`.
  - `refresh('saved')` vuelve a pedir solo ese recurso.
  - `setSaved`, `setProgress` y `setPreferences` permiten actualizaciones optimistas.
  - Un fallo de un recurso deja `error` para ese recurso sin tumbar los demás.
- [X] T021 Implementar `apps/frontend/src/data/StudentDataProvider.tsx` (contexto + `useReducer` + hook `useStudentData`) hasta que T020 pase (research R5).
  - Solo se monta para usuarios autenticados.
  - No contiene reglas de negocio, solo estado y llamadas HTTP.
- [X] T022 [P] Extender `apps/frontend/src/lib/api.test.ts` y `apps/frontend/src/auth/AuthProvider.test.tsx` (fallando) para la sesión que expira durante el uso (Edge Case):
  - `setUnauthorizedHandler(handler)` registra un manejador; `apiFetch` lo llama con la ruta cuando la respuesta es 401 y después lanza `ApiError` como hoy.
  - Sin manejador registrado, un 401 solo lanza `ApiError`.
  - `AuthProvider` registra un manejador que pasa `status` a `'anonymous'` y borra el usuario; ignora el 401 de `/auth/me`, que ya maneja por su cuenta.
- [X] T023 Implementar `setUnauthorizedHandler` en `apps/frontend/src/lib/api.ts` y registrarlo en `apps/frontend/src/auth/AuthProvider.tsx` (con limpieza al desmontar) hasta que T022 pase.
- [X] T024 Montar los providers comunes para que cada historia funcione en la app real sin esperar al layout de US2:
  - `ToastProvider` envuelve la app en `apps/frontend/src/main.tsx`.
  - En `apps/frontend/src/App.tsx`, agrupar las rutas protegidas existentes (`/progress`, `/preferences`, `/schedules`, `/saved-schedules`, `/profile`) bajo una ruta de layout sin `path`: `<Route element={<ProtectedRoute><StudentDataProvider><Outlet /></StudentDataProvider></ProtectedRoute>}>`. Las URLs no cambian.
  - Así el provider se monta una sola vez y no vuelve a pedir datos al cambiar de pestaña. T040 reemplaza esta ruta por la definitiva.
- [X] T025 Validar la fase en verde: `npm run lint --workspace=frontend`, `npm test --workspace=frontend` y `npm run build --workspace=frontend`.

**Checkpoint**: tokens, calendario, avisos, controles y datos compartidos listos.

---

## Phase 3: User Story 1 - Ver y comparar horarios en un calendario (Priority: P1) 🎯 MVP

**Goal**: cada combinación se ve como calendario semanal de barras. El alumno las
recorre con la tira y el teclado y guarda la que le gusta.

**Independent Test**: con materias seleccionadas, abrir Horarios, recorrer
combinaciones con la tira y las flechas, consultar el detalle de una materia,
guardar y deshacer (quickstart, escenario 4).

### Tests for User Story 1

- [X] T026 [P] [US1] Escribir los tests (fallando) de `apps/frontend/src/components/OptionStrip.test.tsx`:
  - Una miniatura por combinación recibida, cada una con un `WeekCalendar variant="mini"`.
  - La etiqueta de cada miniatura es la hora de salida y las horas libres («14:00 · 1 h libre» o equivalente), no un número.
  - La actual tiene `aria-current="true"`.
  - Las guardadas muestran la marca de guardado.
  - Al hacer clic se llama a `onSelect(index)`.
- [X] T027 [P] [US1] Reescribir `apps/frontend/src/pages/SchedulesPage.test.tsx` (los tests fallan antes de T030). Escenarios de la spec:
  - Se genera al entrar con `POST /schedules/generate`.
  - Calendario con barras y encabezado «Opción 1 de N», con entrada, salida y horas libres.
  - Los botones anterior/siguiente y las teclas ←/→ cambian de opción; las flechas no actúan si el foco está en un campo de texto.
  - Enfocar una barra resalta la materia en la lista lateral y muestra profesor, grupo, días, horario y salón.
  - «Guardar» envía `POST /saved-schedules` con `{ name: autoName, offeringIds }`. El botón pasa a «Guardado», la miniatura se marca y aparece un aviso con «Ver en Guardados» y «Deshacer».
  - «Deshacer» envía `DELETE /saved-schedules/:id` y vuelve a «Guardar».
  - Una combinación que ya está guardada (por `combinationSignature`) aparece como «Guardado» al entrar.
  - Sin materias, se muestra un estado vacío que enlaza a Materias.
  - Con `emptyReason`, se muestra el motivo con acciones para ajustar materias, profesores o turno.
  - Con `truncated: true`, el encabezado usa `total` y aparece un aviso que sugiere ajustar filtros.
  - Con `?saved=<id>`, se muestra ese horario guardado en el calendario completo.
  - Un error de red al guardar revierte el estado y explica qué falló.

### Implementation for User Story 1

- [X] T028 [P] [US1] Implementar `apps/frontend/src/components/OptionStrip.tsx` y `OptionStrip.css` hasta que T026 pase. Es un carrusel horizontal desplazable en celular y respeta el movimiento reducido al desplazarse a la actual.
- [X] T029 [P] [US1] Implementar `apps/frontend/src/components/SubjectLegend.tsx` y `SubjectLegend.css`, la lista lateral (FR-030):
  - Cada materia con su color, profesor y grupo.
  - Resaltado sincronizado con `highlightedSubjectId`.
  - Detalle de la materia enfocada: profesor, grupo, días, horario y salón.
  - Enlace «Editar selección» a `/preferences`.
- [X] T030 [US1] Reescribir `apps/frontend/src/pages/SchedulesPage.tsx` y crear `SchedulesPage.css` hasta que T027 pase:
  - Encabezado «Opción N de M» con los datos clave de `toFacts`.
  - `WeekCalendar`, `OptionStrip` y `SubjectLegend`.
  - Navegación con botones y ←/→ (FR-027).
  - Botón «Guardar» (`Button variant primary`) y «Guardado» (`variant saved`) con el nombre `autoName` (FR-029).
  - Aviso con «Ver en Guardados» y «Deshacer» mediante `useToast` (FR-008).
  - Actualizar `savedCount` del `StudentDataProvider` de forma optimista.
  - Llamar a `markSchedulesViewed()` de `lib/flow-steps.ts` la primera vez que se muestra al menos una combinación (paso 3 de Inicio, [data-model.md](./data-model.md#flowstep-inicio)). Si US4 aún no existe, crear en este momento solo esa función y `hasViewedSchedules()` en `apps/frontend/src/lib/flow-steps.ts`.
  - Estados vacíos y de truncado (Edge Cases).
  - Soporte de `?saved=<id>` leyendo de los guardados del provider (research R11).
  - En celular, «Guardar» va en `BottomActionBar` y el calendario muestra un día a la vez.
- [X] T031 [US1] Validar US1: `npm test --workspace=frontend` en verde y el escenario 4 de [quickstart.md](./quickstart.md) en ambos temas.

**Checkpoint**: Horarios completo y funcional por sí solo (MVP visual).

---

## Phase 4: User Story 2 - Moverse por la aplicación sin perderse (Priority: P1)

**Goal**: navegación persistente con pestañas de carpeta, contadores y cambio de
tema.

**Independent Test**: desde cualquier pantalla, llegar a todas las demás, cambiar
el tema y comprobar la pestaña activa y los contadores, sin recargar (quickstart,
escenario 1).

### Tests for User Story 2

- [X] T032 [P] [US2] Escribir los tests (fallando) de `apps/frontend/src/theme/ThemeProvider.test.tsx`:
  - Sin valor guardado sigue `prefers-color-scheme` (con `matchMedia` simulado) y reacciona a sus cambios.
  - `toggleTheme()` cambia `document.documentElement.dataset.theme` y guarda `'light'` o `'dark'` en `cg-theme`.
  - Con una elección guardada, ignora los cambios del sistema.
- [X] T033 [P] [US2] Escribir los tests (fallando) de `apps/frontend/src/components/AppLayout.test.tsx`:
  - Logo que enlaza a `/`.
  - Botón de tema con nombre accesible («Cambiar a modo oscuro» o «Cambiar a modo claro»).
  - Menú de cuenta con nombre, enlace a perfil y «Cerrar sesión».
  - Pestañas «Mi avance», «Materias», «Horarios» y «Guardados» en ese orden, dentro de `<nav aria-label="Principal">`.
  - La pestaña actual tiene `aria-current="page"`.
  - Navegar no recarga la página.
  - Los contadores de Materias y Guardados vienen de `useStudentData`; un contador en cero no se muestra.
- [X] T034 [P] [US2] Actualizar `apps/frontend/src/App.test.tsx` y crear `apps/frontend/src/auth/SessionRoot.test.tsx` (fallando):
  - Mientras `status` es `'loading'`, se muestra «Cargando…».
  - Un visitante anónimo en `/` ve `LoginPage` (inicio de sesión con Google mediante `buildLoginUrl()`), sin barra ni pestañas.
  - Un visitante anónimo en una ruta protegida va a `/` y la ruta pedida (con su `search`) se guarda en `sessionStorage` (`cg-return-to`).
  - Si la sesión expira durante el uso (`status` pasa a `'anonymous'` por el manejador de T023), ocurre lo mismo: se guarda la ruta actual y se va a `/`.
  - Al quedar autenticado, se navega una vez a `cg-return-to` y se borra; solo se aceptan rutas internas que empiezan con `/`.
  - Un alumno autenticado ve `HomePage` en `/` y las rutas `/progress`, `/preferences`, `/schedules`, `/saved-schedules` y `/profile` dentro de `AppLayout`.

### Implementation for User Story 2

- [X] T035 [US2] Implementar `apps/frontend/src/theme/ThemeProvider.tsx` (contexto + `useTheme`) hasta que T032 pase. El valor inicial lo toma de `dataset.theme`, que fijó el script de T003 (research R3, FR-004).
- [X] T036 [P] [US2] Implementar `apps/frontend/src/components/ThemeToggle.tsx` y `ThemeToggle.css`: un botón con icono sol o luna y nombre accesible que indica a qué modo cambia.
- [X] T037 [P] [US2] Implementar `apps/frontend/src/components/FolderTabs.tsx` y `FolderTabs.css`:
  - `NavLink` con aspecto de pestaña de carpeta y la activa unida a la hoja.
  - Contador opcional.
  - Desplazamiento horizontal por debajo de 640 px (FR-036).
- [X] T038 [P] [US2] Implementar `apps/frontend/src/components/TopBar.tsx` y `TopBar.css`:
  - Logo enlazado a `/`, `ThemeToggle` y menú de cuenta.
  - El menú es un botón con `aria-expanded`, se cierra con Esc y usa el `logout` de `useAuth`.
- [X] T039 [US2] Implementar `apps/frontend/src/components/AppLayout.tsx` y `AppLayout.css` hasta que T033 pase: `TopBar`, `FolderTabs` con contadores leídos de `useStudentData` y `<main>` (hoja sobre escritorio) con `<Outlet />`. No monta el provider; lo recibe de la ruta (T024, T040).
- [X] T040 [US2] Crear el árbol de rutas definitivo hasta que T034 pase (research R11). Las URLs no cambian:

  ```tsx
  <Routes>
    <Route path="/" element={<SessionRoot />}>
      <Route index element={<HomePage />} />
      <Route path="progress" element={<ProgressPage />} />
      <Route path="preferences" element={<PreferencesPage />} />
      <Route path="schedules" element={<SchedulesPage />} />
      <Route path="saved-schedules" element={<SavedSchedulesPage />} />
      <Route path="profile" element={<ProfilePage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
  ```

  - Crear `apps/frontend/src/auth/SessionRoot.tsx`:
    - `'loading'` muestra «Cargando…».
    - `'anonymous'` en `/` muestra `LoginPage`; en otra ruta guarda `cg-return-to` y navega a `/`.
    - `'authenticated'` muestra `<StudentDataProvider><AppLayout /></StudentDataProvider>`, y `AppLayout` dibuja el `<Outlet />`. Si existe `cg-return-to`, navega una vez a esa ruta.
  - Crear `apps/frontend/src/pages/LoginPage.tsx` (+ `.css`) a partir de la rama anónima actual de `HomePage.tsx`, que se quita de ahí. `HomePage` queda solo para alumnos autenticados.
  - Eliminar `apps/frontend/src/auth/ProtectedRoute.tsx` y la ruta temporal de T024.
  - Envolver con `ThemeProvider` en `apps/frontend/src/main.tsx`.
- [X] T041 [US2] Adaptar `apps/frontend/src/pages/ProfilePage.tsx` (y su test) al layout: quitar la navegación propia y los `<a href>` que recargan la página.
- [X] T042 [US2] Validar US2 en verde y el escenario 1 de [quickstart.md](./quickstart.md), incluyendo que no hay destello de tema al recargar.

**Checkpoint**: US1 y US2 funcionan juntos: la navegación lleva a Horarios y los contadores responden al guardar.

---

## Phase 5: User Story 3 - Elegir materias de forma guiada (Priority: P2)

**Goal**: buscador en vivo, sugerencias de pendientes, profesores dentro de cada
materia, turno y «Ver horarios».

**Independent Test**: agregar una materia desde las sugerencias y otra desde el
buscador, excluir un profesor, cambiar el turno y pulsar «Ver horarios»
(quickstart, escenario 3).

### Tests for User Story 3

- [X] T043 [P] [US3] Escribir los tests (fallando) de `apps/frontend/src/lib/subject-search.test.ts` para `filterSubjects(catalog, query, { approvedIds, selectedIds })`:
  - Busca por nombre o clave sin distinguir mayúsculas ni acentos.
  - Excluye las aprobadas y devuelve `hiddenApprovedCount`.
  - Marca las seleccionadas como `inSelection`.
  - `pendingSuggestions(catalog, approvedIds, selectedIds)` devuelve las no aprobadas y no seleccionadas en orden de clave.
- [X] T044 [P] [US3] Escribir los tests (fallando) de `apps/frontend/src/components/SubjectCombobox.test.tsx` según el patrón *combobox* de WAI-ARIA APG (research R7):
  - `input role="combobox"` con `aria-expanded`, `aria-controls` y `aria-activedescendant`.
  - `listbox` y `option` sin botones anidados.
  - ↓/↑ mueven el resaltado, Enter agrega y Esc cierra.
  - Las opciones en la selección dicen «En tu selección» y están `aria-disabled`.
  - Se anuncia «N aprobadas ocultas».
  - Los resultados se actualizan al teclear, sin botón de buscar.
- [X] T045 [P] [US3] Reescribir `apps/frontend/src/pages/PreferencesPage.test.tsx`:
  - Con el buscador vacío aparecen las sugerencias «Pendientes de tu plan» y agregar una con un clic envía `PUT /preferences/subjects/:id`.
  - Agregar desde el combobox.
  - Cada materia seleccionada muestra su color (el mismo que `useSubjectColors`) y «Profesores: N de M».
  - «Elegir profesores» abre la lista y desmarcar un profesor envía `PUT /preferences/subjects/:subjectId/exclusions/:professorId`; volver a marcarlo envía `DELETE`.
  - El turno se elige con `SegmentedControl` y envía `PUT /preferences/shift`.
  - Quitar una materia envía `DELETE /preferences/subjects/:id`.
  - Cada guardado muestra «Cambios guardados»; un error revierte el cambio y explica qué no se guardó.
  - «Ver horarios» navega a `/schedules`.

### Implementation for User Story 3

- [X] T046 [US3] Implementar `apps/frontend/src/lib/subject-search.ts` hasta que T043 pase. Es una función pura de presentación: no valida prerrequisitos ni créditos (Principio III).
- [X] T047 [US3] Implementar `apps/frontend/src/components/SubjectCombobox.tsx` y `SubjectCombobox.css` hasta que T044 pase. Cada resultado muestra la clave, el nombre, los créditos y el número de profesores.
- [X] T048 [P] [US3] Implementar `apps/frontend/src/components/ProfessorPicker.tsx` y `ProfessorPicker.css`:
  - Disclosure «Elegir profesores» (`aria-expanded`) con casillas por profesor.
  - Resumen «Profesores: N de M».
  - Recibe `onToggle(professor, excluded)`.
- [X] T049 [US3] Reescribir `apps/frontend/src/pages/PreferencesPage.tsx` y crear `PreferencesPage.css` hasta que T045 pase:
  - El catálogo del plan se pide una vez a `/catalog/subjects?plan=<code>` y se filtra en el cliente; el avance y la selección salen de `useStudentData`.
  - Sugerencias pendientes (FR-019), combobox (FR-017/018) y selección con color estable (FR-005).
  - `ProfessorPicker` (FR-020), `SegmentedControl` de turno «Cualquiera, Mañana, Tarde» y quitar materia (FR-021).
  - `SaveStatus` (FR-007).
  - «Ver horarios» como `Button primary` dentro de `BottomActionBar` (FR-022).
  - Actualizar `selectedCount` en el provider para el contador de la pestaña.
- [X] T050 [US3] Validar US3 en verde y el escenario 3 de [quickstart.md](./quickstart.md).

**Checkpoint**: el flujo Materias → Horarios se completa sin ayuda.

---

## Phase 6: User Story 4 - Saber en qué paso voy al entrar (Priority: P2)

**Goal**: Inicio como tablero de los 4 pasos, con resumen, alerta de grupos
inactivos y fecha de la oferta.

**Independent Test**: con distintos estados de datos, abrir Inicio y verificar el
paso actual, el resumen y la alerta (quickstart, escenarios 1 y 5).

### Tests for User Story 4

- [X] T051 [P] [US4] Escribir los tests (fallando) de `apps/frontend/src/lib/flow-steps.test.ts` para `computeFlowSteps({ approvedCount, selectedCount, savedCount, schedulesViewed })` según [data-model.md](./data-model.md#flowstep-inicio). Reglas de los pasos:
  - progress: «al menos una materia aprobada».
  - subjects: «al menos una materia seleccionada».
  - schedules: «el alumno ya vio combinaciones en este dispositivo (`schedulesViewed`) **o** tiene al menos un horario guardado».
  - saved: «al menos un horario guardado».
  - Con `schedulesViewed: true` y sin guardados, el paso actual es «Guarda tus favoritos».
  - `markSchedulesViewed()` y `hasViewedSchedules()` usan la clave `cg-schedules-viewed` de `localStorage` con `try/catch`.
  - El primero incompleto es `current`, los anteriores `done` y los posteriores `pending`.
  - Con todos completos, `allDone: true`.
- [X] T052 [P] [US4] Reescribir `apps/frontend/src/pages/HomePage.test.tsx`:
  - Un alumno sin datos ve los 4 pasos («Marca tu avance», «Elige tus materias», «Revisa tus horarios», «Guarda tus favoritos»), cada uno con su estado, un dato y una acción; la del paso actual es el botón principal.
  - Con todo completo ve «Todo listo para tu próximo semestre» y el último horario guardado en un `WeekCalendar` mini.
  - Con un guardado que tiene una sección `isActive: false`, aparece arriba una alerta con enlace a Guardados.
  - Se muestra «Oferta del portal actualizada el …» a partir de `lastSuccessAt`; si es `null`, un texto equivalente sin fecha.

### Implementation for User Story 4

- [X] T053 [US4] Implementar `computeFlowSteps` en `apps/frontend/src/lib/flow-steps.ts` hasta que T051 pase. Conservar `markSchedulesViewed()` y `hasViewedSchedules()` si ya existen (T030).
- [X] T054 [US4] Reescribir `apps/frontend/src/pages/HomePage.tsx` y crear `HomePage.css` hasta que T052 pase:
  - Pasos como lista ordenada (`<ol>`, porque es una secuencia real) con estado en texto, no solo color.
  - Modo resumen (FR-010) y alerta `role="alert"` de grupos inactivos (FR-011).
  - Fecha de la oferta con `Intl.DateTimeFormat('es-MX')` (FR-012).
- [X] T055 [US4] Validar US4 en verde y los escenarios 1 y 5 de [quickstart.md](./quickstart.md).

**Checkpoint**: el alumno que entra sabe qué hacer después.

---

## Phase 7: User Story 5 - Marcar mi avance rápido (Priority: P3)

**Goal**: marcar aprobadas con poco esfuerzo, con filtros, conteos y progreso.

**Independent Test**: filtrar por texto, marcar en lote las visibles, cambiar de
filtro y verificar conteos y progreso (quickstart, escenario 2).

### Tests for User Story 5

- [X] T056 [P] [US5] Escribir los tests (fallando) de `apps/frontend/src/lib/run-limited.test.ts` para `runLimited(items, worker, limit = 4)`:
  - Nunca hay más de `limit` tareas en curso.
  - Devuelve `{ ok: T[], failed: { item, error }[] }`.
  - Conserva el orden de los resultados.
- [X] T057 [P] [US5] Reescribir `apps/frontend/src/pages/ProgressPage.test.tsx`:
  - El título dice «N de M materias aprobadas».
  - La barra de créditos suma los `creditos` de las aprobadas sobre el total; los `creditos` nulos cuentan como 0 y no rompen nada.
  - `SegmentedControl` con Todas, Pendientes y Aprobadas, con conteos.
  - Filtro por texto (nombre o clave, sin acentos).
  - «Marcar visibles como aprobadas (N)» envía `PUT /progress/subjects/:id/approval` con `{ approved: true }` por cada pendiente visible.
  - Si alguna falla, se revierte y se informa cuáles.
  - Las aprobadas muestran la etiqueta «Aprobada» con icono, no solo color.
  - `SaveStatus` dice «Cambios guardados».

### Implementation for User Story 5

- [X] T058 [US5] Implementar `apps/frontend/src/lib/run-limited.ts` hasta que T056 pase (research R9).
- [X] T059 [US5] Reescribir `apps/frontend/src/pages/ProgressPage.tsx` y crear `ProgressPage.css` hasta que T057 pase:
  - Datos de `useStudentData`, con actualización optimista de `setProgress`.
  - Cubre FR-013 a FR-016 y FR-007.
  - No agrupar por semestre (no hay datos) ni aplicar límites de créditos (Principio III).
- [X] T060 [US5] Validar US5 en verde y el escenario 2 de [quickstart.md](./quickstart.md).

**Checkpoint**: el avance alimenta las sugerencias y el filtro de Materias.

---

## Phase 8: User Story 6 - Administrar mis horarios guardados (Priority: P3)

**Goal**: tarjetas con mini calendario, renombrar, eliminar con deshacer y alerta
de grupos inactivos. Incluye la única excepción de backend.

**Independent Test**: con varios guardados (uno con grupo inactivo), renombrar,
eliminar y deshacer, y seguir la acción de la alerta (quickstart, escenarios 5 y
6).

### Tests for User Story 6 (backend)

- [X] T061 [P] [US6] Extender `apps/backend/src/saved-schedules/saved-schedules.service.spec.ts` (Prisma simulado) con casos de `rename(userId, id, name)`:
  - Recorta el nombre y actualiza solo `name` con `where: { id, userId }`.
  - Devuelve `SavedScheduleResponse` con la misma `createdAt` y las mismas secciones.
  - Un `name` vacío o solo de espacios lanza `BadRequestException`.
  - Un horario ajeno o inexistente (count 0) lanza `NotFoundException('El horario no existe.')`, el mismo mensaje que `remove`.
- [X] T062 [P] [US6] Extender `apps/backend/test/saved-schedules.e2e-spec.ts` con `PATCH /api/saved-schedules/:id`:
  - `200` con el nombre nuevo, la misma `createdAt` y los mismos grupos, y se conserva al volver a listar.
  - `400` con `name` vacío, ausente o que no sea texto, y con un id que no es UUID.
  - `401` sin sesión.
  - `404` para un horario de otro alumno y para un id inexistente, sin diferencia entre ambas respuestas (FR-035).
- [X] T063 [P] [US6] Extender `apps/backend/src/saved-schedules/saved-schedules.controller.spec.ts`: `PATCH ':id'` delega en `service.rename` con el usuario de `@CurrentUser()` y está protegido por `JwtAuthGuard`.

### Implementation for User Story 6 (backend)

- [X] T064 [US6] Crear `apps/backend/src/saved-schedules/dto/rename-schedule.dto.ts`: `export class RenameScheduleDto implements RenameScheduleRequest { name!: string; }`, con el tipo importado de `@course-grid/shared`.
- [X] T065 [US6] Implementar `rename(userId, id, rawName)` en `apps/backend/src/saved-schedules/saved-schedules.service.ts` hasta que T061 pase. Reglas de [data-model.md](./data-model.md#regla-de-validación-de-renombrar-fr-034-fr-035):
  - «`name` es texto; se recorta; no puede quedar vacío».
  - «Solo se actualiza si `id` pertenece al alumno autenticado».
  - «No cambia `createdAt` ni los grupos».

  Implementación:
  - Usa `updateMany({ where: { id, userId }, data: { name } })`; si `count === 0`, lanza `NotFoundException`.
  - Después lee el registro con `SCHEDULE_SELECT` y lo devuelve con `toResponse()`.
  - Reutiliza la validación del nombre de `save` en un helper privado.
- [X] T066 [US6] Agregar `@Patch(':id')` en `apps/backend/src/saved-schedules/saved-schedules.controller.ts`, con `ParseUUIDPipe`, `@Body() RenameScheduleDto` y `@CurrentUser()`, hasta que T062 y T063 pasen. Contrato en [contracts/openapi.yaml](./contracts/openapi.yaml).
- [X] T067 [US6] Actualizar `docs/database.md`: `SavedSchedule.name` lo puede editar su dueño con `PATCH /api/saved-schedules/:id`; no hay cambio de esquema ni migración (Principio IV).
- [X] T068 [US6] Validar el backend en verde: `npm run lint:check --workspace=backend`, `npm test --workspace=backend`, `npm run test:e2e --workspace=backend` y `npm run build --workspace=backend`.

### Tests for User Story 6 (frontend)

- [X] T069 [P] [US6] Reescribir `apps/frontend/src/pages/SavedSchedulesPage.test.tsx`:
  - **Tarjeta**: muestra `WeekCalendar` mini con iniciales de los días, nombre, entrada, salida, horas libres y fecha de guardado (`Intl.DateTimeFormat('es-MX')`).
  - **Grupo inactivo**: una sección con `isActive: false` nombra la materia y el grupo y ofrece «Buscar otra opción», que navega a `/schedules`.
  - **Ver horario**: navega a `/schedules?saved=<id>`.
  - **Renombrar**:
    - Abre un campo con el nombre actual. Enter o «Guardar nombre» envía `PATCH /saved-schedules/:id` con `{ name }` y muestra el nombre nuevo.
    - Esc o «Cancelar» conservan el anterior.
    - Un nombre vacío no envía nada, conserva el anterior y lo indica.
    - Un error revierte el cambio y lo explica.
  - **Eliminar**:
    - La tarjeta desaparece al instante y aparece un aviso con «Deshacer». No se envía `DELETE` antes de que expire el aviso (temporizadores falsos).
    - «Deshacer» devuelve la tarjeta sin llamar al servidor.
    - Al expirar se envía `DELETE /saved-schedules/:id` con `keepalive: true`; si falla, la tarjeta vuelve y se explica el error.
  - **Vacío**: sin guardados, el estado vacío invita a ir a Horarios.

### Implementation for User Story 6 (frontend)

- [X] T070 [P] [US6] Implementar `apps/frontend/src/components/SavedScheduleCard.tsx` y `SavedScheduleCard.css`:
  - Mini calendario, datos clave de `toFacts`, fecha y alerta de grupos inactivos.
  - Acciones «Ver horario», «Renombrar» y «Eliminar».
  - Renombrado en línea con `input` etiquetado.
- [X] T071 [US6] Reescribir `apps/frontend/src/pages/SavedSchedulesPage.tsx` y crear `SavedSchedulesPage.css` hasta que T069 pase:
  - Guardados de `useStudentData`.
  - Renombrar con `apiFetch<SavedScheduleResponse>(\`/saved-schedules/${id}\`, { method: 'PATCH', body: JSON.stringify({ name } satisfies RenameScheduleRequest) })`.
  - Eliminación diferida con `useToast` (`undo` y `onExpire`) según research R8.
  - Actualizar `savedCount` y `hasInactiveSaved` en el provider.
  - Cubre FR-031 a FR-034.
- [X] T072 [US6] Validar US6 en verde y los escenarios 5 y 6 de [quickstart.md](./quickstart.md).

**Checkpoint**: las seis historias funcionan de forma independiente y juntas.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: limpieza, adaptabilidad, accesibilidad, documentación y verificación
final.

- [X] T073 [P] Escribir un test de humo de navegación por teclado en `apps/frontend/src/App.test.tsx`. Desde Inicio autenticado, solo con `userEvent.tab()` y Enter, se llega a cada pestaña y se activa su acción principal (SC-005).
- [X] T074 Revisar cada pantalla a 360, 390, 768, 1024 y 1440 px de ancho, en modo claro y oscuro:
  - Sin desplazamiento horizontal ni textos encimados.
  - Pestañas desplazables, barra de acción fija y calendario de un día en celular.
  - Corregir lo que falle en los `.css` correspondientes (FR-036, SC-008).
- [X] T075 Auditar con Lighthouse o axe DevTools cada pantalla en ambos temas:
  - Contraste AA, nombres accesibles y objetivos de 44 px.
  - Ajustar los tokens de `apps/frontend/src/styles/tokens.css` que no cumplan, sin cambiar el carácter de la paleta.
  - Registrar el resultado en la descripción del PR (FR-038, SC-006).
- [ ] T076 Probar con NVDA o Narrador que se anuncian «Cambios guardados», los avisos de guardar y eliminar y los errores. Con «reducir movimiento» activado no debe haber animaciones (FR-039, FR-040).
- [X] T077 [P] Revisar textos de interfaz en todas las páginas y componentes:
  - Español en voz activa y sentence case.
  - Sin etiquetas en mayúsculas ni flechas añadidas a los botones.
  - El mismo verbo en la acción y en su aviso.
  - Mensajes de error que dicen qué no se completó y cómo reintentar.
- [X] T078 Eliminar `apps/frontend/src/App.css` e `apps/frontend/src/index.css` y sus imports en `App.tsx` y `main.tsx`. Confirmar con búsqueda que ningún componente usa clases antiguas.
- [X] T079 [P] Actualizar la sección Frontend de `CLAUDE.md`:
  - `styles/` (tokens y tema por `data-theme`).
  - `theme/ThemeProvider`.
  - `data/StudentDataProvider`.
  - `components/` (un `.css` por componente con prefijo `cg-`).
  - `lib/` (presentación pura: `schedule-view`, `subject-colors`, `flow-steps`, `subject-search`, `run-limited`).
  - `SessionRoot` + `AppLayout` como raíz de rutas (reemplaza a `ProtectedRoute`) y `LoginPage`.
  - `setUnauthorizedHandler` de `lib/api.ts` para la sesión que expira.
  - El endpoint `PATCH /saved-schedules/:id` en la descripción de `saved-schedules/`.
- [X] T080 [P] Quitar el comentario HTML «Sync Impact Report» del inicio de `.specify/memory/constitution.md`.
- [X] T081 [P] Al cerrar, actualizar el estado de UX-01 en `specs/README.md`. En la sección Traceability de `specs/007-refinamiento-ux/spec.md`, registrar el issue y el PR.
- [X] T082 Confirmar el límite FR-041:
  - `git diff main --stat -- apps/backend/src/schedules apps/backend/prisma` no muestra cambios.
  - Las combinaciones de una misma selección salen iguales y en el mismo orden que antes (quickstart, escenario 8).
- [X] T083 Verificación final, todo en verde y con CI en verde:
  - `npm run build:shared`
  - `npm run lint:check --workspace=backend`
  - `npm test --workspace=backend`
  - `npm run test:e2e --workspace=backend`
  - `npm run build --workspace=backend`
  - `npm run lint --workspace=frontend`
  - `npm test --workspace=frontend`
  - `npm run build --workspace=frontend`
- [ ] T084 Ejecutar todos los escenarios de [quickstart.md](./quickstart.md) en ambos temas y anotar en el PR cualquier desviación.

---

## Enmienda 2026-12-20: deslizar entre días

- [X] T085 [P] En `apps/frontend/src/components/WeekCalendar.tsx`, en modo de un día, cambiar de día al deslizar el dedo: a la izquierda el siguiente, a la derecha el anterior, nada en los extremos ni con gestos verticales; el botón del día queda a la vista y el cambio se anima solo sin «reducir movimiento». Pruebas en `WeekCalendar.test.tsx` (FR-036, sesión del 2026-12-20).

## Enmienda 2026-12-20: indicador de carga

- [X] T086 [P] Crear `apps/frontend/src/components/LoadingLine.tsx` (cinco trazos de marcatextos en ola, texto con `role="status"`, aparece a los 300 ms, quieto con «reducir movimiento») y usarlo en Inicio, Mi avance, Materias, Horarios y Guardados con un texto de lo que se carga. Pruebas en `LoadingLine.test.tsx` y en las páginas (FR-042, sesión del 2026-12-20).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias. T004 debe terminar antes de cualquier tarea de US6.
- **Foundational (Phase 2)**: depende de Setup y bloquea todas las historias.
- **US1 (Phase 3)** y **US2 (Phase 4)**: dependen solo de Foundational y pueden ir en paralelo.
  - El aviso «Ver en Guardados» y el contador funcionan completos cuando US2 monta el layout.
  - Hasta entonces, Horarios funciona en la app real gracias a la ruta temporal de T024.
- **US3 (Phase 5)**, **US4 (Phase 6)** y **US5 (Phase 7)**: dependen de Foundational y se integran en el layout de US2.
- **US6 (Phase 8)**: su backend (T061–T068) puede empezar justo después de T004, en paralelo con todo el frontend. Su frontend depende de Foundational. «Ver horario» usa el soporte de `?saved=<id>` de US1 (T030).
- **Polish (Phase 9)**: depende de todas las historias. T078 (eliminar CSS antiguo) va después de reescribir todas las páginas.

### Within Each User Story

Tests (fallando) → funciones de `lib/` → componentes → página → validación.

### Archivos compartidos (evitar ediciones simultáneas)

- `apps/frontend/src/main.tsx`: T007, T024, T040, T078.
- `apps/frontend/src/App.tsx`: T024, T040, T078.
- `apps/frontend/src/App.test.tsx`: T034, T073.

---

## Parallel Example: Foundational

```text
T005 tokens.css · T006 base.css · T008 test subject-colors · T010 test schedule-view
T012 test WeekCalendar · T014 test ToastProvider · T016 SaveStatus · T017 SegmentedControl
T018 BottomActionBar · T019 Button · T020 test StudentDataProvider
```

## Parallel Example: User Story 1

```text
T026 test OptionStrip · T027 test SchedulesPage
→ T028 OptionStrip · T029 SubjectLegend   (en paralelo)
→ T030 SchedulesPage
```

## Parallel Example: User Story 6

```text
Backend:  T061 test service · T062 e2e · T063 test controller → T064 → T065 → T066 → T067 → T068
Frontend: T069 test página · T070 SavedScheduleCard → T071 página → T072
(backend y frontend en paralelo; T071 necesita T066 para la prueba manual)
```

## Implementation Strategy

### MVP (P1)

1. Phase 1 y Phase 2.
2. US1 (Horarios en calendario) y US2 (navegación y tema).
3. **Parar y validar**: escenarios 1 y 4 del quickstart. Es la petición principal del responsable del producto y se puede mostrar sola.

### Entrega incremental

1. MVP (US1 + US2): demo.
2. Agregar US3 (Materias) y US4 (Inicio): el flujo completo se entiende sin ayuda.
3. Agregar US5 (Mi avance) y US6 (Guardados + renombrar).
4. Polish: auditoría de accesibilidad, limpieza de CSS antiguo y documentación.

Cada historia se cierra con sus tests en verde, lint y build, y su escenario del
quickstart. Mientras no se reescriben todas, las páginas antiguas siguen
funcionando con `App.css`.

### Commits sugeridos (Conventional Commits)

- `feat(shared): add RenameScheduleRequest`
- `feat(frontend): add design tokens, calendar and shared components`
- `feat(frontend): schedules calendar view (UX-01 US1)` … una por historia
- `feat(saved-schedules): rename endpoint`
- `docs(ux-01): …`
