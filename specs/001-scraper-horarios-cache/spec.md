# Feature Specification: Scraper de horarios con caché

**Feature Branch**: `001-scraper-horarios-cache`

**Created**: 2026-11-06

**Status**: Done

**Input**: Migrado de `.agent/us-01-scraper-horarios.md` — GitHub issue [#4](https://github.com/MiguelAm14/course-grid/issues/4)

## Contexto y alcance

El sistema obtiene la oferta académica del portal del Tec Laguna, la normaliza y
la deja disponible en una caché local para que el resto del producto no dependa
del portal oficial. Esta feature cubre la extracción, la persistencia, la
política de refresco y el diagnóstico de fallos. La consulta pública del
catálogo y el motor de horarios son features posteriores.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Catálogo disponible y actualizado (Priority: P1)

Como sistema, extraigo la oferta académica del portal oficial y la almaceno en
caché para que las demás funcionalidades consulten los datos rápidamente sin
saturar la fuente original.

**Why this priority**: Sin catálogo no existen filtros, motor de horarios ni
horarios guardados. Es la dependencia raíz del MVP.

**Independent Test**: Ejecutar una actualización del catálogo y verificar que las
materias, profesores, secciones y sesiones quedan consultables, junto con la
fecha y hora de la última actualización exitosa.

**Acceptance Scenarios**:

1. **Given** que no hay datos del catálogo o están desactualizados, **When** se
   ejecuta una actualización exitosa, **Then** la oferta queda normalizada
   (materia, clave, profesor, sección, días, horas y salón) y disponible para
   consulta.
2. **Given** una actualización exitosa previa, **When** se consulta el estado
   del catálogo, **Then** se informa la fecha y hora de la última actualización.
3. **Given** que ya existe una actualización exitosa, **When** se ejecuta otra,
   **Then** los registros se actualizan sin duplicar materias, profesores ni
   secciones.
4. **Given** que pasaron 24 horas desde la última actualización exitosa,
   **When** el ciclo automático se ejecuta, **Then** el catálogo se refresca.

---

### User Story 2 - Refresco manual protegido (Priority: P2)

Como usuario autorizado, quiero forzar una actualización del catálogo sin
esperar al ciclo automático, para corregir datos desactualizados de inmediato.

**Why this priority**: Evita esperar hasta 24 horas ante un cambio urgente en la
oferta, pero el sistema funciona sin esta capacidad.

**Independent Test**: Solicitar un refresco manual con y sin autorización y
verificar que solo la solicitud autorizada dispara la actualización.

**Acceptance Scenarios**:

1. **Given** un usuario autenticado y autorizado, **When** solicita un refresco
   manual, **Then** la actualización se inicia y se registra como una nueva
   corrida.
2. **Given** una solicitud sin sesión válida o sin autorización, **When** intenta
   forzar el refresco, **Then** el sistema la rechaza y no modifica el catálogo.

---

### User Story 3 - Diagnóstico de fallos (Priority: P3)

Como responsable del sistema, quiero saber por qué falló una actualización y
conservar la última versión buena, para no dejar el producto sin datos.

**Why this priority**: Mejora la operación y la confianza, pero puede resolverse
manualmente en las primeras versiones.

**Independent Test**: Provocar un fallo de extracción y verificar que la corrida
queda registrada con su causa, que la caché anterior sigue disponible y que la
siguiente actualización exitosa vuelve a dejar el catálogo al día.

**Acceptance Scenarios**:

1. **Given** que el portal no responde o devuelve datos inválidos, **When** se
   ejecuta la actualización, **Then** la corrida se registra como fallida con su
   causa y la última versión exitosa del catálogo permanece disponible.
2. **Given** fallos transitorios de red, **When** se ejecuta la actualización,
   **Then** el sistema reintenta según la política definida antes de declarar la
   corrida como fallida.
3. **Given** una corrida fallida, **When** se revisan los registros, **Then** se
   pueden consultar inicio, fin, resultado y errores de cada operación.

---

### Edge Cases

- **Oferta desaparece del portal**: se marca como inactiva; no se elimina, porque
  un horario guardado puede seguir referenciándola.
- **La misma materia cambia de profesor o de sección**: se crea la nueva oferta y
  se desactiva la anterior, sin romper referencias históricas.
- **El portal devuelve filas duplicadas**: se deduplican por materia, profesor y
  sección antes de persistir.
- **Una sesión tiene horas inválidas** (`fin <= inicio`, fuera de rango o día
  desconocido): se rechaza la fila y se registra el problema; no se corrompe el
  catálogo.
- **El portal cambia de estructura**: la corrida falla de forma controlada y se
  conserva la caché anterior.
- **Dos actualizaciones se disparan a la vez**: solo una puede ejecutarse; la
  otra se rechaza o se ignora para no duplicar trabajo.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST extraer la oferta académica vigente del portal
  oficial, incluyendo plan académico, materia, clave, profesor, sección, días,
  horas y salón.
- **FR-002**: El sistema MUST normalizar y persistir la oferta en el catálogo
  local, conservando la relación entre materia, profesor y sección.
- **FR-003**: El sistema MUST registrar la fecha y hora de la última actualización
  exitosa y exponerla para consulta.
- **FR-004**: El sistema MUST refrescar el catálogo automáticamente cada 24 horas
  desde la última actualización exitosa.
- **FR-005**: El sistema MUST permitir un refresco manual solo a usuarios
  autenticados y autorizados; cualquier otra solicitud MUST ser rechazada sin
  efectos sobre el catálogo.
- **FR-006**: El sistema MUST actualizar de forma idempotente: una misma oferta
  (materia + profesor + sección) no puede duplicarse entre corridas.
- **FR-007**: El sistema MUST marcar como inactivas las ofertas que dejaron de
  aparecer en una corrida exitosa, en lugar de eliminarlas.
- **FR-008**: El sistema MUST conservar la última versión exitosa del catálogo
  cuando una actualización falla.
- **FR-009**: El sistema MUST reintentar fallos transitorios antes de declarar una
  corrida como fallida.
- **FR-010**: El sistema MUST registrar cada corrida con inicio, fin, resultado,
  conteos y causa de error cuando corresponda.
- **FR-011**: Las consultas al catálogo MUST devolver únicamente ofertas activas.
- **FR-012**: El sistema MUST impedir que dos actualizaciones se ejecuten
  simultáneamente.

### Key Entities

- **Plan académico**: plan de estudios de origen; identifica el conjunto de
  materias vigente.
- **Materia**: curso del plan, con clave y créditos cuando la fuente los exponga.
- **Profesor**: docente que imparte una o más ofertas.
- **Oferta**: combinación única de materia, profesor y sección; es la identidad
  estable del catálogo y puede activarse o desactivarse.
- **Sesión de clase**: bloque de una oferta con día, hora de inicio, hora de fin y
  salón.
- **Corrida de actualización**: ejecución del scraper con fecha, resultado,
  conteos y errores; la última corrida exitosa define la vigencia del catálogo.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Una actualización completa del catálogo termina en menos de 5
  minutos sin intervención manual.
- **SC-002**: El catálogo vigente queda disponible para consulta en menos de 1
  segundo.
- **SC-003**: Tras 10 actualizaciones consecutivas no existen ofertas duplicadas
  para la misma materia, profesor y sección.
- **SC-004**: El portal oficial recibe como máximo una extracción automática cada
  24 horas.
- **SC-005**: El 100% de las corridas quedan registradas con fecha, resultado y
  causa de error cuando fallan.
- **SC-006**: Una actualización fallida deja el 100% de la última versión exitosa
  disponible para consulta.

## Assumptions

- La fuente es un único portal institucional y su estructura es estable dentro de
  cada semestre.
- El catálogo se refresca por plan académico; el MVP no requiere segmentación por
  carrera.
- El MVP no define roles de usuario. Se asume que el refresco manual lo ejecuta
  un usuario autenticado autorizado; si se requiere un rol administrativo, se
  resuelve en la spec de autenticación.
- La caché vive en la misma base de datos PostgreSQL del producto; no se agrega
  un almacén externo.
- Los datos de origen pueden venir en español con acentos y `ñ`; se conservan tal
  cual y se almacenan en UTF-8.

## Traceability

- **Historia original**: `.agent/us-01-scraper-horarios.md` (migrada y eliminada).
- **GitHub issue**: [#4](https://github.com/MiguelAm14/course-grid/issues/4)
- **Épica**: 1 — Extracción de Datos y Autenticación ([#3](https://github.com/MiguelAm14/course-grid/issues/3))
- **Project**: [Course Grid #1](https://github.com/users/MiguelAm14/projects/1)
- **Implementación**: PRs [#16](https://github.com/MiguelAm14/course-grid/pull/16),
  [#17](https://github.com/MiguelAm14/course-grid/pull/17),
  [#18](https://github.com/MiguelAm14/course-grid/pull/18) y
  [#19](https://github.com/MiguelAm14/course-grid/pull/19).
- **Depende de**: configuración de base de datos.
- **Bloquea a**: US-03 (avance de materias), US-04 (filtros) y US-05 (motor de
  horarios), que consumen el catálogo.

### Subtareas heredadas

| ID | Subtarea | Estado |
| --- | --- | --- |
| US-01.1 | Script de scraping dentro de un servicio del backend | Hecho — verificado el 2026-10-17 con 36 ofertas |
| US-01.2 | Esquema relacional del catálogo académico | Hecho — `prisma/schema.prisma` + migración inicial |
| US-01.3 | Evitar duplicados al actualizar la caché | Hecho — upsert transaccional y soft delete |
| US-01.4 | Política de caché sobre PostgreSQL (última corrida exitosa) | Hecho — TTL de 24 h y scheduler horario |
| US-01.5 | Manejo de errores y reintentos del scraping | Hecho — backoff exponencial y errores clasificados |
| US-01.6 | Logs detallados de cada operación de scraping | Hecho — `ScrapeRun` y logs estructurados |
