# Research: Filtros y preferencias de horario

**Feature**: `004-filtros-preferencias` | **Date**: 2026-11-16

Decisiones técnicas para implementar US-04 sobre el catálogo (US-01), la
autenticación (US-02) y el avance visual (US-03). Cada decisión incluye la
alternativa evaluada.

## R1. Persistencia sin migración

- **Decision**: reutilizar `SubjectSelection` (`@@unique([userId, subjectId])`),
  `ProfessorExclusion` (`@@id([userId, subjectId, professorId])`) y
  `User.preferredShift` (`Shift` con default `ANY`). Agregar = `upsert` por la
  clave natural; quitar = `delete`/`deleteMany`; ambos idempotentes.
- **Rationale**: las tres tablas/columnas se crearon en la migración inicial y
  modelan exactamente FR-003/FR-005/FR-007.
- **Alternatives considered**:
  - Tablas nuevas o columnas JSON: duplican lo existente.
  - `SubjectSelection` como array en `User`: rompe la normalización y complica
    el aislamiento por usuario.

## R2. Un módulo `preferences` con lectura agregada

- **Decision**: `GET /preferences` devuelve la configuración completa
  (`selectedSubjects`, `exclusions`, `shift`). Las mutaciones son sub-recursos:
  `PUT/DELETE /preferences/subjects/:subjectId`,
  `PUT/DELETE /preferences/subjects/:subjectId/exclusions/:professorId` y
  `PUT /preferences/shift`.
- **Rationale**: una sola lectura hidrata la UI **y** satisface FR-010 (exponer
  las preferencias al motor), sin obligar al frontend a múltiples llamadas.
- **Alternatives considered**:
  - Endpoints separados por entidad (`/selections`, `/exclusions`, `/shift`):
    más verbos HTTP sin ganancia funcional y sin una lectura unificada para US-05.
  - `GET /preferences` por partes: multiplica las llamadas del frontend.

## R3. Búsqueda de materias en el catálogo

- **Decision**: `GET /catalog/subjects?plan=<code>&q=<texto>` filtra `Subject`
  por `code` o `name` (subcadena, sin distinguir mayúsculas/accentos) dentro del
  plan, ordenado por `clave`; cada resultado incluye `profesores` (id + nombre)
  derivados de sus `CourseOffering` activos.
- **Rationale**: FR-001 pide buscar por clave y nombre; incluir los profesores
  permite a US2 construir la UI de exclusión sin otra llamada.
- **Alternatives considered**:
  - Reutilizar `GET /catalog/offerings` y filtrar en el cliente: mezcla
    ofertas/secciones con materias y no escala con el catálogo.
  - Endpoint de búsqueda en `preferences`: la búsqueda es una lectura del
    catálogo, no una preferencia; vive en `catalog`.

## R4. Idempotencia de las mutaciones

- **Decision**: `PUT` de agregar hace `upsert` (no duplica por la clave única);
  `DELETE` de quitar elimina sobre cero filas sin error. Ambos responden `200`
  (o `204` para los `DELETE`) con el estado resultante.
- **Rationale**: FR-008 y el doble clic exigen operaciones idempotentes; la clave
  única ya lo garantiza a nivel de base.
- **Alternatives considered**: `POST` + `DELETE` con estado previo obligatorio:
  más acoplamiento y posibilidad de carreras.

## R5. Identidad y aislamiento

- **Decision**: `JwtAuthGuard` resuelve la sesión y `@CurrentUser()` provee el
  `id`. Toda lectura/escritura se filtra por ese `userId`; los identificadores de
  la URL solo referencian materias/profesores.
- **Rationale**: FR-009/SC-004 exigen que nadie lea ni modifique preferencias
  ajenas; derivar la identidad del token elimina el IDOR.
- **Alternatives considered**: aceptar `userId` en el cuerpo/URL (permite acceder
  a preferencias ajenas); guard de pertenencia por recurso (no hay recurso
  propietario más allá de las propias filas).

## R6. Validación mínima

- **Decision**:
  - `plan` ausente/vacío en la búsqueda → `400`.
  - Materia inexistente en selección o exclusión → `404`.
  - Profesor inexistente en una exclusión → `404`.
  - `shift` fuera de `{ MORNING, AFTERNOON, ANY }` → `400`.
  - Sin sesión / token inválido / expirado → `401`.
  - `subjectId`/`professorId` no UUID → `400` (validación del pipe).
- **Rationale**: cubre FR-008 sin lógica adicional; el mensaje de "cero
  combinaciones" por turno incompatible corresponde a US-05.
- **Alternatives considered**: validar que el profesor imparta la materia: no lo
  exige FR-008 y añade una consulta por mutación (ver plan, Complexity Tracking).

## R7. Preferencia de turno

- **Decision**: reutilizar el tipo `Shift` (`MORNING`/`AFTERNOON`/`ANY`) ya
  expuesto en `AuthUser.preferredShift`; `PUT /preferences/shift` actualiza
  `User.preferredShift` y devuelve el valor resultante.
- **Rationale**: FR-006/007; el campo ya existe y `AuthUser` ya lo transporta, así
  que solo falta el endpoint de escritura.
- **Alternatives considered**: enum nuevo por materia: la spec fija el turno como
  preferencia **global** (Assumptions).

## R8. Búsqueda por subcadena y alcance

- **Decision**: `q` es opcional; si viene vacío se listan todas las materias del
  plan. La coincidencia es `contains` sobre `code` o `name`, en modo
  insensible a mayúsculas (el driver de PostgreSQL ya lo hace por defecto en
  `mode: 'insensitive'`).
- **Rationale**: permite el caso "ver todo" del carrito y la búsqueda parcial,
  con una sola regla.
- **Alternatives considered**: `q` obligatorio: impide mostrar el catálogo completo
  para poblar el carrito.

## R9. Estrategia de pruebas

- **Decision**:
  - **Unitarias backend** (`preferences.service.spec.ts`, Prisma mockeado):
    lectura agregada, agregar/quitar selección idempotente, exclusiones
    idempotentes, turno, `404` y filtro por `userId`.
  - **Unitarias backend** (`catalog.service.spec.ts`): `searchSubjects` filtra por
    plan y por `q`, ordena por `clave` e incluye profesores.
  - **e2e** (`preferences.e2e-spec.ts`, PostgreSQL): sembrar catálogo y dos
    usuarios; aislamiento, idempotencia, `401`/`404`/`400`.
  - **Frontend** (`PreferencesPage.test.tsx`, jsdom + fetch mockeado): búsqueda,
    agregar/quitar, exclusiones y turno.
- **Rationale**: cubre SC-001…SC-005 sin proveedor externo.

## R10. Frontend mínimo

- **Decision**: una sola página protegida `/preferences` que consolida: buscador de
  materias, carrito con agregar/quitar, exclusiones por materia seleccionada y
  selector de turno. Enlace "Preferencias" desde la landing cuando hay sesión.
- **Rationale**: FR-002/004/006 con la menor cantidad de pantallas; evita una
  pantalla por historia.
- **Alternatives considered**: tres pantallas separadas: más navegación sin
  beneficio; un formulario complejo con estado global (React Query/Redux):
  complejidad innecesaria para el MVP.
