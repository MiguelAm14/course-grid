# Implementation Plan: Refinamiento de la experiencia de usuario

**Branch**: `007-refinamiento-ux` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/007-refinamiento-ux/spec.md`

## Summary

Se rediseña la SPA para que el flujo «avance → materias → horarios → guardados» se
entienda sin explicación. Hay navegación persistente con pestañas de carpeta y
contadores, y un Inicio que dice en qué paso va el alumno. Las combinaciones se
muestran en un calendario semanal de barras con tira de miniaturas, y Materias se
vuelve un buscador guiado. Todo usa el sistema visual «Escritorio» (Libre
Franklin, marcatextos por materia, amarillo con marcador = guardado) en modo claro
y oscuro, adaptable desde 360 px y accesible con teclado.

El trabajo es casi todo frontend: CSS plano con tokens, componentes propios y
funciones puras de presentación sobre los contratos existentes. La única
excepción de servidor es `PATCH /api/saved-schedules/:id` para renombrar
(FR-034/035), con un tipo nuevo en `packages/shared` y **sin migración**. El motor
de horarios y las reglas de negocio no cambian (FR-041).

## Technical Context

**Language/Version**: TypeScript ~6.0 (ESM, `strict`); Node.js 20.19+/22.12+/24+.

**Primary Dependencies**: React 19.2, `react-router-dom` 7, Vite 8. Única
dependencia nueva: `@fontsource-variable/libre-franklin` (fuente autoalojada,
[research R2](./research.md#r2-tipografía)). Backend: NestJS 12 + Prisma 7, solo
para el endpoint de renombrar.

**Storage**: PostgreSQL 17 **sin cambios de esquema** (actualiza la columna
existente `SavedSchedule.name`). En el navegador, `localStorage` guarda el tema
(`cg-theme`) y los colores por materia (`cg-subject-colors`).

**Testing**: Vitest 4 + jsdom + Testing Library. Cubre:

- Unitarias de `lib/` (barras, huecos, datos clave, nombre automático, colores, pasos de Inicio).
- Componentes (navegación, combobox, calendario, tira, avisos con deshacer, tema).
- Páginas (flujos de cada historia).
- Backend: unitaria del servicio y e2e de `PATCH` (renombrar, 400, 404 y aislamiento).
- Auditoría manual de contraste y teclado ([quickstart](./quickstart.md)).

**Target Platform**: navegadores modernos de escritorio y celular (≥ 360 px);
servidor Linux en CI/producción.

**Project Type**: aplicación web en monorepo npm (`apps/frontend`, `apps/backend`,
`packages/shared`).

**Performance Goals**:

- Cambiar de combinación, de pestaña o de filtro se siente instantáneo (< 100 ms, sin petición de red).
- El buscador filtra al teclear sin peticiones.
- Marcar en lote termina en < 2 s para listas típicas.

**Constraints**:

- Sin cambios al motor, las reglas ni el orden de combinaciones (FR-041).
- Sin librerías de UI ni de estado.
- Contraste AA y objetivos de 44 px en ambos temas.
- `prefers-reduced-motion` respetado.
- Preferencias visuales solo en el dispositivo.

**Scale/Scope**:

- 5 pantallas rediseñadas (Inicio, Mi avance, Materias, Horarios, Guardados) más el layout.
- Unos 12 componentes compartidos y 1 endpoint.
- Hasta 50 combinaciones por generación (`DEFAULT_LIMIT` actual) y 9 colores de materia.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitución v1.1.0.

| Principio | Gate | Resultado |
| --- | --- | --- |
| I. TypeScript estricto y contratos compartidos | `RenameScheduleRequest` se declara en `packages/shared` y lo usan el DTO del backend y el cliente del frontend. Los modelos de vista (`CalendarBar`, `CombinationFacts`…) son tipos de presentación del frontend, no contratos de la API. | **PASS** |
| II. Límites del monorepo | El frontend solo hace cálculos de presentación sobre datos que ya entrega el servidor (barras, huecos, horas libres); no filtra, ordena ni descarta combinaciones. La escritura del nombre vive en el backend. | **PASS** |
| III. Alcance por specs y simplicidad | Fase post-MVP con decisión del responsable del producto y spec UX-01 registrada en `specs/README.md`. La única dependencia nueva es una fuente; no hay librerías de UI, estado ni pruebas de navegador. El cambio de backend está en la spec (FR-035) y se justifica abajo. Sin límites de créditos, prerrequisitos ni ranking. | **PASS** (con justificación) |
| IV. Datos versionados y trazables | No hay migración: renombrar actualiza una columna existente. `docs/database.md` documenta que `SavedSchedule.name` es editable por su dueño. | **PASS** |
| V. Verificación antes de cerrar | Lint, tests y build en `frontend` y `backend`, e2e del endpoint nuevo, auditoría de accesibilidad del quickstart y CI en verde. | **PASS** |

**Post-design re-check (Phase 1)**: se mantiene en **PASS**. Research,
data-model y contratos no agregan dependencias de runtime aparte de la fuente, ni
reglas de negocio en el frontend, ni cambios de esquema. La excepción de backend
queda en *Complexity Tracking*.

## Project Structure

### Documentation (this feature)

```text
specs/007-refinamiento-ux/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones técnicas y alternativas
├── data-model.md        # Fase 1: modelos de vista y regla de renombrar
├── quickstart.md        # Fase 1: validación de punta a punta
├── contracts/
│   ├── openapi.yaml     # PATCH /saved-schedules/{id}
│   └── shared-types.md  # RenameScheduleRequest + contratos reutilizados
├── checklists/
│   └── requirements.md
└── tasks.md             # Fase 2: generado por /speckit-tasks
```

### Source Code (repository root)

```text
packages/shared/src/
└── saved-schedules.ts                  # + RenameScheduleRequest

apps/backend/
├── src/saved-schedules/
│   ├── saved-schedules.controller.ts   # + PATCH ':id'
│   ├── saved-schedules.service.ts      # + rename(userId, id, name)
│   ├── saved-schedules.service.spec.ts # + casos de rename
│   └── dto/rename-schedule.dto.ts      # implements RenameScheduleRequest
└── test/saved-schedules.e2e-spec.ts    # + renombrar, 400, 404, aislamiento

apps/frontend/
├── index.html                          # lang="es", título, script de tema antes del pintado
└── src/
    ├── main.tsx                        # fuente, tokens, providers
    ├── App.tsx                         # raíz SessionRoot con las rutas existentes como hijas
    ├── auth/SessionRoot.tsx            # carga, inicio de sesión, cg-return-to, providers + AppLayout (reemplaza ProtectedRoute)
    ├── styles/
    │   ├── tokens.css                  # paleta, tipografía, espaciado (claro/oscuro)
    │   └── base.css                    # reset, foco visible, reduced motion
    ├── theme/ThemeProvider.tsx         # data-theme, localStorage, prefers-color-scheme
    ├── data/StudentDataProvider.tsx    # plan, avance, preferencias, guardados, contadores
    ├── lib/
    │   ├── api.ts                      # + setUnauthorizedHandler (sesión que expira)
    │   ├── schedule-view.ts            # barras, huecos, datos clave, nombre automático
    │   ├── subject-colors.ts           # asignación estable de color por materia
    │   ├── flow-steps.ts               # estado de los 4 pasos de Inicio + marca cg-schedules-viewed
    │   ├── subject-search.ts           # filtro del buscador y sugerencias pendientes
    │   ├── run-limited.ts              # concurrencia limitada para marcar en lote
    │   └── *.test.ts
    ├── components/
    │   ├── AppLayout.tsx               # barra superior + pestañas + <Outlet>
    │   ├── TopBar.tsx, FolderTabs.tsx, ThemeToggle.tsx
    │   ├── WeekCalendar.tsx            # calendario de barras (completo y mini)
    │   ├── OptionStrip.tsx             # tira de miniaturas
    │   ├── SubjectCombobox.tsx         # buscador WAI-ARIA
    │   ├── SegmentedControl.tsx        # turno, filtros de Mi avance
    │   ├── Button.tsx                  # primary (tinta), secondary (contorno), saved (marcador)
    │   ├── SubjectLegend.tsx           # lista lateral de Horarios con detalle
    │   ├── ProfessorPicker.tsx         # profesores dentro de cada materia
    │   ├── SavedScheduleCard.tsx       # tarjeta de Guardados
    │   ├── SaveStatus.tsx              # «Cambios guardados»
    │   ├── ToastProvider.tsx           # avisos aria-live con deshacer
    │   ├── BottomActionBar.tsx         # acción principal fija en celular
    │   └── *.css, *.test.tsx
    └── pages/                          # se reescriben sobre los componentes
        ├── LoginPage.tsx               # inicio de sesión (sale de HomePage)
        ├── HomePage.tsx                # tablero de pasos (solo autenticado)
        ├── ProgressPage.tsx            # Mi avance
        ├── PreferencesPage.tsx         # Materias
        ├── SchedulesPage.tsx           # Horarios (?saved=<id>)
        ├── SavedSchedulesPage.tsx      # Guardados
        ├── ProfilePage.tsx             # se adapta al layout
        └── *.test.tsx

docs/database.md                        # SavedSchedule.name editable por su dueño
```

**Structure Decision**: se conservan las páginas y rutas actuales para no romper
enlaces y para que las pruebas existentes sirvan de red mientras se reescriben.
Lo reutilizable va a `components/` (visual) y `lib/` (funciones puras probadas en
aislamiento). El estado compartido entre pestañas vive en un solo provider. Se
eliminan `App.css` e `index.css` al migrar a `styles/` y a los `.css` por
componente. En el backend solo se toca el módulo `saved-schedules/`.

## Design Decisions (resumen)

El detalle con alternativas está en [research.md](./research.md).

1. **CSS plano con tokens** en variables CSS y `data-theme`; un `.css` por
   componente con prefijo `cg-` (R1, R3).
2. **Libre Franklin autoalojada**: no hay peticiones a terceros (R2).
3. **Tema sin destello**: un script en `index.html` fija el tema antes de React;
   por defecto sigue al sistema y la elección manual se recuerda (R3, FR-004).
4. **Color por materia estable y sin choques** con asignación guardada en el
   dispositivo; con más de 9 materias se repiten colores (R4, FR-005).
5. **Presentación pura en `lib/schedule-view.ts`**: barras, huecos, datos clave y
   nombre automático, sin tocar qué combinaciones existen ni su orden (R6, FR-041).
6. **Un provider de datos del alumno**, montado una vez en la raíz autenticada,
   alimenta contadores, Inicio y la marca «Guardado» (R5).
7. **Combobox propio WAI-ARIA**: filtra en el cliente el catálogo del plan (R7).
8. **Deshacer**: guardar es inmediato (deshacer elimina); eliminar se difiere 6 s
   con envío `keepalive` al salir (R8, SC-007).
9. **Marcar en lote** con las operaciones existentes, concurrencia 4 y reversión
   de fallos (R9).
10. **`PATCH /saved-schedules/:id`** acotado al dueño, con 404 que no revela
    existencia (R10, FR-035).
11. **Raíz de rutas `SessionRoot`**: inicio de sesión en `/` para anónimos,
    `AppLayout` con `NavLink` para autenticados, vuelta a la ruta pedida tras
    iniciar sesión o cuando la sesión expira (401), rutas actuales conservadas y
    `?saved=<id>` en Horarios (R11).
12. **Celular < 640 px**: pestañas desplazables, barra de acción fija y calendario
    de un día (R12).
13. **Accesibilidad**: pruebas por roles y auditoría manual de contraste; no se
    agregan herramientas de auditoría a jsdom (R13).

## Complexity Tracking

> Se completa por el cambio de backend dentro de una fase de frontend
> (Principio III, v1.1.0).

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Endpoint nuevo `PATCH /api/saved-schedules/:id` y tipo `RenameScheduleRequest` en una fase de frontend | Los guardados reciben un nombre automático (FR-029) y el alumno necesita poder cambiarlo para distinguirlos (FR-034). La API actual solo guarda, lista y elimina. El responsable del producto eligió la opción B en la clarificación. | Guardar una copia con otro nombre y borrar la original desde el frontend: cambia id y fecha (viola FR-034) y choca con la detección de duplicados. Quitar el renombrado: deja horarios indistinguibles fuera del nombre automático. |
| Dependencia `@fontsource-variable/libre-franklin` | La tipografía es parte de la identidad aprobada y debe cargarse sin terceros. | `<link>` a Google Fonts: envía la IP del alumno a un tercero en cada visita. Fuentes del sistema: pierde la dirección visual elegida. |
