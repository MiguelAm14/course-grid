# Feature Specification: Algoritmo de generación sin empalmes

**Feature Branch**: `005-algoritmo-sin-empalmes`

**Created**: 2026-11-06

**Status**: Done

**Input**: Migrado de `.agent/us-05-algoritmo-sin-empalmes.md` — GitHub issue [#9](https://github.com/MiguelAm14/course-grid/issues/9)

## Contexto y alcance

Es el núcleo del producto: dado el conjunto de materias seleccionadas y las
preferencias del alumno, el sistema calcula todas las combinaciones de secciones
válidas. La única restricción estricta es la ausencia de empalmes de día y hora.
Esta feature cubre el cálculo y su contrato de salida; la selección de materias y
las preferencias son de US-04, y el guardado de resultados es de US-06.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Generar combinaciones sin empalmes (Priority: P1)

Como alumno, quiero que el sistema me devuelva todas las combinaciones válidas de
horarios para elegir la que más me convenga.

**Why this priority**: Es el valor central del producto. Sin esta feature la
aplicación no cumple su propósito.

**Independent Test**: Seleccionar un conjunto de materias con varias secciones,
generar horarios y verificar que cada combinación incluye una sección por materia
y que ninguna se cruza en día y hora.

**Acceptance Scenarios**:

1. **Given** un alumno con materias seleccionadas que tienen al menos una sección
   compatible, **When** solicita la generación, **Then** recibe una o más
   combinaciones, cada una con exactamente una sección por materia.
2. **Given** una combinación devuelta, **When** se revisan sus sesiones, **Then**
   ninguna se superpone en el mismo día y rango horario.
3. **Given** dos secciones del mismo horario, **When** se combinan, **Then** el
   sistema las descarta por empalme.
4. **Given** una generación repetida con la misma selección, **When** se ejecuta
   de nuevo, **Then** el conjunto de combinaciones válidas es el mismo.

---

### User Story 2 - Aplicar filtros del alumno (Priority: P2)

Como alumno, quiero que el sistema respete los profesores que descarté y mi
preferencia de turno para no recibir opciones que ya rechacé.

**Why this priority**: Sin filtros el resultado es correcto pero poco útil; con
filtros la experiencia se vuelve personalizada.

**Independent Test**: Generar horarios con exclusiones y preferencia de turno y
verificar que ninguna combinación contiene secciones excluidas ni fuera del turno
elegido.

**Acceptance Scenarios**:

1. **Given** un profesor excluido para una materia, **When** se generan horarios,
   **Then** ninguna combinación incluye secciones de ese profesor en esa materia.
2. **Given** una preferencia de turno configurada, **When** se generan horarios,
   **Then** todas las secciones respetan el turno elegido.
3. **Given** una selección sin exclusiones ni preferencia de turno, **When** se
   generan horarios, **Then** se consideran todas las secciones activas.

---

### User Story 3 - Explicar la ausencia de resultados (Priority: P3)

Como alumno, quiero entender por qué no hay horarios cuando mis condiciones son
demasiado estrictas, para ajustar mis filtros.

**Why this priority**: Evita frustración y tickets de soporte, pero no bloquea el
cálculo.

**Independent Test**: Configurar condiciones imposibles, generar horarios y
verificar que la interfaz muestra un mensaje claro y accionable.

**Acceptance Scenarios**:

1. **Given** condiciones que no permiten ninguna combinación, **When** se solicita
   la generación, **Then** el sistema devuelve un resultado vacío y un mensaje
   claro que explica que las condiciones son demasiado estrictas.
2. **Given** el mensaje de resultado vacío, **When** el alumno ajusta un filtro,
   **Then** puede volver a generar sin recargar la página.

---

### Edge Cases

- **Una materia seleccionada no tiene ofertas activas**: se informa y no se
  genera ninguna combinación que la omita silenciosamente.
- **Todas las secciones de una materia se empalman entre sí**: se descartan esas
  combinaciones y se explica el motivo.
- **Selección vacía**: el sistema devuelve un resultado vacío con un mensaje que
  pide seleccionar al menos una materia.
- **Materias con una sola sección**: se incluyen como casos normales.
- **Datos de sesión con horas inválidas**: la sección se excluye y se registra el
  problema; no se produce una combinación corrupta.
- **Volumen alto de combinaciones**: el sistema limita o pagina el resultado sin
  bloquear la aplicación, y lo informa al usuario.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST generar combinaciones tomando exactamente una
  sección por cada materia seleccionada.
- **FR-002**: El sistema MUST descartar toda combinación con dos sesiones que se
  superpongan en el mismo día.
- **FR-003**: El sistema MUST devolver todas las combinaciones válidas que
  cumplan las condiciones, sin duplicados.
- **FR-004**: El sistema MUST excluir las secciones de los profesores que el
  alumno descartó para cada materia.
- **FR-005**: El sistema MUST aplicar la preferencia global de turno cuando esté
  definida.
- **FR-006**: El sistema MUST devolver un resultado vacío explícito cuando no
  exista ninguna combinación válida.
- **FR-007**: El sistema MUST informar al usuario, en lenguaje claro, cuándo las
  condiciones son demasiado estrictas.
- **FR-008**: El sistema MUST ignorar ofertas inactivas del catálogo.
- **FR-009**: El sistema MUST producir resultados deterministas para la misma
  entrada y el mismo catálogo.
- **FR-010**: El sistema MUST limitar o paginar la respuesta cuando el número de
  combinaciones sea elevado, informando el total disponible.
- **FR-011**: El sistema MUST rechazar selecciones vacías o con materias
  inexistentes con un mensaje accionable.

### Key Entities

- **Bloque horario**: día y rango de minutos que ocupa una sesión de clase.
- **Combinación de horario**: conjunto de ofertas, una por materia seleccionada,
  que no presenta empalmes y respeta las preferencias del alumno.
- **Resultado de generación**: lista de combinaciones válidas (posiblemente
  vacía) más la información necesaria para explicar el resultado.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100% de las combinaciones devueltas no presenta empalmes de día
  y hora.
- **SC-002**: El 100% de las combinaciones respeta las exclusiones de profesores
  y la preferencia de turno configuradas.
- **SC-003**: Una generación para un semestre típico (5 a 7 materias) responde en
  menos de 5 segundos.
- **SC-004**: Cuando no existen combinaciones, el usuario recibe una explicación
  clara en menos de 2 segundos.
- **SC-005**: Generar dos veces con la misma entrada produce exactamente el mismo
  conjunto de combinaciones.
- **SC-006**: Ninguna combinación contiene dos secciones de la misma materia.

## Assumptions

- La selección del alumno y sus preferencias provienen de US-04.
- El catálogo activo y sus sesiones normalizadas provienen de US-01.
- La única restricción de validez es el empalme de día y hora; no se aplican
  límites de créditos, prerrequisitos ni cadenas de materias.
- Una combinación usa exactamente una sección por materia seleccionada.
- El conjunto de combinaciones se calcula en el backend y se entrega al frontend
  mediante el contrato compartido.
- "Mañana" y "tarde" usan los mismos rangos definidos en US-04.

## Traceability

- **Historia original**: `.agent/us-05-algoritmo-sin-empalmes.md` (migrada y eliminada).
- **GitHub issue**: [#9](https://github.com/MiguelAm14/course-grid/issues/9)
- **Épica**: 2 — Preferencias y Motor de Generación de Horarios ([#6](https://github.com/MiguelAm14/course-grid/issues/6))
- **Project**: [Course Grid #1](https://github.com/users/MiguelAm14/projects/1)
- **Depende de**: US-01 (catálogo), US-02 (usuario) y US-04 (selección y
  preferencias).

### Subtareas heredadas

| ID | Subtarea | Estado |
| --- | --- | --- |
| US-05.1 | Lógica de combinatoria en el backend (núcleo del proyecto) | Done: motor puro + `POST /schedules/generate` |
| US-05.2 | Normalizar las horas del scraper a un formato matemático para validar empalmes | Done: `startMin`/`endMin` desde US-01 + regla medio abierta |
