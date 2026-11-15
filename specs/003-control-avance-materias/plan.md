# Implementation Plan: Control visual de avance de materias

**Branch**: `003-control-avance-materias` | **Date**: 2026-11-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-control-avance-materias/spec.md`

## Summary

Agregar el control **visual** de avance: el alumno autenticado ve la retícula de
materias de su plan y puede marcar/desmarcar las que ya acreditó. El estado se
persiste por usuario en la tabla existente `ApprovedSubject` y se recupera en
sesiones posteriores. No hay validación de prerrequisitos, créditos ni cadenas.

El esquema Prisma ya contiene `ApprovedSubject` (`(userId, subjectId)`) y `User`,
así que **no se requiere una migración nueva**. El backend expone dos endpoints
protegidos con `JwtAuthGuard` y el frontend agrega una página protegida `/progress`
con una lista de materias y un control de aprobación por fila.

## Technical Context

**Language/Version**: TypeScript 6 (ESM, `strict`), Node.js 24 en CI; 20.19+/22.12+/24+ local.

**Primary Dependencies**: NestJS 12, `@nestjs/config`, `@nestjs/jwt` (ya presente), Prisma 7 + `@prisma/adapter-pg`; frontend React 19 + Vite 8 + `react-router-dom`. Testing: Vitest 4 (`@nestjs/testing`, `supertest`; frontend `@testing-library/react`).

**Storage**: PostgreSQL 17. Sin cambios de esquema: reutiliza `Subject`, `User` y `ApprovedSubject`.

**Testing**: unitarias (Nest con Prisma mockeado y React), e2e de backend con PostgreSQL real; no hay dependencias externas (Google no interviene).

**Target Platform**: Servidor Linux (CI/producción) y navegadores modernos; Windows para desarrollo.

**Project Type**: Aplicación web dentro de un monorepo npm (`apps/backend`, `apps/frontend`, `packages/shared`).

**Performance Goals**: retícula completa < 2 s (SC-003); marcar/desmarcar < 2 s por acción (SC-001).

**Constraints**: una sola instancia; identidad proveniente del JWT de US-02; un alumno tiene un único plan activo en el MVP; sin roles; sin validación académica.

**Scale/Scope**: ~40–60 materias por plan, 2 endpoints de lectura/escritura y 1 pantalla nueva.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Gate | Resultado |
| --- | --- | --- |
| I. TypeScript estricto y contratos compartidos | `ProgressSubject`/`ProgressResponse`/`ApprovalResponse` se declaran en `packages/shared`; backend y frontend los consumen. | **PASS** |
| II. Límites del monorepo | La persistencia y la lógica de avance viven en `apps/backend`; el frontend solo consume HTTP + contratos. | **PASS** |
| III. Alcance MVP y simplicidad | Sin migración, sin validación de prerrequisitos/créditos (FR-007) y sin un selector de plan complejo; se reutiliza `ApprovedSubject`. | **PASS** |
| IV. Datos versionados y trazables | No hay cambios de esquema; se documenta la semántica de `ApprovedSubject` en `docs/database.md`. | **PASS** |
| V. Verificación antes de cerrar | Tests unitarios + e2e + frontend, lint y build; CI en verde. | **PASS** |

**Post-design re-check (Phase 1)**: se mantiene en **PASS**. La única decisión
relevante (filtro por `plan` en lugar de una asociación `User → AcademicPlan`)
queda registrada en *Complexity Tracking*.

## Project Structure

### Documentation (this feature)

```text
specs/003-control-avance-materias/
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
│   ├── progress/
│   │   ├── progress.module.ts
│   │   ├── progress.controller.ts        # GET /progress/subjects, PUT /progress/subjects/:id/approval
│   │   ├── progress.service.ts           # lectura + marcar/desmarcar idempotente
│   │   ├── progress.service.spec.ts
│   │   └── dto/update-approval.dto.ts
│   ├── app.module.ts                     # registra ProgressModule
│   └── auth/                             # (sin cambios) JwtAuthGuard + CurrentUser
├── test/
│   └── progress.e2e-spec.ts              # aislamiento, idempotencia, 401, 404

packages/shared/src/
├── progress.ts                           # ProgressSubject, ProgressResponse, ApprovalResponse
└── index.ts                              # re-exporta progress.ts

apps/frontend/
├── src/
│   ├── App.tsx                           # ruta /progress protegida + enlace
│   ├── pages/ProgressPage.tsx            # retícula con toggle por materia
│   ├── pages/ProgressPage.test.tsx
│   ├── pages/HomePage.tsx                # enlace "Mi avance" cuando hay sesión
│   ├── lib/api.ts                        # (sin cambios) apiFetch
│   └── auth/                             # (sin cambios)
└── App.css                               # estilos mínimos de la retícula

docs/database.md                          # semántica de ApprovedSubject (ya documentada)
```

**Structure Decision**: se agrega un dominio `progress/` en el backend, análogo a
`catalog/`, que consume el catálogo y la identidad del usuario. El frontend añade
una página protegida `/progress` y un enlace desde la landing. Los contratos
nuevos viven en `packages/shared/src/progress.ts`.

## Design Decisions (resumen)

El detalle con alternativas está en [research.md](./research.md).

1. **Sin migración**: `ApprovedSubject` ya modela la relación `(userId, subjectId)`;
   marcar = `upsert`, desmarcar = `deleteMany`, ambos idempotentes (FR-006).
2. **Identidad por JWT**: los endpoints usan `JwtAuthGuard` + `@CurrentUser()`; el
   `userId` nunca se toma del cuerpo ni de la URL (FR-004, SC-004).
3. **Filtro por `plan`**: `GET /progress/subjects?plan=` lista las materias de un
   plan con su estado de aprobación. No se agrega `User.planId`; el frontend usa
   el primer plan del catálogo (MVP de un solo plan).
4. **Contrato de aprobación**: `PUT /progress/subjects/:id/approval` con
   `{ approved: boolean }` devuelve `{ subjectId, approved }`; `404` si la materia
   no existe.
5. **Frontend mínimo**: `ProgressPage` (ruta protegida) con lista y un toggle por
   materia; `apiFetch` ya envía la cookie de sesión.
6. **Pruebas sin proveedor externo**: unitarias del servicio con Prisma mockeado,
   e2e contra PostgreSQL (dos usuarios para verificar aislamiento) y tests de
   componente con `fetch` mockeado.

## Complexity Tracking

> Se completa por la decisión de no modelar la relación usuario → plan.

| Violation | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| Filtrar la retícula por `plan` en la query en vez de persistir `User.planId` | FR-001 pide "el plan del alumno", pero el esquema no asocia usuario con plan y el MVP tiene un único plan activo; agregar `User.planId` exigiría migración + UI de selección. | Persistir `User.planId`: añade esquema y un flujo de selección que el MVP no necesita; `ApprovedSubject` ya aísla el avance por usuario. Listar todas las materias sin filtro: mezclaría planes si algún día hay varios. |
