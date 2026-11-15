# Research: Control visual de avance de materias

**Feature**: `003-control-avance-materias` | **Date**: 2026-11-15

Decisiones técnicas para implementar US-03 sobre el catálogo (US-01) y la
autenticación (US-02). Cada decisión incluye la alternativa evaluada.

## R1. Persistencia sin migración

- **Decision**: reutilizar `ApprovedSubject` (`@@id([userId, subjectId])`,
  `onDelete: Cascade` en ambas FK). Marcar = `upsert` por la clave compuesta;
  desmarcar = `deleteMany` por `(userId, subjectId)`.
- **Rationale**: la tabla ya se creó en la migración inicial y modela exactamente
  la relación "materia acreditada por un usuario" de FR-003.
- **Alternatives considered**:
  - Campo `approved` en una tabla nueva: duplica lo existente.
  - `boolean` en `SubjectSelection`: mezcla el carrito de US-04 con el avance.

## R2. Idempotencia de marcar/desmarcar

- **Decision**: `PUT /progress/subjects/:id/approval` con `{ approved }`. Marcar una
  materia ya marcada no cambia nada (upsert); desmarcar una no marcada tampoco
  (deleteMany sobre cero filas). Ambas responden `200` con el estado resultante.
- **Rationale**: FR-006 y el edge case de doble clic piden operaciones idempotentes;
  `upsert`/`deleteMany` lo garantizan sin transacciones.
- **Alternatives considered**:
  - `POST` de "marcar" + `DELETE` de "desmarcar" por separado: más endpoints y
    obliga al cliente a conocer el estado previo.
  - `PATCH` con diff: complejidad innecesaria.

## R3. Identidad y aislamiento

- **Decision**: `JwtAuthGuard` resuelve la sesión y `@CurrentUser()` provee el
  `id`. Toda lectura/escritura se filtra por ese `userId`; el `subjectId` solo
  identifica la materia. No hay parámetro de usuario en la API.
- **Rationale**: FR-004/SC-004 exigen que nadie lea ni modifique el avance de otro;
  derivar la identidad del token elimina la posibilidad de IDOR.
- **Alternatives considered**:
  - Aceptar `userId` en el cuerpo/URL: permite acceder al avance ajeno.
  - Guard de pertenencia por recurso: no hay recurso propietario más allá del
    propio `ApprovedSubject`.

## R4. Asociación usuario → plan

- **Decision**: la retícula se filtra por `plan` (query param), igual que el
  catálogo. El frontend usa el primer plan de `GET /catalog/plans` (MVP de un solo
  plan). `ApprovedSubject` es por usuario, independiente del plan.
- **Rationale**: la spec asume "un solo plan activo" y no pide elegir plan; no se
  agrega `User.planId` ni una UI de selección.
- **Alternatives considered**:
  - `User.planId` (migración): correcto a largo plazo, pero añade esquema y un
    flujo de selección fuera del alcance visual de US-03.
  - Listar materias de todos los planes: mezclaría planes cuando existan varios.

## R5. Forma de la retícula

- **Decision**: `GET /progress/subjects?plan=<code>` devuelve
  `{ plan, subjects: [{ subjectId, clave, materia, creditos, approved }] }`,
  ordenado por `clave`. `creditos` se expone tal cual (`null` si el catálogo no lo
  trae).
- **Rationale**: FR-001 y FR-005; el frontend solo necesita el estado booleano para
  diferenciar aprobada/pendiente.
- **Alternatives considered**:
  - Devolver el modelo Prisma: filtra la base y rompe el Principio II.
  - Agrupar por semestre: el catálogo no expone semestre; fuera de alcance.

## R6. Errores y estados

- **Decision**:
  - Sin sesión o token inválido → `401` (`JwtAuthGuard`).
  - Materia inexistente (`subjectId` desconocido) → `404`.
  - Sesión expirada al guardar → `401`; el frontend conserva el estado local y
    redirige al login.
  - La materia desaparecida del plan vigente no rompe la vista: la consulta une
    `Subject` existentes y conserva los `ApprovedSubject` históricos.
- **Rationale**: cubre los edge cases de la spec sin lógica adicional.
- **Alternatives considered**: borrar `ApprovedSubject` de materias ausentes:
  perdería historial y no aporta valor.

## R7. Contratos compartidos

- **Decision**: agregar `packages/shared/src/progress.ts` con `ProgressSubject`,
  `ProgressResponse`, `UpdateApprovalRequest` y `ApprovalResponse`; re-exportar
  desde `index.ts`.
- **Rationale**: Principio I; backend y frontend comparten la forma exacta.
- **Alternatives considered**: tipos duplicados en cada workspace (prohibido).

## R8. Estrategia de pruebas

- **Decision**:
  - **Unitarias backend** (`progress.service.spec.ts`, Prisma mockeado): listado con
    banderas, marcar crea/upsert, desmarcar borra, idempotencia, `404`, filtro por
    `userId`.
  - **e2e** (`progress.e2e-spec.ts`, PostgreSQL): sembrar catálogo y dos usuarios;
    el usuario A marca; A ve `approved`, B ve `false`; B no puede alterar el avance
    de A; doble marca no duplica; `401` sin sesión; `404` materia inexistente.
  - **Frontend** (`ProgressPage.test.tsx`, jsdom + fetch mockeado): renderiza la
    lista y el toggle llama al endpoint.
- **Rationale**: cubre SC-001…SC-004 sin proveedor externo (Google no interviene).
- **Alternatives considered**: solo e2e (frágil); solo manual (no cubre regresiones).

## R9. Frontend mínimo

- **Decision**: `ProgressPage` bajo `ProtectedRoute`; al montar obtiene el primer
  plan de `/catalog/plans` y luego `/progress/subjects?plan=`. Cada fila tiene un
  checkbox/toggle que hace `PUT .../approval` y actualiza el estado optimista.
  Enlace "Mi avance" desde la landing cuando hay sesión.
- **Rationale**: FR-002/FR-005 con la menor cantidad de pantallas y dependencias.
- **Alternatives considered**: una pantalla de perfil ampliada: mezcla avance con
  identidad y complica US-04; vista en cuadrícula por semestre: el catálogo no
  expone semestre.

## R10. Sin migración ni seed

- **Decision**: no se modifica `schema.prisma`; no hay seed (las materias vienen
  del scraper y el avance lo crea el usuario).
- **Rationale**: Principio IV; el esquema inicial ya soporta la feature.
- **Alternatives considered**: seed de materias de ejemplo: acopla datos al código.
