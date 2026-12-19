# Feature Specification: Control visual de avance de materias

**Feature Branch**: `003-control-avance-materias`

**Created**: 2026-11-06

**Status**: Done

**Input**: Migrado de `.agent/us-03-control-avance-materias.md` — GitHub issue [#7](https://github.com/MiguelAm14/course-grid/issues/7)

## Contexto y alcance

El alumno necesita llevar un control propio de las materias que ya acreditó para
planear su próximo semestre. Esta feature permite visualizar la retícula y marcar
materias aprobadas. Es un control **puramente visual**: no valida prerrequisitos,
no calcula créditos y no bloquea la selección de materias.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Marcar materias aprobadas (Priority: P1)

Como alumno, quiero marcar las materias que ya acredité para llevar mi propio
control al planear el próximo semestre.

**Why this priority**: Es el núcleo de la feature; sin marcar materias no existe
valor alguno.

**Independent Test**: Autenticarse, marcar una materia como aprobada, recargar la
aplicación y verificar que la marca persiste.

**Acceptance Scenarios**:

1. **Given** un alumno autenticado con la retícula visible, **When** marca una
   materia como aprobada, **Then** la materia queda marcada y el cambio se
   conserva en su perfil.
2. **Given** una materia marcada como aprobada, **When** el alumno la desmarca,
   **Then** la marca desaparece y el cambio se conserva.
3. **Given** un alumno que vuelve a entrar, **When** abre su retícula, **Then**
   ve exactamente las materias que había marcado.

---

### User Story 2 - Visualizar la retícula (Priority: P2)

Como alumno, quiero ver la lista de materias de mi plan para ubicar rápidamente
qué me falta y qué ya acredité.

**Why this priority**: Da contexto a la marcación; sin la lista no hay dónde
marcar, pero la historia principal ya entrega valor con una vista simple.

**Independent Test**: Abrir la vista de retícula y verificar que se listan todas
las materias del plan con su estado (aprobada o pendiente).

**Acceptance Scenarios**:

1. **Given** un alumno autenticado, **When** abre la vista de avance, **Then**
   ve todas las materias de su plan con su estado actual.
2. **Given** un plan con materias aprobadas y pendientes, **When** se renderiza
   la retícula, **Then** ambos estados se distinguen visualmente.

---

### Edge Cases

- **El alumno no tiene materias marcadas**: la retícula se muestra completa y sin
  errores.
- **La materia ya no existe en el plan vigente**: se conserva el registro
  histórico sin romper la vista.
- **Doble clic o solicitudes repetidas**: la operación es idempotente; marcar dos
  veces no duplica el registro.
- **Sesión expirada al guardar**: se pide iniciar sesión y no se pierde la
  selección visible.
- **El alumno intenta modificar el avance de otro usuario**: la solicitud se
  rechaza.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST listar las materias del plan académico del alumno
  autenticado.
- **FR-002**: El usuario MUST poder marcar y desmarcar una materia como aprobada.
- **FR-003**: El sistema MUST persistir las materias aprobadas por usuario y
  recuperarlas en sesiones posteriores.
- **FR-004**: El sistema MUST asociar el avance al usuario autenticado y rechazar
  modificaciones sobre el avance de otro usuario.
- **FR-005**: La vista MUST distinguir visualmente las materias aprobadas de las
  pendientes.
- **FR-006**: El sistema MUST tratar marcar/desmarcar como operaciones
  idempotentes.
- **FR-007**: El sistema MUST NOT validar prerrequisitos, créditos ni reglas de
  cadena de materias en esta versión.

### Key Entities

- **Materia aprobada**: relación entre un usuario y una materia del plan que el
  alumno declara como acreditada. No implica validación académica.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un alumno puede marcar o desmarcar una materia en menos de 2
  segundos por acción.
- **SC-002**: El 100% de las marcas persisten tras recargar la aplicación e
  iniciar sesión de nuevo.
- **SC-003**: La retícula completa se muestra en menos de 2 segundos para un plan
  típico.
- **SC-004**: Ningún usuario puede leer ni modificar el avance de otro (0
  incidentes en pruebas).

## Assumptions

- El plan académico y sus materias provienen del catálogo generado por el
  scraper.
- «Las materias del plan» (FR-001) son las que el portal oferta ahora: las que
  tienen al menos un grupo activo. Una materia sin grupos activos no se lista,
  pero su marca de aprobada se conserva y vuelve a mostrarse si la materia se
  oferta de nuevo. Decisión del responsable del producto, 2026-12-18.
- El control es informativo: no se valida contra el historial académico oficial
  ni se impide seleccionar materias no aprobadas.
- Un alumno tiene un solo plan académico activo en el MVP.
- La retícula se presenta como lista o cuadrícula simple; el diseño visual
  detallado se define en el plan técnico.

## Traceability

- **Historia original**: `.agent/us-03-control-avance-materias.md` (migrada y eliminada).
- **GitHub issue**: [#7](https://github.com/MiguelAm14/course-grid/issues/7)
- **Épica**: 2 — Preferencias y Motor de Generación de Horarios ([#6](https://github.com/MiguelAm14/course-grid/issues/6))
- **Project**: [Course Grid #1](https://github.com/users/MiguelAm14/projects/1)
- **Depende de**: US-01 (catálogo) y US-02 (usuario autenticado).

### Subtareas heredadas

| ID | Subtarea | Estado |
| --- | --- | --- |
| US-03.1 | Componentes de interfaz para renderizar el listado de materias | Done: `ProgressPage` con toggle y estado vacío |
| US-03.2 | Endpoint para actualizar las materias aprobadas del usuario | Done: `GET /progress/subjects` + `PUT .../approval` |
