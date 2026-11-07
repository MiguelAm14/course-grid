# Feature Specification: Autenticación con Google OAuth

**Feature Branch**: `002-autenticacion-google`

**Created**: 2026-11-06

**Status**: Ready

**Input**: Migrado de `.agent/us-02-autenticacion-google.md` — GitHub issue [#5](https://github.com/MiguelAm14/course-grid/issues/5)

## Contexto y alcance

El producto necesita identificar a cada alumno para asociarle materias aprobadas,
preferencias y horarios guardados. Esta feature cubre el inicio y cierre de
sesión con Google, el alta automática del usuario en su primer acceso y la
protección de las rutas privadas. No incluye registro con contraseña ni gestión
de roles.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inicio de sesión con Google (Priority: P1)

Como alumno, quiero iniciar sesión con mi cuenta de Google para acceder a mi
perfil y guardar mis horarios sin crear una contraseña nueva.

**Why this priority**: Todas las features de usuario (avance, preferencias,
horarios guardados) requieren una identidad verificada. Sin login no hay datos
por usuario.

**Independent Test**: Desde la pantalla de inicio, iniciar sesión con una cuenta
de Google, verificar que el usuario queda registrado y que se llega al perfil con
una sesión válida.

**Acceptance Scenarios**:

1. **Given** un visitante sin sesión, **When** abre la pantalla de inicio,
   **Then** ve un botón visible de "Iniciar sesión con Google".
2. **Given** un visitante que autoriza su cuenta de Google, **When** completa el
   flujo de autorización, **Then** el sistema obtiene su identidad y emite una
   sesión válida.
3. **Given** un usuario de Google que nunca había entrado, **When** completa el
   inicio de sesión, **Then** el sistema lo registra automáticamente con su
   nombre, correo y foto.
4. **Given** un usuario autenticado, **When** termina el flujo, **Then** es
   redirigido a su perfil.
5. **Given** un usuario que ya existía, **When** vuelve a iniciar sesión,
   **Then** se reutiliza su registro y no se crea un usuario duplicado.

---

### User Story 2 - Cierre de sesión (Priority: P2)

Como alumno, quiero cerrar sesión para que nadie más use mi cuenta en el mismo
dispositivo.

**Why this priority**: Es una expectativa básica de privacidad, aunque el
producto puede operar sin ella en una primera versión.

**Independent Test**: Iniciar sesión, cerrar sesión y verificar que el perfil y
las rutas privadas dejan de ser accesibles.

**Acceptance Scenarios**:

1. **Given** un usuario autenticado, **When** cierra sesión, **Then** su sesión
   deja de ser válida y vuelve al estado público.
2. **Given** una sesión cerrada, **When** se intenta acceder a una ruta privada,
   **Then** el sistema redirige al inicio de sesión.

---

### User Story 3 - Protección de rutas privadas (Priority: P3)

Como alumno, quiero que solo mi sesión pueda acceder a mis datos para que mi
información no quede expuesta.

**Why this priority**: Es una condición de seguridad transversal; se implementa
junto con el login, pero se prueba de forma independiente.

**Independent Test**: Solicitar un recurso privado con una sesión válida, sin
sesión y con una sesión expirada, y verificar que solo la primera responde con
datos.

**Acceptance Scenarios**:

1. **Given** una solicitud con sesión válida, **When** consume un recurso
   privado, **Then** recibe la información que le corresponde.
2. **Given** una solicitud sin sesión, **When** consume un recurso privado,
   **Then** el sistema la rechaza.
3. **Given** una sesión expirada o inválida, **When** consume un recurso privado,
   **Then** el sistema la rechaza y solicita un nuevo inicio de sesión.

---

### Edge Cases

- **El usuario cancela el consentimiento de Google**: vuelve al inicio sin sesión
  y sin crear registros parciales.
- **Google devuelve un correo ya asociado a otro identificador**: se rechaza el
  alta duplicada y se registra el conflicto.
- **La cuenta de Google no pertenece al dominio institucional**: el MVP no
  restringe el dominio; cualquier cuenta de Google puede entrar.
- **El usuario revoca el acceso desde su cuenta de Google**: las sesiones futuras
  fallan y se le pide volver a autorizar.
- **La sesión expira mientras el usuario navega**: se le redirige al inicio de
  sesión sin perder datos ya guardados.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: La pantalla de inicio MUST mostrar un botón visible de inicio de
  sesión con Google.
- **FR-002**: El sistema MUST iniciar el flujo de autorización de Google y
  manejar la respuesta del proveedor.
- **FR-003**: El sistema MUST registrar automáticamente al usuario en su primer
  inicio de sesión exitoso.
- **FR-004**: El sistema MUST identificar al usuario por su identificador de
  Google y correo, sin crear duplicados.
- **FR-005**: El sistema MUST emitir una sesión válida (token) tras la
  autenticación exitosa.
- **FR-006**: El sistema MUST redirigir al usuario autenticado a su perfil.
- **FR-007**: El sistema MUST almacenar de forma segura el identificador de
  Google del usuario.
- **FR-008**: El usuario MUST poder cerrar sesión e invalidar su sesión actual.
- **FR-009**: El sistema MUST rechazar el acceso a rutas privadas sin una sesión
  válida.
- **FR-010**: El sistema MUST rechazar sesiones expiradas, inválidas o de
  usuarios inexistentes.
- **FR-011**: El sistema MUST evitar que un usuario acceda a datos de otro
  usuario.
- **FR-012**: El sistema MUST mantener la sesión activa entre recargas de la
  aplicación hasta que el usuario cierre sesión o la sesión expire.

### Key Entities

- **Usuario**: identidad de Google (identificador, correo, nombre y foto) más los
  datos del producto: materias aprobadas y horarios favoritos.
- **Sesión**: credencial emitida tras autenticarse; determina qué usuario puede
  acceder a qué recursos y cuándo debe volver a autenticarse.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un usuario completa el inicio de sesión en menos de 30 segundos
  desde que pulsa el botón.
- **SC-002**: El 95% de los inicios de sesión válidos se completan al primer
  intento.
- **SC-003**: El 100% de las rutas privadas rechazan solicitudes sin sesión
  válida o con sesión expirada.
- **SC-004**: El sistema no almacena ninguna contraseña.
- **SC-005**: Un usuario no puede leer ni modificar datos de otro usuario en
  ningún caso (0 incidentes en pruebas).
- **SC-006**: Tras cerrar sesión, el acceso a rutas privadas falla de inmediato.

## Assumptions

- Existe un proyecto en Google Cloud Console con credenciales OAuth configuradas
  y las URLs de redirección registradas para desarrollo y producción.
- El MVP no distingue roles ni restringe el dominio del correo; cualquier cuenta
  de Google puede crear un usuario.
- La sesión se transporta en un token firmado y se invalida al cerrar sesión o al
  expirar; la duración exacta se define en el plan técnico.
- Los datos del perfil (materias aprobadas y horarios favoritos) existen en el
  modelo de datos y se consultan según el usuario autenticado.
- El frontend y el backend comparten los contratos de autenticación desde
  `packages/shared`.

## Traceability

- **Historia original**: `.agent/us-02-autenticacion-google.md` (migrada y eliminada).
- **GitHub issue**: [#5](https://github.com/MiguelAm14/course-grid/issues/5)
- **Épica**: 1 — Extracción de Datos y Autenticación ([#3](https://github.com/MiguelAm14/course-grid/issues/3))
- **Project**: [Course Grid #1](https://github.com/users/MiguelAm14/projects/1)
- **Depende de**: configuración de base de datos y de Google Cloud.
- **Bloquea a**: US-03, US-04, US-05 y US-06, que requieren un usuario
  autenticado.

### Subtareas heredadas

| ID | Subtarea | Estado |
| --- | --- | --- |
| US-02.1 | Registrar la app en Google Cloud Console (Client ID/Secret) | Pendiente |
| US-02.2 | Configurar URLs de redirección | Pendiente |
| US-02.3 | Implementar `passport-google-oauth20` en NestJS | Pendiente |
| US-02.4 | Crear la estrategia de autenticación con Google | Pendiente |
| US-02.5 | Endpoint `/auth/google` para iniciar el flujo | Pendiente |
| US-02.6 | Endpoint `/auth/google/callback` para la respuesta | Pendiente |
| US-02.7 | Crear o actualizar el usuario tras autenticar | Pendiente |
| US-02.8 | Generar y devolver el token JWT | Pendiente |
| US-02.9 | Proteger rutas privadas con Guards JWT | Pendiente |
| US-02.10 | Endpoint `/auth/logout` | Pendiente |
