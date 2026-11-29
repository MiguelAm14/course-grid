# Implementation Plan: Guardado de horarios favoritos

**Branch**: `006-horarios-favoritos` | **Date**: 2026-11-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/006-horarios-favoritos/spec.md`

## Summary

Después de generar combinaciones (US-05), el alumno puede guardar las que le
gustaron, consultarlas en "Mis Horarios" y eliminarlas. Cada horario guardado
referencia sus ofertas y se reconstruye desde el catálogo actual, de modo que una
oferta desactivada se muestra con advertencia sin romper la vista.

El esquema ya contiene `SavedSchedule` y `SavedScheduleItem`, así que **no se
requiere migración**. El backend expone un módulo `saved-schedules` (protegido con
`JwtAuthGuard`) con `POST/GET/DELETE /saved-schedules`; el frontend añade el botón
"Guardar" en `SchedulesPage` y una página "Mis Horarios".

## Technical Context

**Language/Version**: TypeScript 6 (ESM, `strict`), Node.js 24 en CI; 20.19+/22.12+/24+ local.

**Primary Dependencies**: NestJS 12, Prisma 7 + `@prisma/adapter-pg`; React 19 + Vite 8 + `react-router-dom`. Testing: Vitest 4 (`@nestjs/testing`, `supertest`; frontend `@testing-library/react`).

**Storage**: PostgreSQL 17. Sin cambios de esquema: reutiliza `SavedSchedule`, `SavedScheduleItem`, `CourseOffering`, `ClassSession`, `Subject` y `Professor`.

**Testing**: unitarias (servicio con Prisma mockeado, controlador), e2e de backend con PostgreSQL (guardar/listar/eliminar, duplicados, aislamiento, oferta inactiva) y frontend (botón Guardar, "Mis Horarios", eliminar). No hay proveedor externo.

**Target Platform**: Servidor Linux (CI/producción) y navegadores modernos; Windows para desarrollo.

**Project Type**: Aplicación web dentro de un monorepo npm (`apps/backend`, `apps/frontend`, `packages/shared`).

**Performance Goals**: guardar < 1 s (SC-001); listar y eliminar < 2 s.

**Constraints**: una sola instancia; identidad proveniente del JWT de US-02; horarios privados; sin límite de guardados en el MVP.

**Scale/Scope**: pocos horarios guardados por usuario; 3 endpoints y 1 pantalla nueva + botón en `SchedulesPage`.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Gate | Resultado |
| --- | --- | --- |
| I. TypeScript estricto y contratos compartidos | `SavedScheduleSection`, `SavedScheduleResponse`, `SaveScheduleRequest` se declaran en `packages/shared`; backend y frontend los consumen. | **PASS** |
| II. Límites del monorepo | La persistencia vive en el backend; el frontend solo consume HTTP + contratos. | **PASS** |
| III. Alcance MVP y simplicidad | Sin migración, sin edición/renombrado (solo guardar/listar/eliminar), deduplicación sin columna de firma. | **PASS** |
| IV. Datos versionados y trazables | No hay cambios de esquema; la semántica de `SavedSchedule`/`SavedScheduleItem` se documenta en `docs/database.md`. | **PASS** |
| V. Verificación antes de cerrar | Tests unitarios + e2e + frontend, lint y build; CI en verde. | **PASS** |

**Post-design re-check (Phase 1)**: se mantiene en **PASS**. La deduplicación sin
columna de firma se justifica en *Complexity Tracking*.

## Project Structure

### Documentation (this feature)

```text
specs/006-horarios-favoritos/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones técnicas y alternativas
├── data-model.md        # Fase 1: entidades (lectura/escritura) y reglas
├── quickstart.md        # Fase 1: validación end-to-end
├── contracts/
│   ├── openapi.yaml     # Contrato HTTP de los endpoints
│   └── shared-types.md  # Tipos que se agregan a packages/shared
└── tasks.md             # Fase 2: generado por /speckit.tasks
```

### Source Code (repository root)

```text
apps/backend/
├── src/
│   ├── saved-schedules/
│   │   ├── saved-schedules.module.ts
│   │   ├── saved-schedules.controller.ts   # POST/GET/DELETE /saved-schedules
│   │   ├── saved-schedules.service.ts      # guardar/listar/eliminar + duplicados
│   │   ├── saved-schedules.service.spec.ts
│   │   └── dto/save-schedule.dto.ts
│   ├── common/time.ts                      # formatMinutes + weekday labels (reutilizable)
│   └── app.module.ts                       # registra SavedSchedulesModule
├── test/
│   └── saved-schedules.e2e-spec.ts         # CRUD, duplicados, aislamiento, inactivas

packages/shared/src/
├── saved-schedules.ts                      # SaveScheduleRequest, SavedScheduleResponse, ...
└── index.ts                                # re-exporta saved-schedules.ts

apps/frontend/
├── src/
│   ├── App.tsx                             # ruta /saved-schedules protegida
│   ├── pages/SchedulesPage.tsx             # + botón "Guardar" por combinación
│   ├── pages/SavedSchedulesPage.tsx        # "Mis Horarios" (lista + cuadrícula + eliminar)
│   ├── pages/SavedSchedulesPage.test.tsx
│   ├── pages/SchedulesPage.test.tsx        # + test del botón Guardar
│   ├── pages/HomePage.tsx                  # enlace "Mis Horarios"
│   └── App.css                             # cuadrícula semanal y lista
└── App.css

docs/database.md                            # semántica de SavedSchedule (ya documentada)
```

**Structure Decision**: se agrega el dominio `saved-schedules/` en el backend,
separado de `schedules/` (generación) para no mezclar persistencia con cálculo. El
prefijo `/saved-schedules` evita colisionar con `/schedules/generate`.

## Design Decisions (resumen)

El detalle con alternativas está en [research.md](./research.md).

1. **Sin migración**: `SavedSchedule` + `SavedScheduleItem` ya modelan la feature;
   el guardado crea un `SavedSchedule` y sus `SavedScheduleItem` (referencias a
   `CourseOffering`).
2. **Reconstrucción desde el catálogo**: el horario guardado no copia textos; al
   leerlo se reconstruyen materias/secciones/sesiones desde las ofertas actuales,
   de modo que una oferta desactivada se muestra con `isActive: false` (FR-007/009).
3. **Deduplicación sin columna de firma**: dos horarios son el mismo si comparten el
   conjunto de `offeringId` (orden independiente); el servicio lo detecta comparando
   los existentes del usuario y responde `409` (FR-006).
4. **Identidad por JWT**: `JwtAuthGuard` + `@CurrentUser()`; eliminar/ver horarios de
   otro usuario devuelve `404` (no se filtra el `id` de nadie más) (FR-005, SC-004).
5. **Contrato de guardado**: `POST /saved-schedules` con `{ name, offeringIds }`;
   `name` no vacío, `offeringIds` no vacío y existentes (`404` si falta alguno).
6. **Orden determinista**: lista por `createdAt` descendente; secciones por `clave`;
   sesiones por día/hora.
7. **Frontend**: botón "Guardar" en cada combinación de `SchedulesPage` y página
   protegida `/saved-schedules` con lista, cuadrícula semanal y eliminar.
8. **Sin edición**: el MVP solo guarda, lista y elimina (no renombra ni reordena).

## Complexity Tracking

> Se completa por la decisión de no agregar una columna de firma para deduplicar.

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Detectar duplicados comparando los `offeringId` de los horarios existentes en vez de una columna `signature` | FR-006 pide evitar duplicados; el usuario tiene pocos horarios, así que comparar conjuntos en memoria es barato y evita una migración. | Columna `signature String` + `@@unique([userId, signature])`: requiere migración y duplica una derivación que se puede calcular al vuelo (Principio IV). |
