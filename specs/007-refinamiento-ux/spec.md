# Feature Specification: Refinamiento de la experiencia de usuario

**Feature Branch**: `007-refinamiento-ux`

**Created**: 2026-12-17

**Status**: Approved

**Input**: User description: "Refinamiento de la experiencia de usuario (fase post-MVP, solo frontend). Rediseñar la SPA de Course Grid para que sea intuitiva, sin cambiar backend ni contratos de API: navegación global, Inicio como tablero de estado, Mi avance, Materias, Horarios en calendario con tira de opciones, Guardados, sistema visual «Escritorio» con modo claro y oscuro, responsive y accesible."

## Contexto y alcance

El MVP (US-01…US-06) está completo, pero la aplicación resulta poco intuitiva:
no hay navegación entre pantallas, las páginas no indican qué paso sigue, elegir
materias requiere buscar, seleccionar y confirmar en controles redundantes, y los
horarios generados se muestran como listas de texto que obligan a reconstruir la
semana mentalmente.

Esta fase rediseña la experiencia completa del alumno **sin cambiar las reglas de
negocio ni el motor de horarios**. Todo lo que la interfaz muestra se obtiene de la
información que la aplicación ya ofrece hoy (catálogo, avance, preferencias,
combinaciones generadas y horarios guardados). La única excepción en el servidor
es permitir cambiar el nombre de un horario guardado (ver Clarifications).

La dirección visual fue elegida por el responsable del producto en el lienzo de
diseño de referencia: <https://claude.ai/artifact/QkWCDBkSwcshEL9HZ3hTtX>
(secciones «Tira de opciones v2», variante de barras, y «Las demás pantallas, con
la crítica aplicada»). El lienzo es la referencia visual; esta spec define el
comportamiento.

## Clarifications

### Session 2026-12-20 (indicador de carga)

- Q: Mientras una pantalla espera sus datos solo dice «Cargando…». ¿Se puede
  mostrar algo más claro sin recargar la vista? → A: Sí (decisión del responsable
  del producto del 2026-12-20). Una fila de cinco trazos de marcatextos con los
  colores de las materias que se encienden como una ola, junto a un texto que dice
  qué se carga («Cargando tu avance…», «Cargando materias…», «Generando
  horarios…»). Va arriba a la izquierda, donde empieza el contenido, y aparece a
  los 300 ms para que una carga rápida no parpadee; con movimiento reducido queda
  quieta. Toda pantalla nueva que espere datos usa el mismo indicador. Se
  descartaron un esqueleto de cada pantalla (más trabajo de mantener por pantalla)
  y un subrayado bajo el texto (se notaba poco).

### Session 2026-12-20 (deslizar entre días)

- Q: En celular el calendario muestra un día a la vez y se cambia con los botones de
  día. ¿Se puede cambiar también deslizando el dedo? → A: Sí (decisión del
  responsable del producto del 2026-12-20). Deslizar a la izquierda muestra el día
  siguiente y a la derecha el anterior; en el primer o el último día no pasa nada.
  Solo cuenta un gesto claramente horizontal, así que el desplazamiento vertical de
  la página no cambia. Los botones de día siguen siendo la forma principal y
  accesible, y el botón del día mostrado queda a la vista. Se descartó dibujar todos
  los días en una franja con desplazamiento horizontal: partiría las barras de las
  materias que van varios días seguidos (FR-036).

### Session 2026-12-19 (créditos)

- Q: ¿Se muestran los créditos si el portal no los publica? → A: No (decisión del
  responsable del producto del 2026-12-19). La tabla de horarios del portal no trae
  créditos, así que la parte de créditos de FR-013, el resumen de Materias y los
  créditos por materia quedan ocultos. Mostrar créditos reales queda pendiente: requiere
  otra fuente de datos del portal y su propia spec.

### Session 2026-12-17

- Q: El servidor no permite cambiar el nombre de un horario guardado. ¿Se deja
  fuera, se agrega una excepción mínima en el backend o se resuelve en el
  frontend guardando una copia? → A: Excepción mínima en el backend: una operación
  para cambiar solo el nombre de un horario guardado del propio alumno. No cambia
  el esquema de datos (el nombre ya se almacena) ni ninguna otra regla.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ver y comparar horarios en un calendario (Priority: P1)

Como alumno, quiero ver cada combinación generada como un calendario semanal y
compararlas rápidamente para elegir la que mejor se adapta a mi día.

**Why this priority**: Es la petición principal del responsable del producto y el
momento de mayor valor de la aplicación: decidir un horario. Hoy es la pantalla
más difícil de usar.

**Independent Test**: Con materias seleccionadas, abrir Horarios, recorrer varias
combinaciones con la tira de miniaturas y el teclado, consultar el detalle de una
materia y guardar una combinación; verificar que aparece como guardada.

**Acceptance Scenarios**:

1. **Given** un alumno con materias seleccionadas, **When** abre Horarios, **Then**
   ve la primera combinación como calendario semanal con una barra por materia por
   cada tramo de días consecutivos a la misma hora, y un encabezado «Opción 1 de N».
2. **Given** una combinación visible, **When** el alumno la observa, **Then** ve su
   hora de entrada más temprana, su hora de salida más tarde y sus horas libres
   entre clases, y los huecos entre clases de cada día aparecen marcados como
   tiempo libre.
3. **Given** varias combinaciones, **When** el alumno usa la tira de miniaturas,
   los botones anterior/siguiente o las flechas del teclado, **Then** cambia la
   combinación mostrada y la miniatura correspondiente queda marcada como actual.
4. **Given** una miniatura, **When** el alumno la mira, **Then** está etiquetada
   con la hora de salida y las horas libres de esa combinación, no con un número.
5. **Given** una materia en el calendario, **When** el alumno pasa el cursor sobre
   ella, la toca o la enfoca con el teclado, **Then** se resalta esa materia en el
   calendario y en la lista lateral, y ve su profesor, grupo, días, horario y salón.
6. **Given** una combinación no guardada, **When** el alumno pulsa «Guardar»,
   **Then** el botón pasa a «Guardado», la miniatura muestra la marca de guardado,
   el contador de Guardados aumenta y aparece un aviso con «Ver en Guardados» y
   «Deshacer».
7. **Given** el aviso de guardado visible, **When** el alumno pulsa «Deshacer»,
   **Then** el horario deja de estar guardado y todo vuelve al estado anterior.
8. **Given** un horario recién guardado, **When** el alumno no le pone nombre,
   **Then** recibe un nombre automático que describe la combinación (por ejemplo,
   «Sales a las 14:00, 1 h libre»).

---

### User Story 2 - Moverse por la aplicación sin perderse (Priority: P1)

Como alumno, quiero una navegación siempre visible que me muestre dónde estoy, en
qué orden van los pasos y cuánto llevo, para ir y volver entre pantallas sin usar
el botón atrás del navegador.

**Why this priority**: Sin navegación global cada pantalla es un callejón sin
salida; es la base sobre la que se apoyan las demás historias.

**Independent Test**: Desde cualquier pantalla, llegar a todas las demás con la
navegación, cambiar el tema y comprobar que la pestaña activa y los contadores son
correctos, sin recargar la página.

**Acceptance Scenarios**:

1. **Given** un alumno autenticado en cualquier pantalla, **When** mira la parte
   superior, **Then** ve el logo (que lleva a Inicio), el cambio de tema, su cuenta
   y las pestañas Mi avance, Materias, Horarios y Guardados, en ese orden.
2. **Given** la navegación visible, **When** el alumno elige una pestaña, **Then**
   la aplicación cambia de pantalla sin recargar y la pestaña queda marcada como
   actual.
3. **Given** materias seleccionadas y horarios guardados, **When** el alumno mira
   las pestañas, **Then** Materias muestra cuántas materias lleva seleccionadas y
   Guardados cuántos horarios tiene; un contador en cero no se muestra.
4. **Given** el sistema operativo en modo oscuro, **When** el alumno entra por
   primera vez, **Then** la aplicación se muestra en modo oscuro; **When** usa el
   cambio de tema, **Then** cambia de modo y la elección se recuerda en ese
   dispositivo.
5. **Given** un alumno no autenticado, **When** intenta abrir una pantalla
   protegida, **Then** se le envía a la pantalla de inicio de sesión como hoy.

---

### User Story 3 - Elegir materias de forma guiada (Priority: P2)

Como alumno, quiero encontrar y agregar las materias que me faltan sin conocer
sus nombres exactos, y decidir qué profesores no quiero, todo en una sola
pantalla clara.

**Why this priority**: Es el paso previo a generar horarios y hoy es confuso:
buscar exige pulsar un botón y luego elegir en una lista duplicada.

**Independent Test**: Con el avance marcado, abrir Materias, agregar una materia
desde las sugerencias y otra desde el buscador, excluir un profesor, cambiar el
turno y pulsar «Ver horarios».

**Acceptance Scenarios**:

1. **Given** el buscador vacío, **When** el alumno abre Materias, **Then** ve
   «Pendientes de tu plan»: materias que aún no aprueba y no están en su selección,
   cada una agregable con un clic.
2. **Given** el buscador, **When** el alumno escribe, **Then** los resultados se
   actualizan mientras escribe, sin botón de buscar, y nunca incluyen materias que
   ya aprobó; se informa cuántas se ocultaron por estar aprobadas.
3. **Given** resultados visibles, **When** el alumno usa las flechas y Enter,
   **Then** puede resaltar y agregar una materia sin usar el ratón; las materias ya
   seleccionadas aparecen como «En tu selección» y no se pueden volver a agregar.
4. **Given** una materia en la selección, **When** el alumno abre «Elegir
   profesores», **Then** ve sus profesores y puede desmarcar a los que no quiere;
   la materia indica cuántos profesores considera (por ejemplo, «Profesores: 2 de 3»).
5. **Given** la selección, **When** el alumno la mira, **Then** cada materia lleva
   el mismo color que tendrá en Horarios y Guardados, y ese color no cambia al
   agregar o quitar otras materias.
6. **Given** el turno, **When** el alumno elige Cualquiera, Mañana o Tarde, **Then**
   el cambio se guarda de inmediato.
7. **Given** cambios en la selección, profesores o turno, **When** se guardan,
   **Then** la pantalla indica «Cambios guardados»; si fallan, se revierten y se
   explica qué no se guardó.
8. **Given** una selección con materias, **When** el alumno pulsa «Ver horarios»,
   **Then** llega a Horarios con las combinaciones de esa selección.

---

### User Story 4 - Saber en qué paso voy al entrar (Priority: P2)

Como alumno, quiero que la pantalla de Inicio me diga en qué punto del proceso
estoy y qué hago después, y que me avise si algo cambió en la oferta.

**Why this priority**: Da sentido al flujo y es la puerta de entrada de quien
regresa; sin ella el alumno no sabe por dónde empezar.

**Independent Test**: Con distintos estados de datos (sin avance, con materias,
con horarios guardados, con un guardado afectado por la oferta), abrir Inicio y
verificar el paso actual, el resumen y la alerta.

**Acceptance Scenarios**:

1. **Given** un alumno, **When** abre Inicio, **Then** ve los cuatro pasos (Marca tu
   avance, Elige tus materias, Revisa tus horarios, Guarda tus favoritos), cada uno
   como listo, actual o pendiente, con un dato de estado y una acción.
2. **Given** pasos incompletos, **When** se muestra Inicio, **Then** el paso actual
   es el primero incompleto y su acción es el botón principal de la pantalla.
3. **Given** los cuatro pasos completos, **When** se muestra Inicio, **Then** la
   pantalla pasa a modo resumen («Todo listo para tu próximo semestre») y muestra el
   último horario guardado.
4. **Given** un horario guardado con al menos un grupo que ya no está en la oferta,
   **When** el alumno abre Inicio, **Then** ve arriba una alerta que lo explica y lo
   lleva a revisar sus guardados.
5. **Given** Inicio, **When** el alumno lo consulta, **Then** ve cuándo se actualizó
   por última vez la oferta del portal.

---

### User Story 5 - Marcar mi avance rápido (Priority: P3)

Como alumno, quiero marcar las materias que ya aprobé con el menor esfuerzo
posible y ver cuánto llevo.

**Why this priority**: Mejora una pantalla que ya funciona; su valor principal es
que alimenta las sugerencias y el filtro de Materias.

**Independent Test**: Filtrar por texto, marcar en lote las materias visibles,
cambiar entre Todas/Pendientes/Aprobadas y verificar conteos y progreso.

**Acceptance Scenarios**:

1. **Given** el plan del alumno, **When** abre Mi avance, **Then** el título indica
   cuántas materias aprobó del total del plan y ve su progreso en créditos.
2. **Given** la lista, **When** el alumno elige Todas, Pendientes o Aprobadas,
   **Then** la lista se filtra y cada opción muestra cuántas materias contiene.
3. **Given** un texto en el filtro, **When** quedan materias visibles, **Then**
   puede marcarlas todas como aprobadas con una sola acción.
4. **Given** una materia aprobada, **When** el alumno la ve, **Then** se distingue
   de una pendiente por algo más que el color (por ejemplo, la etiqueta «Aprobada»).
5. **Given** un cambio, **When** se guarda, **Then** se indica «Cambios guardados»;
   si falla, se revierte y se informa.

---

### User Story 6 - Administrar mis horarios guardados (Priority: P3)

Como alumno, quiero revisar mis horarios guardados de un vistazo, mantenerlos
ordenados y enterarme si alguno dejó de ser válido.

**Why this priority**: Mejora una pantalla existente; el valor de guardar ya
existe, aquí se vuelve más claro y recuperable.

**Independent Test**: Con varios horarios guardados (uno con un grupo inactivo),
abrir Guardados, eliminar uno y deshacerlo, y seguir la acción de la alerta.

**Acceptance Scenarios**:

1. **Given** horarios guardados, **When** el alumno abre Guardados, **Then** ve cada
   uno con un mini calendario (con iniciales de los días), su nombre, entrada,
   salida, horas libres y fecha en que se guardó.
2. **Given** un horario con un grupo que ya no está en la oferta, **When** se
   muestra, **Then** indica qué grupo y de qué materia, y ofrece «Buscar otra
   opción», que lleva a Horarios.
3. **Given** un horario, **When** el alumno pulsa eliminar, **Then** desaparece de
   la lista y aparece un aviso con «Deshacer»; si lo usa, el horario vuelve.
4. **Given** un horario, **When** el alumno elige «Ver horario», **Then** lo ve en el
   calendario completo.
5. **Given** un horario, **When** el alumno elige «Renombrar», escribe un nombre
   nuevo y lo confirma, **Then** el horario conserva su fecha y sus grupos, muestra
   el nuevo nombre y lo mantiene al recargar; **When** cancela o deja el nombre
   vacío, **Then** conserva el nombre anterior.
6. **Given** ningún horario guardado, **When** el alumno abre Guardados, **Then** ve
   un estado vacío que lo invita a revisar sus horarios.

---

### Edge Cases

- **Sin materias seleccionadas**: Horarios no genera nada y explica que primero hay
  que elegir materias, con acceso directo a Materias.
- **Sin combinaciones posibles**: se muestra el motivo que entrega el servidor y
  acciones para ajustar materias, profesores o turno.
- **Más combinaciones de las que se reciben**: el encabezado muestra el total real,
  la tira recorre solo las recibidas y se indica que conviene ajustar filtros para
  ver el resto.
- **Más materias que colores**: con más de 9 materias los colores se repiten; cada
  barra sigue mostrando el nombre de su materia para no depender del color.
- **Clases en sábado**: el calendario muestra la columna del sábado solo cuando
  alguna clase cae en sábado.
- **Una materia en días no consecutivos o en horarios distintos según el día**: se
  dibuja una barra por cada tramo continuo de días con el mismo horario.
- **Nombres largos de materia**: el texto se ajusta en varias líneas o se recorta
  con indicación, sin salirse de su barra ni encimarse.
- **Fallo de red al guardar, eliminar o marcar**: la interfaz vuelve al estado previo
  y explica qué acción no se completó y cómo reintentar.
- **Deshacer después de que el aviso desapareció**: ya no es posible; la acción
  queda confirmada.
- **Sesión expirada durante el uso**: se envía al alumno a iniciar sesión sin perder
  la pantalla a la que quería volver.
- **Pantallas angostas (celular)**: la acción principal queda fija en la parte
  inferior, las pestañas se desplazan de lado y el calendario permite ver un día a
  la vez.
- **Movimiento reducido**: con la preferencia de movimiento reducido activada no hay
  animaciones decorativas.

## Requirements *(mandatory)*

### Functional Requirements

**Navegación y sistema visual**

- **FR-001**: La aplicación MUST mostrar en todas las pantallas autenticadas una
  navegación persistente con logo (enlace a Inicio), cambio de tema, acceso a la
  cuenta y las pestañas Mi avance, Materias, Horarios y Guardados, en ese orden.
- **FR-002**: La navegación MUST cambiar de pantalla sin recargar la aplicación y
  marcar la pestaña actual de forma visible y accesible.
- **FR-003**: Las pestañas Materias y Guardados MUST mostrar el número de materias
  seleccionadas y de horarios guardados; un contador en cero no se muestra.
- **FR-004**: La aplicación MUST ofrecer modo claro y modo oscuro, seguir la
  preferencia del sistema operativo por defecto y recordar en el dispositivo la
  elección manual del alumno.
- **FR-005**: El color de cada materia MUST ser estable: se determina por la
  materia misma y no por su posición, y es el mismo en Materias, Horarios, las
  miniaturas, Guardados e Inicio, en cualquier sesión.
- **FR-006**: El lenguaje visual MUST reservar sus señales: los colores de
  marcatexto identifican materias; el amarillo con marcador significa
  «guardado»; el botón sólido indica el siguiente paso del flujo y las acciones
  secundarias usan contorno.
- **FR-007**: Cada acción que se guarda sola (avance, selección, profesores,
  turno) MUST confirmar «Cambios guardados» y, si falla, revertir y explicar qué
  no se guardó.
- **FR-008**: Las acciones de guardar y eliminar horarios MUST ofrecer «Deshacer»
  durante unos segundos en un aviso que no bloquea la pantalla.

**Inicio**

- **FR-009**: Inicio MUST mostrar los cuatro pasos del flujo con estado listo,
  actual o pendiente, un dato de estado por paso y una acción.
- **FR-010**: El paso actual MUST ser el primero incompleto; cuando todos están
  completos, Inicio MUST mostrar un resumen con el último horario guardado.
- **FR-011**: Inicio MUST alertar, en la parte superior, cuando algún horario
  guardado contiene un grupo que ya no está en la oferta, con acceso a Guardados.
- **FR-012**: Inicio MUST indicar cuándo se actualizó por última vez la oferta del
  portal.

**Mi avance**

- **FR-013**: Mi avance MUST mostrar cuántas materias aprobó el alumno del total del
  plan y su progreso en créditos.
- **FR-014**: Mi avance MUST permitir filtrar por Todas, Pendientes y Aprobadas
  (con su conteo) y por texto (nombre o clave).
- **FR-015**: Mi avance MUST permitir marcar como aprobadas, con una sola acción,
  todas las materias visibles tras filtrar.
- **FR-016**: Una materia aprobada MUST distinguirse de una pendiente con texto o
  icono además del color.

**Materias**

- **FR-017**: El buscador MUST mostrar resultados mientras el alumno escribe, sin
  botón de buscar, y MUST poder operarse completo con teclado.
- **FR-018**: Los resultados y sugerencias MUST excluir las materias aprobadas e
  informar cuántas se ocultaron por ese motivo.
- **FR-019**: Con el buscador vacío, Materias MUST sugerir las materias pendientes
  del plan que no están en la selección, agregables con un clic.
- **FR-020**: Cada materia de la selección MUST permitir elegir sus profesores
  dentro de la propia materia e indicar cuántos considera del total.
- **FR-021**: Materias MUST permitir elegir el turno (Cualquiera, Mañana, Tarde)
  y quitar materias de la selección.
- **FR-022**: Materias MUST ofrecer la acción principal «Ver horarios», que lleva a
  Horarios con la selección actual.

**Horarios**

- **FR-023**: Horarios MUST mostrar la combinación actual como calendario semanal,
  con una barra por materia por cada tramo de días consecutivos con el mismo
  horario, el nombre de la materia y su salón, y un eje de horas que incluya la
  hora de salida.
- **FR-024**: Horarios MUST marcar como tiempo libre los huecos entre clases de un
  mismo día.
- **FR-025**: El encabezado MUST mostrar «Opción N de M» y los datos clave de la
  combinación: entrada más temprana, salida más tarde y horas libres entre clases.
- **FR-026**: Horarios MUST mostrar una tira de miniaturas de las combinaciones
  recibidas, cada una etiquetada con su hora de salida y sus horas libres, con la
  actual marcada y las guardadas señaladas.
- **FR-027**: El alumno MUST poder cambiar de combinación con la tira, con botones
  anterior/siguiente y con las flechas izquierda/derecha del teclado.
- **FR-028**: Al pasar el cursor, tocar o enfocar una materia, Horarios MUST
  resaltarla en el calendario y en la lista lateral y mostrar profesor, grupo,
  días, horario y salón.
- **FR-029**: Horarios MUST permitir guardar la combinación actual, reflejar el
  estado «Guardado» y asignarle un nombre automático que describe la combinación.
- **FR-030**: La lista lateral de Horarios MUST mostrar cada materia con su color,
  profesor y grupo, y ofrecer acceso a editar la selección.

**Guardados**

- **FR-031**: Guardados MUST mostrar cada horario con mini calendario, nombre,
  entrada, salida, horas libres y fecha de guardado.
- **FR-032**: Un horario con grupos que ya no están en la oferta MUST indicarlo,
  nombrando la materia y el grupo, y ofrecer «Buscar otra opción».
- **FR-033**: Guardados MUST permitir ver un horario en el calendario completo y
  eliminarlo con posibilidad de deshacer.
- **FR-034**: Guardados MUST permitir renombrar un horario sin cambiar su fecha de
  guardado ni sus grupos, con las mismas reglas que al guardar: el nombre no puede
  quedar vacío y se recortan los espacios al inicio y al final.
- **FR-035**: El sistema MUST permitir que un alumno cambie el nombre solo de sus
  propios horarios guardados; intentar renombrar el horario de otro alumno o uno
  inexistente MUST fallar sin revelar si existe.

**Responsive y accesibilidad**

- **FR-036**: Todas las pantallas MUST funcionar desde 360 px de ancho; en pantallas
  angostas la acción principal queda fija abajo, las pestañas se desplazan de lado
  y el calendario permite ver un día a la vez. El día se cambia con los botones de
  día o deslizando el dedo a la izquierda o a la derecha sobre el calendario
  (sesión del 2026-12-20).
- **FR-037**: Todas las acciones MUST poder realizarse con teclado, con foco visible
  en ambos temas.
- **FR-038**: El texto y los controles MUST cumplir contraste AA en ambos temas, y
  los objetivos táctiles MUST medir al menos 44 × 44 px.
- **FR-039**: Los avisos, confirmaciones de guardado y errores MUST anunciarse a
  lectores de pantalla.
- **FR-040**: La interfaz MUST respetar la preferencia de movimiento reducido.
- **FR-042**: Mientras una pantalla espera sus datos MUST mostrar el indicador de
  carga con un texto que diga qué se carga, y anunciarlo a lectores de pantalla;
  las pantallas nuevas MUST usar el mismo indicador (sesión del 2026-12-20).

**Límites**

- **FR-041**: Esta fase MUST NOT cambiar el motor de horarios, las reglas de
  negocio, el esquema de datos ni el orden en que el servidor entrega las
  combinaciones; el único cambio en el servidor es el de FR-035.

### Key Entities *(include if feature involves data)*

Esta fase no crea datos nuevos; reorganiza la presentación de los existentes.

- **Materia del plan**: clave, nombre, créditos y profesores; base del avance, las
  sugerencias y el color estable.
- **Avance del alumno**: qué materias del plan tiene aprobadas.
- **Selección y preferencias**: materias elegidas para el próximo semestre,
  profesores excluidos por materia y turno.
- **Combinación**: un grupo por materia sin empalmes, con sus sesiones (día, hora,
  salón); de ella se derivan entrada, salida, horas libres y nombre automático.
- **Horario guardado**: nombre, fecha y grupos; cada grupo puede seguir o no en la
  oferta.
- **Preferencia de tema**: claro, oscuro o según el sistema; vive solo en el
  dispositivo.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En una prueba con alumnos que no conocen la aplicación, al menos el
  90% llega de Inicio a guardar un horario sin ayuda y sin usar el botón atrás del
  navegador.
- **SC-002**: Un alumno identifica cuál de dos combinaciones termina más temprano en
  menos de 5 segundos, sin abrir cada una.
- **SC-003**: Agregar una materia pendiente toma un máximo de 2 interacciones desde
  que se abre Materias.
- **SC-004**: Un alumno de quinto semestre marca su avance completo en menos de 2
  minutos.
- **SC-005**: El 100% de las pantallas puede recorrerse y operarse solo con teclado.
- **SC-006**: El 100% de los textos y controles cumple contraste AA en modo claro y
  oscuro según una auditoría automática.
- **SC-007**: Cualquier guardado o eliminación de horario puede revertirse durante
  al menos 5 segundos.
- **SC-008**: Ninguna pantalla presenta desplazamiento horizontal de página ni texto
  encimado entre 360 px y 1440 px de ancho.

## Assumptions

- **Decisión de alcance**: el MVP está completo y el responsable del producto
  decidió explícitamente abrir esta fase. Se abre bajo la constitución v1.1.0
  (Principio III), que admite fases posteriores al MVP con decisión explícita y
  spec registrada en `specs/README.md`.
- **Frontend con una excepción**: toda la información necesaria ya la entregan
  los endpoints actuales (catálogo con créditos y profesores, avance,
  preferencias, generación de combinaciones con total y truncado, horarios
  guardados con estado de cada grupo, fecha de la última actualización de la
  oferta). La única excepción es la operación para renombrar un horario guardado
  (FR-035), que reutiliza el nombre que ya se almacena: requiere un contrato
  compartido nuevo, pero no una migración.
- **Derivaciones de presentación**: entrada, salida, horas libres, nombre
  automático, sugerencias y conteos son cálculos de presentación sobre datos ya
  entregados; no son reglas de negocio nuevas y no alteran el resultado del motor
  (Principio II).
- **Deshacer**: se implementa con las operaciones existentes dentro de una ventana
  corta: deshacer un guardado elimina lo recién guardado, y la eliminación se
  confirma hasta que se cierra el aviso, de modo que deshacerla conserva el
  horario original.
- **Marcado en lote**: se resuelve con las mismas operaciones de aprobación
  individuales que existen hoy.
- **Combinaciones recibidas**: se trabaja con las combinaciones que entrega el
  servidor en su límite actual; navegar más allá de ese límite queda fuera de esta
  fase.
- **Preferencia de tema**: se guarda solo en el dispositivo; no se sincroniza entre
  dispositivos.
- **Identidad visual**: tipografía, paleta (9 colores de marcatexto con variantes
  para modo oscuro) y composición «hoja sobre escritorio» siguen el lienzo de
  referencia.
- **Datos de semestre**: no existen en el catálogo; Mi avance no agrupa por
  semestre.
- **Fuera de alcance**: cambios al motor o al backend (salvo FR-035), ordenar
  combinaciones por criterio, comparar horarios lado a lado, exportar o compartir
  horarios, límites de créditos y prerrequisitos.
- **Depende de**: US-01 a US-06, ya completadas.

## Traceability

- **Fase**: Refinamiento de la experiencia de usuario (post-MVP).
- **Aprobación**: aprobada por el responsable del producto el 2026-12-17
  (constitución v1.1.0, Principio III).
- **Referencia visual**: <https://claude.ai/artifact/QkWCDBkSwcshEL9HZ3hTtX>
- **GitHub issue**: Épica 4 [#52](https://github.com/MiguelAm14/course-grid/issues/52). Historias: US1 [#53](https://github.com/MiguelAm14/course-grid/issues/53), US2
  [#54](https://github.com/MiguelAm14/course-grid/issues/54), US3 [#55](https://github.com/MiguelAm14/course-grid/issues/55), US4 [#56](https://github.com/MiguelAm14/course-grid/issues/56), US5 [#57](https://github.com/MiguelAm14/course-grid/issues/57), US6
  [#58](https://github.com/MiguelAm14/course-grid/issues/58).
- **Pull requests**: documentación [#51](https://github.com/MiguelAm14/course-grid/pull/51); base visual [#59](https://github.com/MiguelAm14/course-grid/pull/59); US1 Horarios [#60](https://github.com/MiguelAm14/course-grid/pull/60); US2 navegación y tema [#62](https://github.com/MiguelAm14/course-grid/pull/62); US3 Materias [#63](https://github.com/MiguelAm14/course-grid/pull/63); US4 Inicio [#64](https://github.com/MiguelAm14/course-grid/pull/64); alineación con los mockups [#65](https://github.com/MiguelAm14/course-grid/pull/65); US5 Mi avance [#66](https://github.com/MiguelAm14/course-grid/pull/66); US6 Guardados y renombrar [#67](https://github.com/MiguelAm14/course-grid/pull/67); ver todas las opciones [#68](https://github.com/MiguelAm14/course-grid/pull/68); detalle de la leyenda [#69](https://github.com/MiguelAm14/course-grid/pull/69).
- **Depende de**: US-01 (catálogo), US-02 (sesión), US-03 (avance), US-04
  (preferencias), US-05 (combinaciones) y US-06 (guardados).
