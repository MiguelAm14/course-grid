# Implementation Plan: Algoritmo de generación sin empalmes

**Branch**: `005-algoritmo-sin-empalmes` | **Date**: 2026-11-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-algoritmo-sin-empalmes/spec.md`

## Summary

Núcleo del producto: a partir de las materias seleccionadas y las preferencias del
alumno (US-04), el backend calcula todas las combinaciones de secciones que no se
empalman en día y hora, respetando exclusiones de profesores y la preferencia de
turno. El resultado se entrega al frontend mediante un contrato compartido; el
guardado de horarios es US-06.

No hay cambios de esquema: la generación es una lectura sobre `SubjectSelection`,
`ProfessorExclusion`, `User.preferredShift` y el catálogo activo
(`CourseOffering` + `ClassSession`). El backend expone `POST /schedules/generate`
(protegido con `JwtAuthGuard`) y el frontend agrega una página protegida
`/schedules` para generar y visualizar las combinaciones.

## Technical Context

**Language/Version**: TypeScript 6 (ESM, `strict`), Node.js 24 en CI; 20.19+/22.12+/24+ local.

**Primary Dependencies**: NestJS 12, Prisma 7 + `@prisma/adapter-pg`; React 19 + Vite 8 + `react-router-dom`. Testing: Vitest 4 (`@nestjs/testing`, `supertest`; frontend `@testing-library/react`).

**Storage**: PostgreSQL 17. Sin cambios de esquema: lee `SubjectSelection`, `ProfessorExclusion`, `User.preferredShift`, `CourseOffering` y `ClassSession`.

**Testing**: unitarias del motor (funciones puras) y del controlador (Prisma mockeado); e2e de backend con PostgreSQL (catálogo sembrado con sesiones); frontend con `fetch` mockeado. No hay proveedor externo.

**Target Platform**: Servidor Linux (CI/producción) y navegadores modernos; Windows para desarrollo.

**Project Type**: Aplicación web dentro de un monorepo npm (`apps/backend`, `apps/frontend`, `packages/shared`).

**Performance Goals**: generación para 5–7 materias < 5 s (SC-003); respuesta vacía con explicación < 2 s (SC-004).

**Constraints**: una sola instancia; identidad proveniente del JWT de US-02; la única restricción de validez es el empalme (sin créditos/prerrequisitos); resultados deterministas (FR-009).

**Scale/Scope**: ~5–7 materias seleccionadas, 1–5 secciones activas por materia; 1 endpoint y 1 pantalla nueva.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Gate | Resultado |
| --- | --- | --- |
| I. TypeScript estricto y contratos compartidos | `ScheduleSection`, `ScheduleCombination`, `ScheduleGenerationResponse` se declaran en `packages/shared`; backend y frontend los consumen. | **PASS** |
| II. Límites del monorepo | La combinatoria y el cálculo viven en el backend; el frontend solo consume HTTP + contratos. | **PASS** |
| III. Alcance MVP y simplicidad | Sin migración, sin validación de créditos/prerrequisitos, motor de empalmes como funciones puras. | **PASS** |
| IV. Datos versionados y trazables | No hay cambios de esquema; la semántica del motor se documenta en `docs/database.md` (sin migración). | **PASS** |
| V. Verificación antes de cerrar | Tests unitarios del motor + e2e + frontend, lint y build; CI en verde. | **PASS** |

**Post-design re-check (Phase 1)**: se mantiene en **PASS**. La única decisión
relevante (enumerar todo antes de limitar) queda registrada en *Complexity
Tracking*.

## Project Structure

### Documentation (this feature)

```text
specs/005-algoritmo-sin-empalmes/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones técnicas y alternativas
├── data-model.md        # Fase 1: entidades (lectura) y reglas
├── quickstart.md        # Fase 1: validación end-to-end
├── contracts/
│   ├── openapi.yaml     # Contrato HTTP del endpoint
│   └── shared-types.md  # Tipos que se agregan a packages/shared
└── tasks.md             # Fase 2: generado por /speckit.tasks
```

### Source Code (repository root)

```text
apps/backend/
├── src/
│   ├── schedules/
│   │   ├── schedules.module.ts
│   │   ├── schedules.controller.ts     # POST /schedules/generate
│   │   ├── schedules.service.ts        # lee preferencias + catálogo, llama al motor
│   │   ├── schedule-engine.ts          # funciones puras (empalme, filtros, combinatoria)
│   │   ├── schedule-engine.spec.ts
│   │   ├── schedules.service.spec.ts
│   │   └── dto/generate-schedules.dto.ts
│   └── app.module.ts                   # registra SchedulesModule
├── test/
│   └── schedules.e2e-spec.ts           # combinaciones, filtros, determinismo, vacíos

packages/shared/src/
├── schedules.ts                        # ScheduleSection, ScheduleCombination, ...
└── index.ts                            # re-exporta schedules.ts

apps/frontend/
├── src/
│   ├── App.tsx                         # ruta /schedules protegida
│   ├── pages/SchedulesPage.tsx         # generar + listar + estado vacío
│   ├── pages/SchedulesPage.test.tsx
│   ├── pages/HomePage.tsx              # enlace "Horarios" cuando hay sesión
│   └── App.css                         # estilos de resultados
└── App.css

docs/database.md                        # (sin migración) semántica del motor
```

**Structure Decision**: se agrega un dominio `schedules/` en el backend, análogo a
`progress/` y `preferences/`, que consume el catálogo y las preferencias. El motor
es un módulo de funciones puras (`schedule-engine.ts`) separado del servicio, para
testearlo sin Prisma.

## Design Decisions (resumen)

El detalle con alternativas está en [research.md](./research.md).

1. **Sin migración**: la generación es una lectura sobre el catálogo activo y las
   preferencias; no se persiste nada (eso es US-06).
2. **Motor puro**: `schedule-engine.ts` expone `overlaps`, `applyShift`, `applyExclusions`
   y `generateCombinations` como funciones puras; el servicio solo orquesta Prisma.
3. **Entrada**: `POST /schedules/generate` lee las preferencias del usuario
   (`GET /preferences` internamente) y las ofertas activas de las materias
   seleccionadas; el cuerpo solo permite `limit` opcional.
4. **Empalme**: dos sesiones se empalman si comparten día y sus intervalos de
   minutos (`[startMin, endMin)`) se intersectan.
5. **Turno**: mañana = `startMin < 720` (12:00), tarde = `startMin >= 720`; una
   sección que cruza el mediodía se clasifica por su hora de inicio.
6. **Filtros**: se excluyen las secciones cuyo profesor fue descartado para esa
   materia y se ignoran las ofertas `isActive = false` (FR-008).
7. **Determinismo**: materias ordenadas por `clave`, secciones por `(seccion, profesor)`
   y combinaciones por la secuencia de sus `offeringId` (FR-009, SC-005).
8. **Límite**: `limit` (default 50) corta la lista; `total` informa el conjunto
   completo y `truncated` indica que hay más (FR-010).
9. **Resultado vacío**: `emptyReason` explica la causa (materia sin ofertas activas,
   condiciones demasiado estrictas, etc.); selección vacía → `400` (FR-011).
10. **Frontend mínimo**: `SchedulesPage` (ruta protegida) con botón "Generar", lista
    de combinaciones y estado vacío accionable.

## Complexity Tracking

> Se completa por la decisión de enumerar todo antes de limitar.

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Enumerar todas las combinaciones antes de aplicar `limit` | FR-010 exige informar el **total disponible**, que solo se conoce enumerando; el catálogo típico (≤7 materias, ≤5 secciones) hace el conteo barato (SC-003). | Cortar la búsqueda en `limit` sin total: no cumple "informar el total disponible" (FR-010). Paginación por cursor: complejidad innecesaria para el MVP. |
