# Feature Specification: Elegir carrera

**Feature Branch**: `010-elegir-carrera`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "Elegir carrera (fase post-MVP, decisión del responsable del producto del 2026-12-31). Hoy la app solo sirve para Ingeniería en Sistemas Computacionales (plan 1, fijo en el frontend). Objetivo: que alumnos de las 11 carreras del portal usen Course Grid. Alcance: (1) el scraper lee del portal la lista de carreras con su nombre y clave (el <select> de la misma página que ya descarga: 3 Eléctrica, 6 Electrónica, 9 Energías Renovables, Z Gestión Empresarial, a Semiconductores, 1 Sistemas Computacionales, 2 Industrial, 4 Mecánica, 8 Mecatrónica, 5 Química, 7 Administración) y guarda el nombre de cada plan; el catálogo lista las 11 aunque alguna aún no tenga oferta cargada. (2) La actualización de la oferta cubre las 11 carreras, sin levantar sospechas en Cloudflare: una carrera a la vez, con una pausa de 30 s ± 10 s entre peticiones al portal (para cualquier disparador: workflow o cron local); si el portal responde 403/429 o con la página de verificación de Cloudflare, se detiene todo el refresh sin reintentar y se registra un error propio (PORTAL_BLOCKED). Contexto: el robots.txt del portal pide no ser leído por bots; el responsable decidió seguir con volumen mínimo (11 GET cada 3 días). La base de datos crece a unos 15 MB, muy por debajo del límite gratis de Neon. (3) Cada usuario guarda su carrera en su cuenta. Si no tiene carrera, ve una pantalla «Elige tu carrera» antes de las pestañas; la puede cambiar después desde el menú de la barra superior. (4) Al cambiar de carrera no se borra nada: el avance, las materias elegidas y los profesores excluidos de la otra carrera se conservan y vuelven a aparecer al regresar a ella; los horarios guardados se muestran filtrados por la carrera actual. El rango de horas es de la cuenta, no de la carrera. (5) Los usuarios que ya tienen datos del plan 1 quedan con el plan 1 asignado, sin ver la pantalla de elegir. Fuera de alcance: modo invitado (spec 011 aparte, después de esta), convalidar materias entre carreras, varias carreras a la vez, retícula oficial completa de cada carrera, pedir permiso al Tec."

## Contexto y alcance

Hoy Course Grid solo sirve a los alumnos de **Ingeniería en Sistemas
Computacionales**: la app usa siempre esa carrera y la oferta se actualiza solo
para ella. Un alumno de cualquier otra carrera entra y ve materias que no son
suyas.

El portal de horarios del Tec publica la oferta de **11 carreras** en la misma
página, cada una con su clave:

| Clave | Carrera (como la escribe el portal) |
| --- | --- |
| 3 | INGENIERIA ELECTRICA |
| 6 | INGENIERIA ELECTRONICA |
| 9 | INGENIERIA EN ENERGIAS RENOVABLES |
| Z | INGENIERIA EN GESTION EMPRESARIAL |
| a | INGENIERIA EN SEMICONDUCTORES |
| 1 | INGENIERIA EN SISTEMAS COMPUTACIONALES |
| 2 | INGENIERIA INDUSTRIAL |
| 4 | INGENIERIA MECANICA |
| 8 | INGENIERIA MECATRONICA |
| 5 | INGENIERIA QUIMICA |
| 7 | LICENCIATURA EN ADMINISTRACION |

Esta fase deja que **cada alumno elija su carrera** y mantiene al día la oferta
de **las 11**. Todo lo demás (avance, materias, profesores excluidos, generación
y guardado de horarios) funciona igual que hoy, pero con la carrera del alumno.

**Cuidado con el portal.** Desde el 2026-12-31 el portal está detrás de un
servicio que detecta tráfico automatizado, y su archivo de reglas para robots
pide que ningún programa automático lo lea. El responsable del producto decidió
seguir leyéndolo con el **menor volumen posible**: una petición por carrera cada
3 días, una carrera a la vez, con pausas largas, y detenerse en cuanto el portal
muestre señales de bloqueo. Con las 11 carreras, la base de datos pasa de unos
9 MB a unos 15 MB, muy por debajo del plan gratuito.

**Fuera de alcance**: el modo invitado (spec 011, después de esta), convalidar o
compartir materias entre carreras, tener varias carreras a la vez, la retícula
oficial completa de cada carrera (la app solo conoce las materias que tienen
grupos en el periodo) y pedir permiso al Tec.

## Clarifications

### Session 2026-12-31 (decisiones del responsable del producto)

- Q: ¿Qué se hace primero, elegir carrera o el modo invitado? → A: elegir
  carrera. El modo invitado va en su propia spec (011) y también pedirá carrera.
- Q: ¿Qué carreras se actualizan? → A: las 11, siempre, no solo las que algún
  alumno eligió. Se consideraron las alternativas de actualizar solo las
  carreras elegidas y de pedir permiso al Tec; el responsable eligió las 11 con
  precauciones (FR-006 a FR-010).
- Q: ¿Qué pausa hay entre peticiones al portal? → A: 30 segundos con una
  variación de ±10 segundos, para cualquier disparador. El responsable pidió una
  pausa mayor que la propuesta inicial de 5 segundos.
- Q: ¿Qué pasa con los datos de una carrera al cambiar a otra? → A: se conservan
  y reaparecen al volver a ella. Nada se borra al cambiar.
- Q: ¿Qué pasa con los usuarios que ya usan la app? → A: quien tiene datos del
  plan 1 queda con esa carrera y no ve la pantalla de elegir.
- El responsable condicionó actualizar las 11 a que no ocupara mucho de la base
  de datos. Medición del 2026-12-31: la base ocupa 9 MB con 240 grupos y 1,080
  sesiones; las 11 carreras suman unos 1,180 grupos y 5,160 sesiones, unos
  15 MB en total. Crece unos 5 MB al año porque los grupos que desaparecen no se
  borran.

### Session 2026-12-31 (interfaz)

El responsable del producto aprobó los mockups del lienzo de diseño
(«Course Grid — Elegir carrera»), con estas decisiones:

- Q: ¿Cómo se elige la carrera la primera vez? → A: una pantalla con el mismo
  esqueleto del inicio de sesión (barra superior con el menú de cuenta activo y
  las cuatro pestañas visibles pero apagadas). Lista de las 11 carreras como
  opciones con su clave y su número de grupos; primero se elige y luego se
  confirma con «Continuar», que está desactivado hasta elegir (FR-012).
- Q: ¿Dónde se ve la carrera actual? → A: no hay etiqueta en la barra superior
  (se comparó con una etiqueta junto al avatar y se descartó). La carrera se ve
  arriba del título de Inicio, en la línea de la oferta de Inicio y en el menú
  de cuenta (FR-013, FR-013a).
- Q: ¿Cómo se cambia? → A: desde el menú de cuenta, «Cambiar carrera» abre la
  misma lista (ventana en pantallas anchas, hoja inferior en el celular), con la
  carrera actual marcada como «Actual» y un botón «Cambiar a <carrera>». Al
  cambiar, un aviso «Ahora ves <carrera>.» permite deshacer durante 6 segundos
  (FR-013b).
- Q: ¿Qué dice el aviso de una carrera sin grupos? → A: solo «Aún no hay grupos
  cargados para <carrera>.», con estilo informativo, no de error (FR-015).
- Q: ¿Cómo se escriben los nombres? → A: con acentos y mayúsculas normales
  («Ingeniería Mecatrónica»), aunque el portal los escriba en mayúsculas y sin
  acentos. El botón de cambio usa un nombre corto (Sistemas, Mecatrónica,
  Química…; Energías Renovables y Gestión Empresarial conservan sus dos
  palabras).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Elegir mi carrera al entrar (Priority: P1)

Una alumna de Ingeniería Industrial entra por primera vez. Antes de ver las
pestañas, la app le pide elegir su carrera de una lista con las 11. Elige
Industrial y desde ese momento Mi avance, Materias, Horarios y Guardados
muestran solo materias y grupos de Industrial. La próxima vez que entre, desde
cualquier dispositivo, la app ya sabe su carrera.

**Why this priority**: Es el objetivo de la fase. Sin esto, la app sigue
sirviendo solo a una carrera.

**Independent Test**: Con la oferta de al menos dos carreras cargada, entrar con
una cuenta nueva, elegir una carrera distinta de Sistemas, revisar que las
materias sean de esa carrera, generar y guardar un horario; cerrar sesión, entrar
desde otro navegador y comprobar que no se vuelve a pedir la carrera.

**Acceptance Scenarios**:

1. **Given** un alumno que entra por primera vez, **When** termina de iniciar
   sesión, **Then** ve la pantalla «Elige tu carrera» con las 11 carreras y su
   clave, antes de cualquier pestaña.
2. **Given** la pantalla «Elige tu carrera», **When** el alumno elige una carrera,
   **Then** la app guarda la elección en su cuenta y muestra las pestañas con
   las materias y grupos de esa carrera.
3. **Given** un alumno con carrera elegida, **When** vuelve a entrar desde otro
   dispositivo, **Then** entra directo a la app con su carrera, sin volver a
   elegir.
4. **Given** un alumno que ya tenía datos de Sistemas Computacionales antes de
   esta fase, **When** entra, **Then** sigue en Sistemas con todos sus datos y no
   ve la pantalla de elegir.
5. **Given** una carrera que el portal lista pero de la que todavía no se ha
   cargado oferta, **When** el alumno la elige, **Then** la app lo acepta y le
   dice que aún no hay grupos cargados para su carrera, en lugar de mostrar
   pestañas vacías sin explicación.
6. **Given** la pantalla «Elige tu carrera», **When** el alumno no elige nada,
   **Then** no puede entrar a las pestañas, pero sí cerrar sesión.

---

### User Story 2 - La oferta de las 11 carreras se mantiene al día con cuidado (Priority: P1)

La actualización programada que hoy cubre solo Sistemas pasa a cubrir las 11
carreras. Pide la página de una carrera a la vez, con una pausa larga entre cada
una, y solo las carreras cuya oferta ya venció. Si el portal da señales de
bloquear el tráfico automatizado, la actualización se detiene de inmediato y lo
deja registrado, sin insistir.

**Why this priority**: Sin oferta reciente de cada carrera, elegir carrera no
sirve. Y si el portal bloquea a la app, se pierde la oferta de todas.

**Independent Test**: Forzar una actualización de todas las carreras y comprobar
que las 11 quedan con oferta y fecha de actualización, que nunca hubo dos
peticiones al portal con menos de 20 segundos entre ellas y que el registro
muestra cada carrera. Simular una respuesta de bloqueo en la tercera carrera y
comprobar que no se pide ninguna más y que el registro muestra el bloqueo.

**Acceptance Scenarios**:

1. **Given** la actualización programada, **When** corre y varias carreras tienen
   la oferta vencida, **Then** las actualiza una por una, con una pausa de 30
   segundos (±10) entre peticiones al portal.
2. **Given** una carrera con la oferta todavía vigente, **When** corre la
   actualización programada, **Then** esa carrera no se pide al portal y no
   cuenta para la pausa.
3. **Given** una actualización en curso, **When** el portal responde que el
   acceso está prohibido, que hay demasiadas peticiones o con su página de
   verificación de tráfico, **Then** la actualización se detiene sin pedir las
   carreras que faltaban, sin reintentar, y queda registrado un fallo propio de
   «portal bloqueado».
4. **Given** el portal, **When** la actualización lee cualquier carrera, **Then**
   también actualiza la lista de carreras con su nombre y su clave, sin hacer
   peticiones extra.
5. **Given** el portal agrega una carrera nueva, **When** corre la siguiente
   actualización, **Then** la carrera aparece en la lista para elegir y su oferta
   se carga en la misma o en la siguiente actualización.
6. **Given** una actualización forzada a mano para todas las carreras, **When**
   corre, **Then** respeta las mismas pausas y la misma regla de bloqueo.

---

### User Story 3 - Cambiar de carrera sin perder nada (Priority: P2)

Un alumno eligió la carrera equivocada, o cambió de carrera en el Tec. Desde el
menú de la barra superior cambia a otra. La app le muestra la nueva carrera.
Si después regresa a la anterior, encuentra su avance, sus materias elegidas,
sus profesores excluidos y sus horarios guardados como los dejó.

**Why this priority**: Equivocarse de carrera debe ser fácil de corregir y sin
riesgo, pero no impide usar la app.

**Independent Test**: Con una cuenta con avance, selecciones, exclusiones y un
horario guardado en una carrera, cambiar a otra, comprobar que no aparece nada de
la primera, regresar y comprobar que todo sigue igual.

**Acceptance Scenarios**:

1. **Given** un alumno con carrera elegida, **When** abre el menú de la barra
   superior, **Then** ve su carrera actual y una opción para cambiarla.
2. **Given** el alumno cambia de carrera, **When** la app termina de cambiar,
   **Then** las cuatro pestañas y sus contadores muestran solo datos de la nueva
   carrera, y un aviso confirma el cambio.
3. **Given** un alumno que cambió de carrera, **When** regresa a la anterior,
   **Then** su avance, materias elegidas, profesores excluidos y horarios
   guardados de esa carrera están intactos.
4. **Given** un alumno que cambió de carrera, **When** revisa su rango de horas,
   **Then** es el mismo que tenía: el rango es de la cuenta, no de la carrera.

---

### Edge Cases

- **El portal renombra una carrera**: la siguiente actualización cambia el nombre
  que se muestra; la elección de los alumnos no cambia porque se guarda por
  clave.
- **El portal deja de listar una carrera**: la carrera no se borra. Quien la
  tenía elegida conserva sus datos y la oferta queda como la última conocida,
  igual que los grupos que desaparecen hoy.
- **Claves que solo cambian en mayúsculas** (`a` y una hipotética `A`): son
  carreras distintas; la clave se respeta tal como la escribe el portal.
- **La lista de carreras todavía no se ha leído del portal** (por ejemplo, justo
  después del despliegue): la pantalla «Elige tu carrera» muestra las carreras
  que ya se conocen; si no hay ninguna, explica que la oferta aún no se ha
  cargado.
- **Bloqueo a mitad de la actualización**: las carreras ya actualizadas en esa
  corrida conservan su nueva oferta; las demás conservan la anterior. La
  siguiente revisión programada empieza de nuevo y, si el bloqueo sigue, se
  detiene en la primera petición.
- **Un alumno con datos en varias carreras** antes de esta fase: si tiene datos
  del plan 1, queda con el plan 1; si solo tiene datos de otra carrera, queda con
  esa; en cualquier otro caso ve la pantalla de elegir.
- **Un horario guardado de otra carrera**: no se muestra ni se cuenta en
  Guardados mientras el alumno está en otra carrera, y reaparece al volver.
- **Dos pestañas del navegador abiertas** y el alumno cambia de carrera en una: al
  recargar la otra, muestra la carrera nueva.

## Requirements *(mandatory)*

### Functional Requirements

**Lista de carreras**

- **FR-001**: Al leer el portal, el sistema MUST obtener la lista de carreras con
  su clave y su nombre de la misma página que ya descarga, sin peticiones
  adicionales, y guardar o actualizar el nombre de cada una.
- **FR-002**: El catálogo MUST listar todas las carreras conocidas con su clave,
  su nombre y si ya tienen oferta cargada, aunque alguna todavía no tenga grupos.
- **FR-003**: Una carrera que el portal deja de listar MUST conservarse con sus
  datos y su última oferta conocida.

**Actualización de las 11 carreras**

- **FR-004**: La actualización de la oferta MUST cubrir todas las carreras
  conocidas, no una lista fija.
- **FR-005**: Cada carrera MUST mantener su propia vigencia de 3 días: solo se
  pide al portal una carrera cuya oferta ya venció, salvo en una actualización
  forzada.
- **FR-006**: El sistema MUST pedir al portal una carrera a la vez, nunca en
  paralelo.
- **FR-007**: Entre dos peticiones al portal MUST pasar una pausa de 30 segundos
  con una variación aleatoria de ±10 segundos, sea cual sea el disparador
  (proceso programado, actualización forzada o actualización automática local).
- **FR-008**: Si el portal responde que el acceso está prohibido, que hay
  demasiadas peticiones o con su página de verificación de tráfico, el sistema
  MUST detener toda la actualización en curso sin pedir las carreras restantes y
  sin reintentar esa respuesta.
- **FR-009**: Un bloqueo MUST registrarse como un fallo propio («portal
  bloqueado»), distinto de «portal no disponible», visible en el estado de la
  actualización y en el resumen del proceso programado.
- **FR-010**: El resumen del proceso programado MUST mostrar el resultado de cada
  carrera: actualizada (con número de grupos), vigente, fallida o no intentada
  por un bloqueo.

**Carrera del alumno**

- **FR-011**: Cada cuenta MUST guardar una sola carrera elegida, que se conserva
  entre sesiones y dispositivos.
- **FR-012**: Un alumno sin carrera elegida MUST ver la pantalla «Elige tu
  carrera» antes de cualquier pestaña. La pantalla lista las carreras conocidas
  con su nombre y clave, y permite cerrar sesión.
- **FR-013**: El alumno MUST poder cambiar de carrera en cualquier momento desde
  el menú de cuenta de la barra superior, que también muestra la carrera actual.
- **FR-013a**: Inicio MUST mostrar la carrera actual arriba de su título y en la
  línea de la última actualización de la oferta. La barra superior no lleva
  etiqueta de carrera.
- **FR-013b**: Después de cambiar de carrera, la app MUST confirmar el cambio con
  un aviso que permite deshacerlo durante 6 segundos.
- **FR-014**: Todas las pestañas (Mi avance, Materias, Horarios, Guardados), sus
  contadores y la generación de horarios MUST usar la carrera del alumno.
- **FR-015**: Elegir una carrera sin oferta cargada MUST estar permitido, y la
  app MUST mostrar el aviso «Aún no hay grupos cargados para <carrera>.».

**Datos por carrera**

- **FR-016**: Cambiar de carrera MUST NOT borrar ningún dato. El avance, las
  materias elegidas, los profesores excluidos y los horarios guardados de cada
  carrera se conservan y vuelven a mostrarse al regresar a ella.
- **FR-017**: Guardados MUST mostrar y contar solo los horarios de la carrera
  actual.
- **FR-018**: El rango de horas («Entro después de», «Salgo antes de») MUST seguir
  siendo uno por cuenta, compartido por todas las carreras.

**Usuarios existentes**

- **FR-019**: Al entrar en vigor esta fase, cada cuenta con datos del plan 1 MUST
  quedar con el plan 1 como carrera; una cuenta con datos de una sola carrera
  distinta MUST quedar con esa; las demás cuentas eligen al entrar.

### Key Entities

- **Carrera (plan de estudios)**: una carrera del portal. Tiene una clave (tal
  como la escribe el portal, sensible a mayúsculas), un nombre, si tiene oferta
  cargada y la fecha de su última actualización exitosa. Ya existe; esta fase le
  agrega el nombre y la vuelve elegible.
- **Carrera elegida**: la carrera de una cuenta. Una por cuenta, opcional hasta
  que el alumno elige, y se puede cambiar.
- **Datos del alumno por carrera**: avance, materias elegidas, profesores
  excluidos y horarios guardados. Ya pertenecen a materias y grupos de una
  carrera, así que quedan separados por carrera sin cambiar su forma.
- **Fallo «portal bloqueado»**: un nuevo tipo de resultado de una actualización,
  junto a los que ya existen (portal no disponible, sin resultados, etc.).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un alumno de cualquiera de las 11 carreras entra por primera vez,
  elige su carrera y ve sus materias en menos de un minuto, sin ayuda.
- **SC-002**: Durante 9 días seguidos sin intervención, cada una de las 11
  carreras tiene al menos una actualización exitosa cada 3 días.
- **SC-003**: El portal recibe como máximo una petición por carrera cada 3 días,
  salvo las actualizaciones forzadas a mano, y nunca dos peticiones con menos de
  20 segundos entre ellas.
- **SC-004**: Ante una respuesta de bloqueo, el portal no recibe ninguna petición
  más en esa actualización.
- **SC-005**: Al cambiar de carrera y regresar, el 100 % de los datos de la
  carrera original sigue intacto.
- **SC-006**: Ningún alumno que ya tenía datos del plan 1 ve la pantalla de
  elegir carrera.
- **SC-007**: El costo mensual sigue en cero y la base de datos con las 11
  carreras ocupa menos del 10 % del almacenamiento del plan gratuito.

## Assumptions

- El portal sigue publicando la lista de carreras en la misma página de horarios,
  con la clave en cada opción. Hoy son 11.
- Los nombres se muestran con acentos y mayúsculas normales a partir de los que
  escribe el portal. Es solo presentación: una palabra nueva que la app no
  conozca se muestra con mayúsculas normales y sin agregarle acentos.
- La actualización completa de las 11 carreras, con las pausas, tarda entre 4 y 8
  minutos. Cabe en la duración máxima del proceso programado y en el tiempo que
  el servidor gratuito permanece despierto.
- Las materias se identifican por su clave dentro de cada carrera: la misma clave
  en dos carreras son dos materias distintas, y el avance no se comparte entre
  ellas.
- La regla de vigencia de 3 días y el proceso programado diario de la spec 009 se
  mantienen; esta fase solo cambia qué carreras cubren y cómo se espacian las
  peticiones.
- Quedan pendientes de DE-01 (T027, T028, T038) y se retoman aparte; esta fase no
  depende de ellos.

## Traceability

- Decisión del responsable del producto: 2026-12-31, en la conversación posterior
  al cambio del portal a la página nueva (PR #92).
- Relacionada con US-01 (scraper con caché, [001](../001-scraper-horarios-cache/spec.md)),
  US-03 (avance, [003](../003-control-avance-materias/spec.md)), US-04
  (preferencias, [004](../004-filtros-preferencias/spec.md)), US-06 (guardados,
  [006](../006-horarios-favoritos/spec.md)) y DE-01 (despliegue,
  [009](../009-despliegue-nube/spec.md)), que dejó «varios planes de estudio»
  pendiente para una fase futura.
- Le sigue la spec 011 (modo invitado), que también pedirá la carrera.
