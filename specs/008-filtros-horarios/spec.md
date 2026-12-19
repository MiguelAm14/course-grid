# Feature Specification: Filtros de opciones de horario

**Feature Branch**: `008-filtros-horarios`

**Created**: 2026-12-18

**Status**: Approved

**Input**: User description: "Filtros de opciones de horario (fase post-MVP, decisión del responsable del producto del 2026-12-18). Objetivo: que el alumno afine las combinaciones generadas sin salir de Horarios. Materias sigue siendo el filtro inicial y el turno se reemplaza por un rango de horas que se guarda en la cuenta. En Horarios, un panel «Ajustar opciones» con orden, rango de horas, máximo de horas libres, apartar un horario libre, quitar una materia por ahora, excluir profesores, fijar un grupo, empalme en la hora extra y contador de opciones. Los filtros del panel duran solo mientras el alumno está en la pantalla, salvo el rango de horas. Todo se aplica en el servidor. Primero el servidor; la interfaz del panel requiere un mockup aprobado. Fuera de alcance: días libres, guardar los filtros del panel, límites de créditos y prerrequisitos."

## Contexto y alcance

Hoy el alumno solo puede acotar sus horarios desde Materias: elige materias,
excluye profesores y escoge un turno (Mañana, Tarde o Cualquiera). Si en Horarios
ve que las opciones no le convencen, tiene que regresar a Materias, cambiar algo y
volver a generar. Además, el turno es una restricción gruesa: no permite decir
«entro después de las 8» o «quiero comer de 14:00 a 15:00».

Esta fase permite **afinar las opciones sin salir de Horarios**. Materias sigue
siendo el filtro inicial; Horarios agrega un panel «Ajustar opciones» que reduce y
ordena las combinaciones al momento.

Todas las reglas de esta fase (filtrar, ordenar, contar y permitir empalmes en la
hora extra) las aplica el servidor. La interfaz solo envía lo que el alumno eligió
y muestra el resultado; no filtra, no reordena y no descarta combinaciones por su
cuenta.

**Orden de entrega**: primero las reglas del servidor (historias 1 a 6 del lado del
servidor). Antes de construir la interfaz del panel se presenta un mockup al
responsable del producto, y la interfaz se construye solo cuando el mockup está
aprobado.

## Clarifications

### Session 2026-12-18

- Q: ¿Los filtros del panel se guardan en la cuenta? → A: No. Duran solo mientras
  el alumno está en Horarios. Las excepciones son el rango de horas, que reemplaza
  al turno y se guarda como hoy se guarda el turno, y los profesores excluidos, que
  ya son una preferencia guardada y se comparten con Materias.
- Q: ¿El rango de horas reemplaza al turno? → A: Sí. El control Mañana/Tarde
  desaparece.
- Q: ¿Qué es «empalme en la hora extra»? → A: Hay materias con una sesión más larga
  que las demás (por ejemplo, Gestión de proyectos de software de lunes a jueves de
  12:00 a 13:00 y el viernes de 12:00 a 14:00). El alumno puede aceptar perderse
  parte de esa sesión larga para tomar otra clase en ese tiempo. Se activa por
  materia, se pueden marcar varias, solo aplica en sesiones de más de una hora y el
  empalme puede crecer hasta que quede una hora de esa sesión.
- Q: ¿Qué ideas de la lluvia de ideas entran? → A: Ordenar, rango de horas, máximo
  de horas libres, apartar un horario, quitar una materia por ahora, excluir
  profesores, fijar un grupo, empalme en la hora extra y contador. Días libres
  queda fuera porque casi no aplica en el Tec.
- Q: ¿A qué rango equivale el turno que el alumno ya tenía? → A: El alumno puede
  cambiar el rango cuando quiera; como punto de partida, Mañana es «salgo antes de
  15:00» y Tarde es «entro después de 12:00».
- Q: ¿El empalme en la hora extra se activa o se sugiere solo? → A: No. Es siempre
  una decisión del alumno: ninguna materia viene marcada y la aplicación no lo
  sugiere.
- Q: ¿Se aprueba la spec? → A: Sí, el responsable del producto la aprobó el
  2026-12-18.

### Session 2026-12-19 (mockup de la interfaz, FR-027)

- Q: ¿Se aprueba el mockup del panel? → A: Sí, el responsable del producto aprobó
  el 2026-12-19 la tercera versión. Son las pantallas «FO3-*» del lienzo de diseño
  del proyecto (https://claude.ai/artifact/QkWCDBkSwcshEL9HZ3hTtX). Las dos
  versiones anteriores se descartaron: la primera se veía saturada y de la segunda
  se eligió la opción B (resumen en lista).
- Q: ¿Cómo es el panel aprobado? → A: Se llama «Ajustes». En escritorio es una
  columna a la derecha de Horarios, abierta desde el inicio, con un enlace «Ocultar».
  Tiene una fila por ajuste con su valor actual y solo una fila abierta a la vez:
  Ordenar, Horas de clase, Horas libres, Horas apartadas, Materias, Profesores
  excluidos y Empalme. Cada fila se abre ahí mismo. Debajo va «Quitar mis ajustes».
- Q: ¿Hay un botón «Ajustar opciones»? → A: No. Con el panel oculto, y siempre en
  celular, se muestra una fila de resumen («N de M opciones, con K ajustes») con
  «Mostrar» o «Cambiar». En celular el panel es una hoja inferior con «Ver las N
  opciones».
- Q: ¿Cómo se distingue un valor que el alumno cambió? → A: Con una etiqueta de
  marcatexto amarilla con texto oscuro, en claro y en oscuro. Un valor sin cambiar
  se ve en gris. El amarillo nunca lleva texto blanco.
- Q: ¿Dónde se fija un grupo? → A: En el menú «···» de la fila de la materia, en la
  tabla bajo el calendario. El mismo menú permite excluir al profesor, quitar la
  materia por ahora y permitir el empalme en la hora extra (sin marcar).
- Q: ¿Cómo se ve el empalme? → A: Con la etiqueta «Con empalme» en el encabezado y
  en la tira, el detalle («Viernes de 13:00 a 14:00: X pierde 1 h por Y») bajo los
  datos de la opción y en la fila de la materia, y en el calendario las dos clases
  lado a lado con la hora perdida rayada. En Guardados, la tarjeta lleva la misma
  etiqueta y el mismo detalle.
- Q: ¿Qué pasa con el turno en Materias? → A: Lo reemplaza «Horas de clase», con
  dos selectores («Entro después de», «Salgo antes de») y los atajos Mañana, Tarde
  y Todo el día, que solo llenan los selectores.
- Q: ¿El calendario dibuja los horarios apartados como en el mockup? → A: Sí
  (decisión del responsable del producto del 2026-12-19, cierre de FO-01). Cada
  horario apartado que se envió se dibuja como una banda «Apartado, 9:00 a 10:00»
  en los días que aplica, y ese tiempo deja de mostrarse como «Hora libre». Es solo
  presentación de los ajustes del alumno: no filtra nada.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Elegir el rango de horas en lugar del turno (Priority: P1)

El alumno indica a qué hora quiere entrar como muy temprano y a qué hora quiere
salir como muy tarde. Esto reemplaza a Mañana/Tarde, se guarda en su cuenta y se
puede ajustar tanto en Materias como en el panel de Horarios.

**Why this priority**: Es la restricción más usada y hoy es demasiado gruesa.
Reemplaza un control existente, así que define la base sobre la que se apoyan los
demás filtros.

**Independent Test**: Con una selección de materias, fijar «entro después de 8:00»
y «salgo antes de 15:00»; todas las combinaciones resultantes empiezan a las 8:00 o
después y terminan a las 15:00 o antes. Cerrar sesión y volver: el rango sigue.

**Acceptance Scenarios**:

1. **Given** un alumno sin rango definido, **When** genera horarios, **Then** no
   se aplica ninguna restricción de horas.
2. **Given** un rango de 8:00 a 15:00, **When** genera horarios, **Then** ninguna
   clase de ninguna combinación empieza antes de 8:00 ni termina después de 15:00.
3. **Given** un alumno que cambia el rango desde el panel de Horarios, **When**
   abre Materias, **Then** ve el mismo rango.
4. **Given** un alumno que tenía el turno Tarde, **When** entra por primera vez
   tras el cambio, **Then** su rango equivale a su turno anterior (ver
   Assumptions).

---

### User Story 2 - Ordenar las opciones (Priority: P1)

El alumno elige cómo se ordenan las opciones: sales más temprano, entras más tarde
o menos horas libres a la semana.

**Why this priority**: Con decenas o cientos de opciones, ver primero las que más
le convienen ahorra más tiempo que cualquier filtro.

**Independent Test**: Con varias opciones, elegir «Sales más temprano»; la opción 1
es la de salida más temprana y cada opción siguiente sale a la misma hora o más
tarde.

**Acceptance Scenarios**:

1. **Given** «Sales más temprano», **When** se muestran las opciones, **Then**
   están ordenadas por hora de salida más tardía de la semana, de menor a mayor.
2. **Given** «Entras más tarde», **When** se muestran las opciones, **Then** están
   ordenadas por hora de entrada más temprana de la semana, de mayor a menor.
3. **Given** «Menos horas libres», **When** se muestran las opciones, **Then**
   están ordenadas por tiempo libre a la semana, de menor a mayor.
4. **Given** dos opciones empatadas en el criterio, **When** se ordenan, **Then**
   conservan entre sí el orden que tendrían sin criterio.

---

### User Story 3 - Limitar el tiempo libre y apartar un horario (Priority: P2)

El alumno pone un máximo de horas libres a la semana (o pide «sin huecos») y aparta
un horario que quiere libre, por ejemplo de 14:00 a 15:00 para comer, todos los
días o solo algunos.

**Why this priority**: Son las dos razones más comunes para descartar una opción a
mano: demasiados huecos o una clase justo a la hora de comer o de trabajar.

**Independent Test**: Apartar de 14:00 a 15:00 de lunes a viernes; ninguna opción
tiene clase en ese tramo. Poner «máximo 2 h libres»; ninguna opción tiene más de 2
horas libres a la semana.

**Acceptance Scenarios**:

1. **Given** un máximo de 2 horas libres a la semana, **When** se generan opciones,
   **Then** todas tienen 2 horas libres o menos.
2. **Given** «sin huecos», **When** se generan opciones, **Then** ninguna tiene
   tiempo libre entre clases en ningún día.
3. **Given** un horario apartado de 14:00 a 15:00 solo los martes y jueves,
   **When** se generan opciones, **Then** ninguna tiene clase martes o jueves entre
   14:00 y 15:00, y los demás días no se restringen.
4. **Given** varios horarios apartados, **When** se generan opciones, **Then** se
   respetan todos a la vez.

---

### User Story 4 - Afinar materias, profesores y grupos desde Horarios (Priority: P2)

Desde el panel, el alumno quita una materia por ahora sin perder su selección,
excluye a un profesor y fija el grupo de una materia que le gustó en la opción que
está viendo, para explorar las demás opciones alrededor de ese grupo.

**Why this priority**: Evita ir y volver a Materias. Fijar un grupo es la forma más
directa de construir un horario a partir de una opción que casi le convence.

**Independent Test**: En una opción, fijar el grupo de una materia; todas las
opciones resultantes tienen ese grupo. Quitar otra materia por ahora; ninguna
opción la incluye, y al volver a activarla regresa sin haberla buscado de nuevo.

**Acceptance Scenarios**:

1. **Given** una materia quitada por ahora, **When** se generan opciones, **Then**
   ninguna la incluye y la materia sigue en la selección del alumno.
2. **Given** un profesor excluido desde el panel, **When** el alumno abre Materias,
   **Then** el profesor aparece excluido ahí también, y al revés.
3. **Given** el grupo A de una materia fijado, **When** se generan opciones,
   **Then** todas usan ese grupo para esa materia.
4. **Given** grupos fijados en varias materias, **When** se generan opciones,
   **Then** se respetan todos.
5. **Given** un grupo fijado que deja cero opciones, **When** se muestra el
   resultado, **Then** se indica que el grupo fijado es la causa (ver historia 5).

---

### User Story 5 - Saber cuántas opciones quedan y por qué no hay (Priority: P2)

Cada cambio en el panel muestra al momento cuántas opciones quedan. Si no queda
ninguna, la aplicación dice qué filtro las está eliminando y cuántas habría sin él.

**Why this priority**: Sin esta información el alumno no sabe qué filtro aflojar y
acaba quitándolos todos.

**Independent Test**: Activar filtros hasta llegar a cero opciones; la aplicación
nombra el filtro responsable y cuántas opciones habría al quitarlo.

**Acceptance Scenarios**:

1. **Given** 48 opciones sin filtros, **When** el alumno aparta un horario,
   **Then** ve el nuevo total (por ejemplo «12 de 48 opciones»).
2. **Given** filtros que dejan cero opciones, **When** se muestra el resultado,
   **Then** se nombra cada filtro activo cuya sola eliminación devolvería opciones,
   con el número de opciones que habría.
3. **Given** cero opciones aun sin ningún filtro del panel, **When** se muestra el
   resultado, **Then** se explica la causa como hoy (por ejemplo, materias que
   siempre chocan) y no se culpa a ningún filtro.

---

### User Story 6 - Empalme en la hora extra (Priority: P3)

Para una materia con alguna sesión de más de una hora, el alumno acepta perderse
parte de esa sesión para tomar otra clase en ese tiempo. Las opciones que usan este
permiso se marcan «con empalme» y dicen qué tiempo se pierde.

**Why this priority**: Resuelve un caso real del Tec (sesiones largas los viernes),
pero cambia la regla base de «sin empalmes», así que va al final y siempre de forma
explícita.

**Independent Test**: Con Gestión de proyectos de software (lunes a jueves de 12:00
a 13:00 y viernes de 12:00 a 14:00) marcada y otra materia con clase el viernes de
13:00 a 14:00, aparecen opciones que antes no existían, marcadas «con empalme» y con
la indicación «pierdes 1 h de Gestión de proyectos de software el viernes».

**Acceptance Scenarios**:

1. **Given** una materia sin marcar, **When** se generan opciones, **Then** no se
   permite ningún empalme con ella (regla de siempre).
2. **Given** una materia marcada con una sesión de 2 horas, **When** otra clase se
   empalma con la segunda hora, **Then** la opción es válida y se marca «con
   empalme».
3. **Given** una sesión de 3 horas de una materia marcada, **When** otras clases se
   empalman con 2 de esas horas, **Then** la opción es válida; **When** se empalman
   con las 3, **Then** no lo es.
4. **Given** una sesión de 1 hora de una materia marcada, **When** otra clase se
   empalma con ella, **Then** la opción no es válida.
5. **Given** un empalme permitido, **When** se muestra la opción, **Then** la otra
   clase aparece completa y solo la materia marcada pierde tiempo.
6. **Given** varias materias marcadas, **When** se generan opciones, **Then** cada
   una aplica la regla por separado.

---

### Edge Cases

- **Rango que deja una materia sin grupos**: si ningún grupo de una materia cabe en
  el rango, el resultado es cero opciones y se nombra el rango como causa.
- **Rango inválido**: si la hora de entrada es igual o posterior a la de salida, no
  se acepta y se explica por qué.
- **Horario apartado que no toca ninguna clase**: no cambia el resultado; el
  contador lo refleja.
- **Grupo fijado que ya no está en la oferta**: se descarta el fijado y se avisa al
  alumno, porque los filtros del panel son temporales.
- **Materia quitada que estaba fijada**: quitarla también quita el grupo fijado.
- **Quitar todas las materias**: no hay opciones; se indica que no queda ninguna
  materia activa.
- **Empalme entre dos materias marcadas**: el tiempo empalmado se descuenta de una
  sola de ellas; la otra conserva su sesión completa.
- **Una clase que se empalma con dos sesiones a la vez**: no se permite; la clase
  que no está marcada siempre es completa y sin empalmes.
- **Empalme y tiempo libre**: el tiempo perdido en una sesión larga no cuenta como
  tiempo libre.
- **Empalme y horario apartado**: un horario apartado nunca se ocupa, ni siquiera
  con un empalme permitido.
- **Muchas combinaciones**: el contador refleja el total aunque solo se muestre una
  parte, como hoy.
- **Horarios guardados**: guardar una opción «con empalme» la guarda tal cual; en
  Guardados se sigue viendo marcada como «con empalme».

## Requirements *(mandatory)*

### Functional Requirements

**Rango de horas (historia 1)**

- **FR-001**: El sistema MUST permitir definir una hora de entrada mínima y una
  hora de salida máxima, cada una opcional, en horas enteras o medias horas.
- **FR-002**: Con un rango definido, el sistema MUST considerar solo los grupos
  cuyas sesiones empiezan en o después de la hora de entrada y terminan en o antes
  de la hora de salida.
- **FR-003**: El rango MUST guardarse en la cuenta del alumno y ser el mismo en
  Materias y en el panel de Horarios.
- **FR-004**: El rango MUST reemplazar a la preferencia de turno. Los alumnos que
  ya tenían turno MUST conservar un rango equivalente (ver Assumptions).
- **FR-005**: El sistema MUST rechazar un rango cuya entrada no sea anterior a la
  salida, con un mensaje que lo explique.

**Orden (historia 2)**

- **FR-006**: El sistema MUST ordenar las opciones según el criterio elegido:
  salida más temprana, entrada más tarde o menos tiempo libre a la semana.
- **FR-007**: Sin criterio elegido, el sistema MUST conservar el orden actual de
  las combinaciones; con criterio, los empates MUST conservar ese orden entre sí.
- **FR-008**: El orden MUST aplicarse a todas las combinaciones antes de limitar
  cuántas se envían, para que la opción 1 sea la mejor de todas y no solo de las
  primeras.

**Tiempo libre y horarios apartados (historia 3)**

- **FR-009**: El sistema MUST permitir un máximo de tiempo libre a la semana,
  incluido cero («sin huecos»), y descartar las opciones que lo superen. El tiempo
  libre se mide como hoy: la suma de los huecos entre clases de cada día.
- **FR-010**: El sistema MUST permitir apartar uno o más tramos de horas, cada uno
  con sus días, y descartar las opciones con alguna clase que toque un tramo
  apartado en uno de sus días.

**Materias, profesores y grupos (historia 4)**

- **FR-011**: El sistema MUST permitir quitar materias de la generación sin
  quitarlas de la selección guardada del alumno.
- **FR-012**: Excluir o volver a incluir a un profesor desde el panel MUST cambiar
  la misma preferencia que se edita en Materias.
- **FR-013**: El sistema MUST permitir fijar un grupo por materia y considerar solo
  ese grupo para esa materia.
- **FR-014**: Un grupo fijado que ya no está activo en la oferta MUST ignorarse, y
  la respuesta MUST indicarlo para que la interfaz avise al alumno.

**Contador y causas (historia 5)**

- **FR-015**: Cada resultado MUST incluir el total de opciones que cumplen los
  filtros y el total que habría sin los filtros del panel.
- **FR-016**: Si los filtros dejan cero opciones, el resultado MUST nombrar cada
  filtro activo cuya sola eliminación devolvería opciones, con el número de
  opciones que habría.
- **FR-017**: Si no hay opciones aun sin filtros del panel, el resultado MUST
  conservar la explicación actual de la causa y no culpar a ningún filtro.

**Empalme en la hora extra (historia 6)**

- **FR-018**: El sistema MUST permitir marcar una o más materias para «empalme en
  la hora extra». Sin marcar, la regla de siempre se mantiene: ningún empalme.
  Ninguna materia viene marcada por defecto y la aplicación MUST NOT sugerir ni
  activar el empalme por su cuenta: es siempre una decisión del alumno.
- **FR-019**: Para una materia marcada, una clase de otra materia MAY empalmarse
  con una sesión suya solo si esa sesión dura más de una hora y, sumando todos sus
  empalmes, conserva al menos una hora sin empalmar.
- **FR-020**: La clase que se empalma con la sesión larga MUST ser completa: no
  pierde tiempo ni se empalma con ninguna otra clase. Si dos materias marcadas se
  empalman, el tiempo se descuenta de una sola.
- **FR-021**: Cada opción con empalme MUST indicar qué materia pierde tiempo, qué
  día, de qué hora a qué hora y cuánto en total.
- **FR-022**: El tiempo perdido por empalme MUST NOT contar como tiempo libre, y un
  horario apartado MUST NOT ocuparse ni siquiera con un empalme permitido.
- **FR-023**: Un horario guardado que tenga empalme MUST seguir viéndose «con
  empalme» en Guardados.

**Reglas generales**

- **FR-024**: Todos los filtros, el orden, el conteo y la regla de empalme MUST
  aplicarse en el servidor. La interfaz MUST NOT filtrar, reordenar ni descartar
  combinaciones.
- **FR-025**: Los filtros del panel (orden, tiempo libre, horarios apartados,
  materias quitadas, grupos fijados y materias marcadas para empalme) MUST NOT
  guardarse en la cuenta. Duran mientras el alumno está en Horarios.
- **FR-026**: Las reglas existentes se mantienen: una sección por materia, solo
  oferta activa, profesores excluidos, sin límites de créditos ni prerrequisitos.
- **FR-027**: La interfaz del panel MUST construirse solo después de que el
  responsable del producto apruebe un mockup.

**Interfaz (se detalla tras aprobar el mockup)**

- **FR-028**: Horarios MUST ofrecer un panel «Ajustes» (hoja inferior en
  celular) con todos los filtros de esta spec y un botón para restablecerlos.
- **FR-029**: El panel MUST mostrar el contador «N de M opciones» y, con cero
  opciones, las causas de FR-016 con una acción para quitar cada filtro nombrado.
- **FR-030**: Materias MUST mostrar el rango de horas en lugar del control de
  turno.
- **FR-031**: Fijar un grupo MUST poder hacerse desde la materia en la opción que
  se está viendo.
- **FR-032**: Las opciones con empalme MUST marcarse «con empalme» en la tira de
  opciones, en el encabezado y en el calendario, donde el tramo empalmado se
  distingue a simple vista.
- **FR-033**: El panel MUST ser accesible con teclado y lector de pantalla y
  cumplir las mismas reglas de contraste, foco visible y tamaño de objetivos que
  el resto de la aplicación.

### Key Entities *(include if feature involves data)*

- **Rango de horas**: entrada mínima y salida máxima del alumno, ambas opcionales.
  Se guarda en su cuenta y reemplaza al turno.
- **Ajustes de opciones**: lo que el alumno eligió en el panel para una consulta:
  orden, máximo de tiempo libre, horarios apartados, materias quitadas, grupos
  fijados y materias marcadas para empalme. Es temporal; no se guarda.
- **Horario apartado**: tramo de horas (inicio y fin) con los días en que aplica.
- **Empalme**: en una opción, el tramo en que una clase ocupa parte de una sesión
  larga de una materia marcada: materia afectada, día, inicio, fin y duración.
- **Resultado de generación**: opciones devueltas, total que cumple los filtros,
  total sin los filtros del panel y, si no hay opciones, los filtros responsables.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Con una selección típica (hasta 8 materias de la oferta real), el
  alumno ve el resultado de cada cambio en el panel en menos de 1 segundo.
- **SC-002**: Un alumno puede pasar de «muchas opciones» a las que le convienen sin
  salir de Horarios: ninguno de los filtros de esta spec obliga a volver a Materias.
- **SC-003**: Cuando los filtros dejan cero opciones, el 100 % de las veces se nombra
  al menos un filtro que, al quitarlo, devuelve opciones (salvo que no las haya ni
  sin filtros).
- **SC-004**: Ninguna opción mostrada viola un filtro activo: en pruebas con la
  oferta real, el 100 % de las opciones cumplen rango, tiempo libre, horarios
  apartados, grupos fijados y regla de empalme.
- **SC-005**: Sin ningún filtro del panel y sin materias marcadas para empalme, las
  combinaciones son exactamente las mismas que hoy, en el mismo orden.
- **SC-006**: El responsable del producto aprueba el mockup del panel antes de que
  empiece la construcción de la interfaz.

## Assumptions

- **Conversión del turno** (decidida por el responsable del producto): «Mañana» se
  convierte en «salgo antes de 15:00», «Tarde» en «entro después de 12:00» y
  «Cualquiera» en sin rango. Es solo el punto de partida; el alumno cambia el rango
  cuando quiera.
- El rango se mide contra cada sesión del grupo: un grupo con una sola sesión fuera
  del rango queda fuera.
- Las horas del rango y de los horarios apartados se eligen en pasos de media hora;
  la oferta del Tec usa horas en punto.
- «Una hora» en la regla de empalme son 60 minutos. Una sesión «de más de una hora»
  dura más de 60 minutos.
- Sin criterio de orden, se conserva el orden de hoy, que ya es determinista.
- El contador de «sin los filtros del panel» incluye los filtros que se guardan en
  la cuenta (selección, profesores excluidos y rango), porque esos son el punto de
  partida de Materias.
- Los ajustes del panel se pierden al salir de Horarios o recargar la página; no se
  guardan en el navegador.
- El límite actual de cuántas combinaciones se envían por consulta se mantiene; el
  alumno puede seguir pidiendo verlas todas.
- Guardar una opción con empalme no requiere cambiar los horarios guardados: el
  empalme se puede deducir de sus grupos.

## Traceability

- **Fase**: post-MVP, decisión del responsable del producto del 2026-12-18
  (constitución v1.1.0, Principio III).
- **Depende de**: US-04 (preferencias y turno), US-05 (motor sin empalmes), UX-01
  (Horarios con calendario y tira de opciones).
- **GitHub issue / Épica**: por crear al aprobar la spec.
