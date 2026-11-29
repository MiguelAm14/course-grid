# Feature Specification: Guardado de horarios favoritos

**Feature Branch**: `006-horarios-favoritos`

**Created**: 2026-11-06

**Status**: Done

**Input**: Migrado de `.agent/us-06-horarios-favoritos.md` — GitHub issue [#11](https://github.com/MiguelAm14/course-grid/issues/11)

## Contexto y alcance

Después de generar combinaciones, el alumno quiere conservar las que más le
gustaron para compararlas o consultarlas el día de la inscripción. Esta feature
cubre guardar, listar y eliminar horarios favoritos asociados a su cuenta.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Guardar una combinación (Priority: P1)

Como alumno, quiero guardar una combinación de horario que me gustó para no
perderla al cerrar la aplicación.

**Why this priority**: Es el valor central de la feature; sin guardado no hay nada
que listar ni eliminar.

**Independent Test**: Generar horarios, guardar una combinación, recargar la
aplicación y verificar que sigue disponible en el perfil.

**Acceptance Scenarios**:

1. **Given** una combinación generada, **When** el alumno pulsa "Guardar",
   **Then** la combinación queda asociada a su cuenta.
2. **Given** un horario guardado, **When** el alumno vuelve a entrar, **Then** lo
   encuentra en su sección "Mis Horarios".
3. **Given** una combinación ya guardada, **When** el alumno intenta guardarla de
   nuevo, **Then** el sistema evita el duplicado o lo informa.

---

### User Story 2 - Consultar "Mis Horarios" (Priority: P2)

Como alumno, quiero ver todos los horarios que guardé en un solo lugar para
compararlos antes de inscribirme.

**Why this priority**: Da sentido al guardado; sin una vista no se puede
recuperar lo guardado.

**Independent Test**: Guardar dos combinaciones distintas y verificar que ambas
aparecen en "Mis Horarios" con sus materias y sesiones.

**Acceptance Scenarios**:

1. **Given** un alumno con horarios guardados, **When** abre "Mis Horarios",
   **Then** ve cada horario con sus materias y bloques de clase.
2. **Given** un alumno sin horarios guardados, **When** abre "Mis Horarios",
   **Then** ve un estado vacío claro con la acción para generar horarios.

---

### User Story 3 - Eliminar un horario guardado (Priority: P3)

Como alumno, quiero eliminar horarios que ya no me interesan para mantener mi
lista ordenada.

**Why this priority**: Es una operación de mantenimiento; la feature entrega
valor sin ella, pero la lista se vuelve inmanejable con el tiempo.

**Independent Test**: Guardar un horario, eliminarlo y verificar que desaparece de
"Mis Horarios" y que no se puede recuperar.

**Acceptance Scenarios**:

1. **Given** un horario guardado, **When** el alumno lo elimina, **Then**
   desaparece de su lista y no vuelve a aparecer.
2. **Given** la eliminación de un horario, **When** el alumno consulta de nuevo,
   **Then** el resto de sus horarios permanece intacto.

---

### Edge Cases

- **Una oferta del horario guardado ya no está activa**: se muestra el horario con
  una advertencia de que esa sección cambió o dejó de estar disponible.
- **La materia u oferta fue eliminada definitivamente**: el horario se muestra de
  forma degradada sin romper la vista.
- **El alumno intenta ver o eliminar el horario de otro usuario**: la solicitud se
  rechaza.
- **Guardado repetido de la misma combinación**: no se crean duplicados.
- **Sesión expirada al guardar**: se pide iniciar sesión y no se pierde la
  combinación visible.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El usuario MUST poder guardar una combinación generada en su
  cuenta.
- **FR-002**: Cada horario guardado MUST conservar las materias, secciones y
  bloques de clase que lo componen.
- **FR-003**: El usuario MUST poder consultar la lista "Mis Horarios" con todos
  sus horarios guardados.
- **FR-004**: El usuario MUST poder eliminar un horario guardado.
- **FR-005**: El sistema MUST asociar cada horario a un único usuario y rechazar
  el acceso de otros usuarios.
- **FR-006**: El sistema MUST evitar duplicados de la misma combinación para el
  mismo usuario.
- **FR-007**: El sistema MUST mostrar una advertencia cuando una oferta del
  horario guardado ya no está activa.
- **FR-008**: El sistema MUST mostrar un estado vacío claro cuando el usuario no
  tiene horarios guardados.
- **FR-009**: El sistema MUST mantener la integridad de los horarios guardados
  cuando el catálogo se actualiza o una oferta se desactiva.

### Key Entities

- **Horario guardado**: combinación de ofertas asociada a un usuario, con fecha
  de creación.
- **Elemento de horario guardado**: referencia a una oferta concreta dentro de la
  combinación, que permite reconstruir materias y bloques de clase.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Guardar un horario tarda menos de 1 segundo y se confirma
  visualmente.
- **SC-002**: El 100% de los horarios guardados aparecen en "Mis Horarios" tras
  recargar o volver a iniciar sesión.
- **SC-003**: Eliminar un horario lo quita de la lista de inmediato y no afecta a
  los demás.
- **SC-004**: Ningún usuario puede leer ni eliminar horarios de otro (0
  incidentes en pruebas).
- **SC-005**: Un horario con ofertas inactivas se muestra con advertencia en el
  100% de los casos, sin errores de carga.

## Assumptions

- La generación de combinaciones (US-05) ya entrega un identificador estable de
  cada combinación y de sus ofertas.
- El MVP no limita la cantidad de horarios guardados por usuario.
- Los horarios guardados son privados: no se comparten ni se publican.
- Un horario guardado referencia ofertas del catálogo; si estas se desactivan, el
  horario se conserva y se advierte al usuario.
- La vista de "Mis Horarios" vive en el perfil del alumno autenticado.

## Traceability

- **Historia original**: `.agent/us-06-horarios-favoritos.md` (migrada y eliminada).
- **GitHub issue**: [#11](https://github.com/MiguelAm14/course-grid/issues/11)
- **Épica**: 3 — Gestión de Horarios ([#10](https://github.com/MiguelAm14/course-grid/issues/10))
- **Project**: [Course Grid #1](https://github.com/users/MiguelAm14/projects/1)
- **Depende de**: US-01 (catálogo), US-02 (usuario) y US-05 (combinaciones).

### Subtareas heredadas

| ID | Subtarea | Estado |
| --- | --- | --- |
| US-06.1 | Endpoints CRUD (crear, leer, eliminar) de horarios del usuario | Done: `/saved-schedules` + `SavedSchedule`/`SavedScheduleItem` |
| US-06.2 | Componente de cuadrícula semanal para visualizar el horario | Done: `SavedSchedulesPage` con cuadrícula Lunes–Viernes |
