# Implementation Plan: Filtros y preferencias de horario

**Branch**: `004-filtros-preferencias` | **Date**: 2026-11-16 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-filtros-preferencias/spec.md`

## Summary

El alumno autenticado configura las entradas del motor de horarios (US-05):
elige las materias del próximo semestre (carrito), excluye profesores por materia
y define una preferencia global de turno (mañana/tarde). Todo se persiste por
usuario y queda disponible para la generación de horarios. No se calcula ningún
horario en esta feature.

El esquema Prisma ya contiene `SubjectSelection`, `ProfessorExclusion` y
`User.preferredShift`, así que **no se requiere migración**. El backend expone un
módulo `preferences` (protegido con `JwtAuthGuard`) y una búsqueda de materias en
el catálogo; el frontend agrega una página protegida `/preferences`.

## Technical Context

**Language/Version**: TypeScript 6 (ESM, `strict`), Node.js 24 en CI; 20.19+/22.12+/24+ local.

**Primary Dependencies**: NestJS 12, Prisma 7 + `@prisma/adapter-pg`; React 19 + Vite 8 + `react-router-dom`. Testing: Vitest 4 (`@nestjs/testing`, `supertest`; frontend `@testing-library/react`).

**Storage**: PostgreSQL 17. Sin cambios de esquema: reutiliza `Subject`, `Professor`, `CourseOffering`, `SubjectSelection`, `ProfessorExclusion` y `User.preferredShift`.

**Testing**: unitarias (Nest con Prisma mockeado y React), e2e de backend con PostgreSQL real (dos usuarios para verificar aislamiento). No hay proveedor externo.

**Target Platform**: Servidor Linux (CI/producción) y navegadores modernos; Windows para desarrollo.

**Project Type**: Aplicación web dentro de un monorepo npm (`apps/backend`, `apps/frontend`, `packages/shared`).

**Performance Goals**: búsqueda y lectura de preferencias < 2 s; cada mutación (agregar/quitar/excluir/turno) < 2 s.

**Constraints**: una sola instancia; identidad proveniente del JWT de US-02; un alumno tiene un único plan activo en el MVP; sin roles; sin validación de créditos/prerrequisitos; sin límite de materias en el carrito.

**Scale/Scope**: ~40–60 materias por plan, ~5–15 profesores por materia; 1 pantalla nueva y ~6 endpoints.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Gate | Resultado |
| --- | --- | --- |
| I. TypeScript estricto y contratos compartidos | `SubjectSearchResult`, `PreferencesResponse`, `UpdateShiftRequest`, etc. se declaran en `packages/shared`; backend y frontend los consumen. | **PASS** |
| II. Límites del monorepo | La persistencia y la lógica de preferencias viven en `apps/backend`; el frontend solo consume HTTP + contratos. | **PASS** |
| III. Alcance MVP y simplicidad | Sin migración (tablas ya existen), sin validación académica y sin un selector de plan complejo. | **PASS** |
| IV. Datos versionados y trazables | No hay cambios de esquema; se documenta la semántica de `SubjectSelection`/`ProfessorExclusion`/`preferredShift` en `docs/database.md`. | **PASS** |
| V. Verificación antes de cerrar | Tests unitarios + e2e + frontend, lint y build; CI en verde. | **PASS** |

**Post-design re-check (Phase 1)**: se mantiene en **PASS**. La única decisión
relevante (no validar la relación profesor↔materia en la exclusión) queda
registrada en *Complexity Tracking*.

## Project Structure

### Documentation (this feature)

```text
specs/004-filtros-preferencias/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones técnicas y alternativas
├── data-model.md        # Fase 1: entidades y reglas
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
│   ├── preferences/
│   │   ├── preferences.module.ts
│   │   ├── preferences.controller.ts   # GET/PUT/DELETE /preferences/...
│   │   ├── preferences.service.ts      # selección, exclusiones y turno
│   │   ├── preferences.service.spec.ts
│   │   └── dto/
│   │       └── update-shift.dto.ts
│   ├── catalog/
│   │   ├── catalog.controller.ts       # + GET /catalog/subjects?plan=&q=
│   │   ├── catalog.service.ts          # + searchSubjects
│   │   └── catalog.service.spec.ts
│   └── app.module.ts                   # registra PreferencesModule
├── test/
│   └── preferences.e2e-spec.ts         # aislamiento, idempotencia, 401, 404

packages/shared/src/
├── preferences.ts                      # contratos de preferencias y búsqueda
└── index.ts                            # re-exporta preferences.ts

apps/frontend/
├── src/
│   ├── App.tsx                         # ruta /preferences protegida
│   ├── pages/PreferencesPage.tsx       # búsqueda + carrito + exclusiones + turno
│   ├── pages/PreferencesPage.test.tsx
│   ├── pages/HomePage.tsx              # enlace "Preferencias" cuando hay sesión
│   └── lib/api.ts                      # (sin cambios) apiFetch
└── App.css                             # estilos de la página

docs/database.md                        # semántica de preferencias (ya documentada)
```

**Structure Decision**: se agrega un dominio `preferences/` en el backend, análogo a
`progress/`, que consume el catálogo y la identidad del usuario. La búsqueda de
materias se extiende sobre `catalog/` (lectura del catálogo). El frontend añade una
página protegida `/preferences` y un enlace desde la landing.

## Design Decisions (resumen)

El detalle con alternativas está en [research.md](./research.md).

1. **Sin migración**: `SubjectSelection` (`@@unique([userId, subjectId])`),
   `ProfessorExclusion` (`@@id([userId, subjectId, professorId])`) y
   `User.preferredShift` ya modelan la feature; agregar/quitar = `upsert`/`delete`,
   ambos idempotentes (FR-008, FR-009).
2. **Identidad por JWT**: todos los endpoints de preferencias usan `JwtAuthGuard` +
   `@CurrentUser()`; el `userId` nunca viene del cliente (FR-009, SC-004).
3. **Un módulo `preferences`**: `GET /preferences` devuelve la configuración completa
   (materias, exclusiones y turno) para hidratar la UI y alimentar al motor (FR-010);
   las mutaciones son sub-recursos idempotentes.
4. **Búsqueda en el catálogo**: `GET /catalog/subjects?plan=&q=` filtra `Subject`
   por `code`/`name` (subcadena sin distinguir mayúsculas), ordenado por `clave`, e
   incluye los profesores de cada materia (FR-001 y base de US2).
5. **Turno global**: `PUT /preferences/shift` actualiza `User.preferredShift`
   (`MORNING`/`AFTERNOON`/`ANY`), reutilizando el tipo `Shift` ya compartido (FR-006/007).
6. **Validación mínima**: materia inexistente → `404`; profesor inexistente en una
   exclusión → `404`; `shift` fuera del enum → `400`. No se valida que el profesor
   imparta la materia (YAGNI, ver Complexity Tracking).
7. **Frontend mínimo**: `PreferencesPage` (ruta protegida) con buscador, carrito,
   exclusiones por materia y selector de turno; `apiFetch` ya envía la cookie.

## Complexity Tracking

> Se completa por la decisión de no validar la relación profesor↔materia.

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| No validar que un profesor excluido imparta la materia | FR-008 solo exige rechazar materias/profesores **inexistentes**; una exclusión de un profesor que no imparte la materia es un no-op inofensivo y no rompe invariantes. | Validar `CourseOffering` (profesor ↔ materia): añade una consulta extra por mutación sin resolver un requisito actual; si el catálogo cambia, la exclusión histórica debe conservarse (Principio IV). |
