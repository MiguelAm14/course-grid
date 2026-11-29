# Feature Specification: Filtros y preferencias de horario

**Feature Branch**: `004-filtros-preferencias`

**Created**: 2026-11-06

**Status**: Done

**Input**: Migrado de `.agent/us-04-filtros-preferencias.md` — GitHub issue [#8](https://github.com/MiguelAm14/course-grid/issues/8)

## Contexto y alcance

Antes de generar horarios, el alumno elige las materias del próximo semestre y
acota los resultados descartando profesores o turnos. Esta feature cubre la
captura y persistencia de esas preferencias; el cálculo de combinaciones es la
feature US-05.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Seleccionar materias del próximo semestre (Priority: P1)

Como alumno, quiero buscar y agregar materias a mi "carrito" del próximo semestre
para indicar qué quiero cursar.

**Why this priority**: Sin materias seleccionadas no hay nada que filtrar ni
combinar. Es la entrada del motor de horarios.

**Independent Test**: Agregar materias al carrito, recargar la aplicación y
verificar que la selección se conserva.

**Acceptance Scenarios**:

1. **Given** un alumno autenticado, **When** busca una materia del catálogo,
   **Then** ve los resultados coincidentes con su clave y nombre.
2. **Given** una materia encontrada, **When** la agrega al carrito, **Then** queda
   incluida en su selección del próximo semestre.
3. **Given** una materia en el carrito, **When** la quita, **Then** deja de
   formar parte de la selección.
4. **Given** una selección guardada, **When** el alumno vuelve a entrar, **Then**
   ve las mismas materias seleccionadas.

---

### User Story 2 - Excluir profesores (Priority: P2)

Como alumno, quiero descartar profesores específicos de una materia para que el
sistema no me proponga sus secciones.

**Why this priority**: Mejora la calidad de los resultados, pero el motor puede
funcionar sin exclusiones.

**Independent Test**: Excluir un profesor de una materia, ejecutar la generación
y verificar que ninguna combinación incluye sus secciones.

**Acceptance Scenarios**:

1. **Given** una materia seleccionada con varios profesores, **When** el alumno
   excluye a un profesor, **Then** la exclusión queda guardada para esa materia.
2. **Given** un profesor excluido, **When** el alumno lo vuelve a habilitar,
   **Then** sus secciones vuelven a ser elegibles.
3. **Given** una lista de exclusión vacía, **When** se generan horarios,
   **Then** todos los profesores de la materia son elegibles.

---

### User Story 3 - Preferencia de turno (Priority: P3)

Como alumno, quiero indicar si prefiero clases por la mañana o por la tarde para
acotar los horarios propuestos.

**Why this priority**: Es una preferencia global que reduce resultados, pero no
es indispensable para generar horarios válidos.

**Independent Test**: Configurar un turno y verificar que las combinaciones
generadas respetan esa preferencia.

**Acceptance Scenarios**:

1. **Given** un alumno sin preferencia de turno, **When** abre la configuración,
   **Then** el sistema no aplica restricción de turno.
2. **Given** un alumno que elige "solo mañanas", **When** se generan horarios,
   **Then** las combinaciones usan únicamente secciones matutinas.
3. **Given** un alumno que cambia su preferencia, **When** guarda el cambio,
   **Then** la nueva preferencia se aplica en la siguiente generación.

---

### Edge Cases

- **El alumno excluye a todos los profesores de una materia**: se advierte que no
  habrá combinaciones posibles para esa materia.
- **Una materia del carrito deja de tener ofertas activas**: se muestra el aviso
  y no se rompe la configuración.
- **El alumno cambia de plan académico**: la selección y exclusiones se revisan
  contra el nuevo catálogo.
- **Preferencia de turno incompatible con la oferta**: el sistema devuelve cero
  resultados y lo explica (el mensaje corresponde a US-05).
- **Solicitudes duplicadas al agregar una materia**: la selección es idempotente.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El usuario MUST poder buscar materias del catálogo por clave y
  nombre.
- **FR-002**: El usuario MUST poder agregar y quitar materias de su selección del
  próximo semestre.
- **FR-003**: El sistema MUST persistir la selección por usuario y recuperarla en
  sesiones posteriores.
- **FR-004**: El usuario MUST poder excluir y volver a habilitar profesores por
  materia seleccionada.
- **FR-005**: El sistema MUST persistir las exclusiones por usuario y materia.
- **FR-006**: El usuario MUST poder definir una preferencia global de turno
  (sin preferencia, mañanas o tardes).
- **FR-007**: El sistema MUST persistir la preferencia de turno del usuario.
- **FR-008**: El sistema MUST rechazar selecciones o exclusiones que referencien
  materias o profesores inexistentes.
- **FR-009**: El sistema MUST garantizar que un usuario no pueda modificar la
  selección ni las preferencias de otro.
- **FR-010**: El sistema MUST exponer las preferencias guardadas al motor de
  generación de horarios.

### Key Entities

- **Selección de materia**: relación entre un usuario y una materia del catálogo
  para el próximo semestre.
- **Exclusión de profesor**: relación entre un usuario, una materia y un profesor
  que no debe considerarse.
- **Preferencia de turno**: valor global del usuario que restringe las secciones
  a mañana o tarde.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un alumno configura materias, exclusiones y turno en menos de 3
  minutos.
- **SC-002**: El 100% de las preferencias persisten tras recargar o volver a
  iniciar sesión.
- **SC-003**: El 100% de las solicitudes con materias o profesores inexistentes
  se rechazan sin alterar la configuración guardada.
- **SC-004**: Ningún usuario puede leer ni modificar las preferencias de otro (0
  incidentes en pruebas).
- **SC-005**: Las preferencias guardadas quedan disponibles para el motor en
  menos de 1 segundo.

## Assumptions

- El catálogo de materias y profesores está disponible y actualizado (US-01).
- "Mañana" y "tarde" se definen por un rango horario configurable; el valor por
  defecto se establece en el plan técnico.
- El MVP no limita la cantidad de materias seleccionadas ni valida créditos.
- Las exclusiones son por materia: excluir a un profesor en una materia no lo
  excluye en otras.
- La preferencia de turno es global para todo el semestre, no por materia.

## Traceability

- **Historia original**: `.agent/us-04-filtros-preferencias.md` (migrada y eliminada).
- **GitHub issue**: [#8](https://github.com/MiguelAm14/course-grid/issues/8)
- **Épica**: 2 — Preferencias y Motor de Generación de Horarios ([#6](https://github.com/MiguelAm14/course-grid/issues/6))
- **Project**: [Course Grid #1](https://github.com/users/MiguelAm14/projects/1)
- **Depende de**: US-01 (catálogo) y US-02 (usuario autenticado).
- **Bloquea a**: US-05 (el motor consume la selección y las preferencias).

### Subtareas heredadas

| ID | Subtarea | Estado |
| --- | --- | --- |
| US-04.1 | Manejar el estado del formulario complejo en React | Done: `PreferencesPage` con búsqueda, carrito, exclusiones y turno |
| US-04.2 | Definir interfaces estrictas del payload de filtros | Done: contratos en `packages/shared` + endpoints `/preferences` |
