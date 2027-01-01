# Feature Specification: Modo invitado

**Feature Branch**: `011-modo-invitado`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "Modo invitado (fase post-MVP, decisión del responsable del producto del 2026-12-31, opción A). Hoy solo se puede usar Course Grid con una cuenta de Google. Objetivo: que un alumno pruebe la app sin cuenta de Google y, si le gusta, conserve lo que hizo al entrar con Google. Alcance: (1) En la pantalla de entrada hay una opción «Probar sin cuenta» junto a «Entrar con Google». Crea en el servidor una cuenta anónima de invitado (sin correo ni Google) y la misma sesión de siempre; el invitado usa todo igual que un alumno: elegir carrera (spec 010), avance, materias, horarios, guardados, rango de horas. (2) Mientras es invitado ve un aviso discreto de que sus datos viven solo en este navegador y se borran si no entra en 15 días, con la acción «Entrar con Google para conservarlos»; el menú de cuenta muestra «Invitado» en lugar del nombre y correo. (3) Al entrar con Google desde el modo invitado: si esa cuenta de Google no existía, la cuenta de invitado se convierte en ella (se conservan todos los datos); si ya existía, los datos del invitado se fusionan en la cuenta existente sin borrar nada de ella (avance aprobado se une, materias elegidas y profesores excluidos se unen, horarios guardados se agregan, la carrera y el rango de horas de la cuenta existente se mantienen) y la cuenta de invitado se elimina. (4) Las cuentas de invitado sin actividad durante 15 días se eliminan con todos sus datos, de forma automática (el workflow diario o el cron). (5) Se limita la creación de invitados por IP para evitar abuso. (6) «Cerrar sesión» siendo invitado advierte que perderá sus datos. (7) El aviso de privacidad (/privacidad) explica el modo invitado y el borrado a los 15 días. Fuera de alcance: convertir una cuenta de Google en invitado, varios invitados por navegador a la vez, exportar datos, otros proveedores de inicio de sesión, el rol de administrador para invitados (nunca acceden a los endpoints del scraper)."

## Contexto y alcance

Hoy, para usar Course Grid hay que entrar con una cuenta de Google. Un alumno
que solo quiere ver si la app le sirve tiene que dar sus datos de Google antes
de ver una sola materia, y muchos se van en ese paso.

Esta fase agrega un **modo invitado**: el alumno toca «Continuar como invitado» y entra
a la app completa sin dar ningún dato personal. Todo lo que haga (carrera,
avance, materias, horarios guardados) queda guardado en el servidor a nombre de
una cuenta anónima, ligada solo a ese navegador. Si después entra con Google,
conserva todo. Si no vuelve en 15 días, la cuenta anónima y sus datos se borran.

**Fuera de alcance**: convertir una cuenta de Google en invitado, tener varios
invitados a la vez en un mismo navegador, exportar o descargar los datos, otros
proveedores de inicio de sesión (correo y contraseña, Microsoft, etc.), pasar los
datos de un invitado a otro navegador sin entrar con Google, y cualquier acceso
de un invitado a las funciones de administración (actualizar la oferta, ver su
estado).

## Clarifications

### Session 2026-12-31 (decisiones del responsable del producto)

- Q: ¿Dónde viven los datos del invitado? → A: en el servidor, en una cuenta
  anónima con la misma sesión que usan los alumnos con Google (opción A). Se
  descartaron guardarlos solo en el navegador (opción B, obliga a duplicar la
  lógica en el frontend) y una vista de solo lectura sin guardar nada
  (opción C).
- Q: ¿Qué pasa al entrar con Google siendo invitado? → A: si la cuenta de Google
  es nueva, el invitado se convierte en ella; si ya existía, los datos del
  invitado se agregan a la cuenta existente sin borrar nada de ella.
- Q: ¿Cuándo se borran los invitados? → A: tras 15 días sin actividad, de forma
  automática.
- Q: ¿Va antes o después de elegir carrera? → A: después (spec 010 ya está
  terminada). El invitado también elige carrera al entrar.

### Session 2026-12-31 (interfaz)

- Q: ¿Cómo se llama el botón para entrar sin Google? → A: «Continuar como
  invitado», la frase más usada en otras apps. Se descartó «Probar sin cuenta».
- Q: ¿Los textos de la app dicen que los datos se borran a los 15 días? → A: no,
  y tampoco hablan de perder la información (se descartó «Puedes perder tu
  información.»). El aviso invita a entrar con Google por lo que se gana. El
  plazo queda solo en el aviso de privacidad.
- Q: ¿La pantalla de entrada explica qué pasa con los datos del invitado? → A:
  no. Solo muestra los dos botones; el aviso aparece ya dentro de la app.

El responsable del producto aprobó los mockups del lienzo de diseño («Course
Grid — Modo invitado», 2026-12-31): entrada con «Continuar como invitado» como
botón secundario bajo Google; aviso gris arriba de la hoja con «Entrar con
Google» y una X; menú de cuenta con ícono genérico, «Invitado · Sin cuenta de
Google», la carrera, «Entrar con Google» y «Salir del modo invitado» en rojo;
ventana «¿Salir del modo invitado?» con «Cancelar», «Borrar y salir» y «Entrar
con Google» como acción principal; y el aviso «Agregamos lo que hiciste como
invitado a tu cuenta.» tras una fusión.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Probar la app sin cuenta (Priority: P1)

Un alumno de Mecatrónica llega a Course Grid por un enlace que le pasaron. No
quiere entrar con Google todavía. Toca «Continuar como invitado», elige su carrera,
marca su avance, elige materias, genera horarios y guarda uno. Cierra la
pestaña. Al día siguiente vuelve desde el mismo navegador y todo sigue ahí.

**Why this priority**: Es el objetivo de la fase: quitar la barrera de entrada.

**Independent Test**: Desde un navegador sin sesión, tocar «Continuar como invitado»,
elegir una carrera, marcar dos materias aprobadas, elegir tres materias, generar
y guardar un horario; cerrar el navegador, volver a abrir la app y comprobar que
todo sigue igual, sin que se haya pedido ningún dato personal.

**Acceptance Scenarios**:

1. **Given** la pantalla de entrada, **When** el alumno la ve, **Then** encuentra
   «Continuar como invitado» junto a «Entrar con Google», sin textos de advertencia.
2. **Given** la pantalla de entrada, **When** el alumno toca «Continuar como invitado»,
   **Then** entra a la pantalla de elegir carrera sin que se le pida ningún dato.
3. **Given** un invitado con carrera elegida, **When** usa Mi avance, Materias,
   Horarios, Guardados y el rango de horas, **Then** todo funciona igual que para
   un alumno con Google.
4. **Given** un invitado que cerró el navegador, **When** vuelve desde el mismo
   navegador antes de 15 días, **Then** entra directo a la app con todos sus
   datos.
5. **Given** un invitado, **When** abre el menú de cuenta, **Then** ve «Invitado»
   en lugar de un nombre y un correo, su carrera, y las opciones «Entrar con
   Google» y «Salir del modo invitado».

---

### User Story 2 - Conservar lo que hice al entrar con Google (Priority: P1)

Después de una semana probando la app como invitado, la alumna decide quedarse.
Toca «Entrar con Google» en el aviso del modo invitado. Si es la primera vez que
entra con esa cuenta de Google, su cuenta queda con todo lo que hizo como
invitada. Si ya había usado Course Grid con esa cuenta en otra computadora, lo
que hizo como invitada se agrega a lo que ya tenía, sin perder nada de ninguno de
los dos lados.

**Why this priority**: Sin esto, probar la app no sirve de nada: el alumno
tendría que rehacer todo al decidirse.

**Independent Test**: (a) Con un invitado con avance, materias, exclusiones,
rango de horas y dos horarios guardados, entrar con una cuenta de Google nueva y
comprobar que todo está en la cuenta. (b) Repetir con una cuenta de Google que
ya tiene datos propios en la misma carrera y en otra, y comprobar que la cuenta
conserva todo lo suyo y además tiene lo del invitado.

**Acceptance Scenarios**:

1. **Given** un invitado, **When** ve cualquier pestaña, **Then** ve un aviso
   discreto, «Estás usando Course Grid como invitado. Entra con Google para
   guardar lo que llevas en tu cuenta y verlo desde cualquier dispositivo.», con
   el botón «Entrar con Google». El aviso no menciona el plazo de 15 días.
2. **Given** un invitado que entra con una cuenta de Google que nunca ha usado
   Course Grid, **When** termina de entrar, **Then** la cuenta queda con su
   nombre y correo de Google y con todos los datos del invitado, y el aviso del
   modo invitado desaparece.
3. **Given** un invitado que entra con una cuenta de Google que ya tiene datos,
   **When** termina de entrar, **Then** la cuenta conserva todos sus datos y
   además recibe los del invitado: las materias aprobadas, las materias elegidas
   y los profesores excluidos se unen (sin duplicados) y los horarios guardados
   del invitado se agregan.
4. **Given** la misma fusión, **When** la cuenta de Google ya tenía carrera y
   rango de horas, **Then** los conserva; si no los tenía, toma los del invitado.
5. **Given** una fusión terminada, **When** el alumno vuelve a la app, **Then** la
   cuenta de invitado ya no existe y un aviso confirma «Agregamos lo que hiciste
   como invitado a tu cuenta.».
6. **Given** un invitado que empieza a entrar con Google, **When** cancela o el
   inicio falla, **Then** sigue siendo invitado con todos sus datos.

---

### User Story 3 - Los invitados abandonados se borran solos (Priority: P2)

Muchos alumnos prueban la app una vez y no regresan. Sus cuentas de invitado no
deben quedarse para siempre: tras 15 días sin que nadie las use, se borran con
todos sus datos, sin que nadie tenga que hacer nada.

**Why this priority**: Protege la privacidad y el espacio del plan gratuito,
pero no impide usar la app.

**Independent Test**: Con tres cuentas de invitado (una usada hace 3 días, otra
hace 16 días y otra hace 16 días pero que ya se convirtió en cuenta de Google),
correr la limpieza y comprobar que solo se borra la segunda, con todos sus datos.

**Acceptance Scenarios**:

1. **Given** una cuenta de invitado sin actividad durante más de 15 días,
   **When** corre la limpieza diaria, **Then** la cuenta y todos sus datos (avance,
   materias, exclusiones, horarios guardados) se borran.
2. **Given** un invitado que vuelve a la app, **When** la usa, **Then** su plazo de
   15 días vuelve a empezar.
3. **Given** una cuenta de Google (antes invitada o no), **When** corre la
   limpieza, **Then** nunca se borra, aunque lleve meses sin uso.
4. **Given** un invitado cuyo plazo venció, **When** vuelve con el mismo navegador,
   **Then** ve la pantalla de entrada como alguien nuevo, sin errores.

---

### User Story 4 - Salir del modo invitado a propósito (Priority: P3)

Un alumno probó la app en una computadora de la biblioteca y no quiere dejar sus
datos ahí. Desde el menú de cuenta elige «Salir del modo invitado». La app le
advierte que perderá lo que hizo y, si confirma, lo borra en ese momento.

**Why this priority**: Es importante en computadoras compartidas, pero es poco
frecuente.

**Independent Test**: Como invitado con datos, elegir «Salir del modo invitado»,
cancelar y comprobar que nada cambió; repetir y confirmar, y comprobar que se
vuelve a la pantalla de entrada y que la cuenta de invitado ya no existe.

**Acceptance Scenarios**:

1. **Given** un invitado, **When** elige «Salir del modo invitado», **Then** ve una
   advertencia: «Si sales, se borra lo que hiciste como invitado. Para
   conservarlo, entra con Google.», con «Borrar y salir», «Entrar con Google» y
   «Cancelar».
2. **Given** la advertencia, **When** confirma «Borrar y salir», **Then** la
   cuenta de invitado y sus datos se borran de inmediato y vuelve a la pantalla
   de entrada.
3. **Given** la advertencia, **When** cancela, **Then** sigue como invitado sin
   cambios.

---

### Edge Cases

- **Muchos invitados desde la misma red**: la red del Tec comparte una sola
  dirección para muchos alumnos. El límite de creación por dirección debe dejar
  entrar a un salón completo a la vez y frenar solo a quien crea invitados en
  masa. Quien pase el límite ve «Se crearon muchas cuentas de invitado desde esta
  red. Espera unos minutos o entra con Google.».
- **El navegador borra sus cookies**: el invitado pierde el acceso a su cuenta;
  la cuenta queda sin uso y se borra a los 15 días. No hay forma de recuperarla.
- **Invitado en dos pestañas**: ambas usan la misma cuenta. Si entra con Google
  en una, la otra pasa a la cuenta de Google al recargar.
- **Fusión con un horario guardado de nombre repetido**: se agrega igual; ambos
  horarios quedan con su nombre. Nada se sobrescribe.
- **Fusión con datos de varias carreras**: los datos del invitado se agregan en la
  carrera a la que pertenecen, aunque no sea la carrera actual de la cuenta.
- **Fusión con horarios que usan grupos que ya no se ofrecen**: se agregan igual,
  con la misma advertencia que ya muestran los guardados con grupos inactivos.
- **Un invitado que toca «Continuar como invitado» otra vez** (por ejemplo, desde otra
  pestaña que seguía en la pantalla de entrada): sigue con la misma cuenta de
  invitado; no se crea otra mientras la actual sea válida.
- **Un alumno con Google que cierra sesión y toca «Continuar como invitado»**: se crea un
  invitado nuevo y vacío; no ve nada de la cuenta de Google.
- **La limpieza no corre un día** (el proceso programado falla): la siguiente
  corrida borra todo lo vencido; ninguna cuenta con menos de 15 días sin uso se
  borra.
- **El servidor está dormido** al tocar «Continuar como invitado»: se muestra la misma
  espera con el aviso de que el servidor está encendiendo que ya existe.

## Requirements *(mandatory)*

### Functional Requirements

**Entrar como invitado**

- **FR-001**: La pantalla de entrada MUST ofrecer «Continuar como invitado» junto a
  «Entrar con Google», como opción secundaria y sin textos de advertencia.
- **FR-002**: «Continuar como invitado» MUST crear una cuenta de invitado sin nombre,
  correo ni datos de Google, y dejar al alumno con una sesión en ese navegador.
- **FR-003**: Un navegador con una sesión de invitado válida MUST NOT crear otra
  cuenta de invitado al volver a tocar «Continuar como invitado».
- **FR-004**: El sistema MUST limitar cuántas cuentas de invitado se crean desde
  una misma dirección de red en un periodo, con un límite que permita a un salón
  completo entrar a la vez. Al pasarlo, MUST responder con un mensaje que sugiera
  esperar o entrar con Google.

**Usar la app como invitado**

- **FR-005**: Un invitado MUST poder usar todas las funciones del alumno: elegir y
  cambiar carrera, avance, materias, profesores excluidos, rango de horas,
  generar horarios y guardarlos, renombrarlos y borrarlos.
- **FR-006**: Un invitado MUST NOT tener acceso a las funciones de administración
  (actualizar la oferta, ver su estado), en ningún caso.
- **FR-007**: Mientras la sesión sea de invitado, la app MUST mostrar en las
  pestañas un aviso discreto, «Estás usando Course Grid como invitado. Entra con
  Google para guardar lo que llevas en tu cuenta y verlo desde cualquier
  dispositivo.», con el botón «Entrar con Google». El aviso se puede cerrar y
  vuelve a aparecer en la siguiente visita.
- **FR-008**: El menú de cuenta de un invitado MUST mostrar «Invitado» y «Sin
  cuenta de Google» en lugar del nombre y el correo, la carrera actual, «Entrar
  con Google» y «Salir del modo invitado».
- **FR-008a**: Los textos de la app MUST NOT mencionar el plazo de 15 días ni
  hablar de perder la información: invitan a entrar con Google por lo que se gana
  (guardar lo que lleva y verlo desde cualquier dispositivo). El plazo se explica
  únicamente en el aviso de privacidad (FR-021).
- **FR-009**: La sesión de un invitado MUST seguir válida mientras la use al menos
  una vez cada 15 días; cada uso extiende el plazo.

**Pasar a una cuenta de Google**

- **FR-010**: Si un invitado entra con una cuenta de Google que no existe en Course
  Grid, la cuenta de invitado MUST convertirse en esa cuenta, con el nombre, el
  correo y la foto de Google, y con todos sus datos.
- **FR-011**: Si un invitado entra con una cuenta de Google que ya existe, el
  sistema MUST agregar los datos del invitado a esa cuenta sin borrar ni cambiar
  nada de lo que ya tenía:
  - las materias aprobadas se unen;
  - las materias elegidas y los profesores excluidos se unen, sin duplicados;
  - los horarios guardados del invitado se agregan con su nombre;
  - la carrera y el rango de horas de la cuenta se conservan; si la cuenta no
    tenía alguno, toma el del invitado.
- **FR-012**: Después de una fusión, la cuenta de invitado MUST dejar de existir y
  la app MUST mostrar el aviso «Agregamos lo que hiciste como invitado a tu
  cuenta.».
- **FR-013**: Una conversión o una fusión MUST completarse entera o no hacerse: si
  falla a la mitad, el alumno sigue siendo invitado con todos sus datos.
- **FR-014**: Si el invitado cancela el inicio con Google o este falla, MUST seguir
  siendo invitado con todos sus datos.

**Salir y borrar**

- **FR-015**: «Salir del modo invitado» MUST advertir que se borrará lo hecho como
  invitado y ofrecer «Borrar y salir», «Entrar con Google» y «Cancelar».
- **FR-016**: Al confirmar «Borrar y salir», la cuenta de invitado y todos sus
  datos MUST borrarse de inmediato, y la app MUST volver a la pantalla de
  entrada.
- **FR-017**: El sistema MUST borrar automáticamente, al menos una vez al día, las
  cuentas de invitado que lleven más de 15 días sin uso, con todos sus datos.
  Tanto en producción (con el proceso programado diario) como en local.
- **FR-018**: La limpieza MUST NOT borrar nunca una cuenta de Google, ni una cuenta
  de invitado usada en los últimos 15 días.
- **FR-019**: Un navegador cuya cuenta de invitado ya se borró MUST ver la pantalla
  de entrada como un visitante nuevo, sin mensajes de error.

**Privacidad**

- **FR-020**: El sistema MUST NOT guardar datos personales de un invitado: ni
  nombre, ni correo, ni la dirección de red más allá de lo necesario para el
  límite de creación.
- **FR-021**: El aviso de privacidad MUST explicar el modo invitado: qué se
  guarda, que se liga solo a ese navegador, que se borra tras 15 días sin uso o
  al salir, y qué pasa al entrar con Google.

### Key Entities

- **Cuenta de invitado**: una cuenta de alumno sin identidad de Google. Tiene los
  mismos datos que cualquier cuenta (carrera, avance, materias, exclusiones, rango
  de horas, horarios guardados) y la fecha de su último uso. Se convierte en
  cuenta de Google, se fusiona con una o se borra.
- **Último uso**: el momento más reciente en que la cuenta se usó. Define el plazo
  de 15 días de un invitado.
- **Cuenta de Google**: la cuenta de siempre. Puede nacer de un invitado
  (conversión) o recibir sus datos (fusión). Nunca se borra automáticamente.
- **Límite de creación**: cuántos invitados se pueden crear desde una misma
  dirección de red en un periodo. No se guarda más allá de ese periodo.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un visitante nuevo llega de la pantalla de entrada a ver las
  materias de su carrera en menos de 30 segundos, con el servidor despierto y
  sin dar ningún dato personal.
- **SC-002**: Al entrar con Google desde el modo invitado, el 100 % de los datos
  del invitado queda en la cuenta, tanto en una cuenta nueva como en una
  existente, y el 100 % de los datos previos de una cuenta existente se conserva.
- **SC-003**: Ninguna cuenta de invitado sigue existiendo más de 16 días después
  de su último uso.
- **SC-004**: Ninguna cuenta de Google se borra por la limpieza de invitados.
- **SC-005**: Treinta alumnos de un mismo salón, detrás de la misma red, pueden
  entrar como invitados en el mismo minuto.
- **SC-006**: El costo mensual sigue en cero y los invitados ocupan menos del 5 %
  del almacenamiento del plan gratuito.
- **SC-007**: Las cuentas de invitado no contienen ningún dato personal (nombre,
  correo o dirección de red).

## Assumptions

- «Uso» es cualquier visita a la app con la sesión del invitado. Para no escribir
  en la base en cada petición, la fecha de último uso se actualiza como máximo una
  vez por hora; el plazo de 15 días tolera esa diferencia.
- El límite de creación es de 30 invitados por dirección de red por hora. Cabe un
  salón completo y frena la creación masiva. Se puede ajustar sin cambiar la
  spec si en producción resulta corto. **Ajuste del 2027-01-01**: en producción la
  API solo ve la dirección del borde de Cloudflare, no la del alumno (ver
  `docs/deployment.md`), así que el límite se fijó en 100 por hora.
- El límite vive solo en la memoria del servidor y se reinicia si el servidor se
  reinicia o se duerme. Con un solo servidor en el plan gratuito basta.
- La limpieza corre con el mismo proceso programado diario que actualiza la oferta
  (spec 009) y, en local, con la tarea programada del servidor. No necesita un
  servicio nuevo.
- La constitución dice que la autenticación es con Google y que no hay registro
  manual. El invitado no tiene contraseña ni registro: es una sesión anónima con
  la misma cookie. El plan debe revisarlo en el *Constitution Check* y, si hace
  falta, proponer una aclaración (PATCH) de la constitución.
- Cerrar sesión con Google sigue como hoy: no borra datos. Solo el invitado pierde
  sus datos al salir, porque no tiene otra forma de volver a su cuenta.
- El invitado no ve los datos de Google de nadie y no se muestra ninguna foto en
  su avatar; se usa un ícono genérico.
- La pantalla de elegir carrera de la spec 010 se usa tal cual para el invitado.

## Traceability

- Decisión del responsable del producto: 2026-12-31 (opción A, borrado a los 15
  días), en la misma conversación que aprobó la spec 010.
- Relacionada con US-02 (autenticación, [002](../002-autenticacion-google/spec.md)),
  CA-01 (elegir carrera, [010](../010-elegir-carrera/spec.md)) y DE-01
  (despliegue y proceso programado, [009](../009-despliegue-nube/spec.md)), y con
  el aviso de privacidad de DE-01.
