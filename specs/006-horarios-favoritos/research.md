# Research: Guardado de horarios favoritos

**Feature**: `006-horarios-favoritos` | **Date**: 2026-11-29

Decisiones técnicas para implementar US-06 sobre el catálogo (US-01), la
autenticación (US-02) y la generación (US-05). Cada decisión incluye la
alternativa evaluada.

## R1. Persistencia sin migración

- **Decision**: reutilizar `SavedSchedule` (`@@index([userId, createdAt])`) y
  `SavedScheduleItem` (`@@id([savedScheduleId, offeringId])`,
  `onDelete: Restrict` en la FK a `CourseOffering`). Guardar crea el
  `SavedSchedule` y sus `SavedScheduleItem` en una transacción.
- **Rationale**: las tablas ya existen desde la migración inicial y modelan la
  relación "horario → ofertas"; el `Restrict` protege la integridad ante ofertas
  desactivadas (soft delete de US-01).
- **Alternatives considered**: copiar textos/claves en el horario guardado:
  duplica datos y se desincroniza del catálogo.

## R2. Módulo separado `/saved-schedules`

- **Decision**: nuevo dominio `saved-schedules/` con prefijo `/saved-schedules`,
  distinto de `schedules/` (generación).
- **Rationale**: separa cálculo (US-05) de persistencia (US-06) y evita colisionar
  con `POST /schedules/generate`.
- **Alternatives considered**: extender `SchedulesController` con rutas de guardado:
  mezcla responsabilidades en un controlador.

## R3. Reconstrucción desde el catálogo (no snapshot)

- **Decision**: `SavedScheduleItem` solo guarda `offeringId`; al leer se
  reconstruyen materias, secciones, profesores y sesiones desde las ofertas
  actuales, exponiendo `isActive` por sección.
- **Rationale**: FR-007/009 exigen advertir cuando una oferta dejó de estar activa;
  referenciar en lugar de copiar mantiene el horario coherente con el catálogo.
- **Alternatives considered**: snapshot JSON del horario: preserva lo guardado pero
  oculta los cambios del catálogo y contradice FR-007.

## R4. Deduplicación sin columna de firma

- **Decision**: dos horarios son duplicados si comparten el **conjunto** de
  `offeringId` (orden independiente). Al guardar se cargan los horarios del usuario
  con sus `offeringId`, se comparan los conjuntos ordenados y, si coincide, se
  responde `409`.
- **Rationale**: FR-006; con pocos guardados por usuario la comparación en memoria
  es barata y evita una migración.
- **Alternatives considered**: `signature` única por usuario (migración): robusta
  ante concurrencia, pero añade esquema para un caso de bajo volumen; `upsert` por
  firma: mismo costo de esquema.

## R5. Identidad y aislamiento

- **Decision**: `JwtAuthGuard` + `@CurrentUser()`. El `id` del horario en la URL
  solo se usa junto al `userId`; un horario ajeno devuelve `404`.
- **Rationale**: FR-005/SC-004; no filtrar por `userId` permitiría IDOR.
- **Alternatives considered**: `403` para horario ajeno: revela la existencia del
  recurso; `404` es más seguro y simple.

## R6. Contrato de guardado

- **Decision**: `POST /saved-schedules` con `{ name, offeringIds }`. `name` no vacío
  (trim), `offeringIds` no vacío y todos existentes (`404` si falta alguno);
  duplicado → `409`.
- **Rationale**: cubre FR-001/006 y los edge cases de referencias inexistentes.
- **Alternatives considered**: aceptar el `id` de combinación de US-05: acopla el
  contrato de guardado al formato del motor y obliga a re-derivar los `offeringId`.

## R7. Orden determinista

- **Decision**: lista por `createdAt` descendente; secciones de cada horario por
  `Subject.code`; sesiones por día (orden de semana) y `startMin`.
- **Rationale**: estabilidad para tests e2e y UI.
- **Alternatives considered**: orden de inserción de `SavedScheduleItem`: depende de
  la base y no es estable.

## R8. Alcance del MVP

- **Decision**: solo guardar, listar y eliminar. No hay renombrado, reorden o
  compartir. El frontend muestra un botón "Guardar" por combinación y la vista
  "Mis Horarios" con cuadrícula semanal y eliminar.
- **Rationale**: FR-001/003/004; la spec no pide edición ni compartir.
- **Alternatives considered**: CRUD completo con edición: fuera del alcance del MVP.

## R9. Estrategia de pruebas

- **Decision**:
  - **Unitarias** (`saved-schedules.service.spec.ts`, Prisma mockeado): guardar
    crea horario + items, duplicado `409`, `name`/`offeringIds` inválidos, `404` de
    oferta inexistente, listar con `isActive`, eliminar propio/ajeno.
  - **e2e** (`saved-schedules.e2e-spec.ts`, PostgreSQL): guardar, listar, eliminar,
    duplicado, aislamiento entre usuarios y advertencia de oferta inactiva.
  - **Frontend** (`SchedulesPage.test.tsx` + `SavedSchedulesPage.test.tsx`): botón
    Guardar, lista/estado vacío y eliminar.
- **Rationale**: cubre SC-001…SC-005 sin proveedor externo.

## R10. Frontend

- **Decision**: botón "Guardar" por combinación en `SchedulesPage`; página protegida
  `/saved-schedules` con la lista "Mis Horarios", una cuadrícula semanal por horario
  y el botón eliminar; enlace "Mis Horarios" desde la landing.
- **Rationale**: US1–US3 con la menor cantidad de pantallas; reutiliza el contrato
  compartido.
- **Alternatives considered**: vista de detalle por horario: más navegación sin
  beneficio; calendario compartido: no lo pide la spec.
