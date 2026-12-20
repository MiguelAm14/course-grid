# Feature Specification: Despliegue en la nube con plan gratuito

**Feature Branch**: `009-despliegue-nube`

**Created**: 2026-12-19

**Status**: Approved

**Input**: User description: "Despliegue en la nube con plan gratuito (fase post-MVP, decisión del responsable del producto del 2026-12-19). Objetivo: que los alumnos usen Course Grid desde internet sin que el responsable tenga su computadora encendida. Proveedores elegidos por el responsable: Render (backend y frontend, plan gratis) y Neon (PostgreSQL, plan gratis). Alcance: la app en una URL pública con HTTPS e inicio de sesión con Google; la oferta del portal se sigue actualizando sola aunque el servidor gratis se duerma, con un workflow programado de GitHub Actions que usa una llave secreta propia y respeta la vigencia de 24 h, y que también se puede correr a mano; migraciones en cada despliegue; comprobar antes de todo que el portal del Tec responde desde la región del servidor; guía de despliegue en docs. Se acepta que la primera visita tras un rato sin uso tarde alrededor de un minuto, con un estado de carga visible. Fuera de alcance: dominio propio, planes de pago, varios planes de estudio, el comando local de refresh, monitoreo y alertas, copias de seguridad más allá de lo que ofrece Neon gratis."

## Contexto y alcance

Hoy Course Grid solo funciona en la computadora del responsable del producto: el
servidor, la base de datos y la página corren ahí, y la oferta del portal se
actualiza únicamente mientras el servidor está encendido. Ningún alumno puede
usarla desde su teléfono o su casa.

Esta fase **publica la app en internet** con proveedores de plan gratuito,
elegidos por el responsable del producto: **Render** para el servidor y la
página, y **Neon** para la base de datos. No agrega funciones nuevas para el
alumno: la app publicada hace lo mismo que la local.

El plan gratuito impone dos condiciones que la fase acepta y resuelve:

- **El servidor se duerme** tras unos minutos sin visitas y tarda alrededor de un
  minuto en despertar. Se acepta esa espera; el alumno ve un estado de carga, no
  una página en blanco.
- **Un servidor dormido no actualiza la oferta.** La actualización automática que
  hoy corre dentro del servidor no basta, así que un proceso programado externo
  la dispara.

**Orden de entrega**: se comprueba que el portal del Tec responde desde la región
donde correrá el servidor. Esa comprobación ya no bloquea el código ni un
despliegue de prueba privado: bloquea anunciar la app a los alumnos y encender la
actualización programada. Si el portal no responde desde fuera de México, el
responsable del producto decide cómo seguir (ver Clarifications, sesión del
portal caído).

**Fuera de alcance**: dominio propio, planes de pago, varios planes de estudio
(pendiente para una fase futura), el comando local para actualizar la oferta,
monitoreo y alertas, y copias de seguridad más allá de las que ofrece el plan
gratuito de la base de datos.

## Clarifications

### Session 2026-12-19 (aprobación)

- Q: ¿Cada cuánto se actualiza la oferta en producción? → A: cada 3 días. El
  proceso programado revisa una vez al día y solo actualiza cuando vence la
  vigencia; un fallo se reintenta al día siguiente (FR-008, FR-009, SC-003,
  SC-004).
- Q: ¿Qué ve el alumno mientras el servidor despierta? → A: «Cargando…» y, tras
  unos segundos, «Estamos encendiendo el servidor; puede tardar hasta un
  minuto.» Solo texto, sin cambiar el diseño (FR-006).
- Q: ¿Se copian los datos locales a producción? → A: no. La base de producción
  empieza vacía, la primera actualización carga la oferta y los alumnos crean su
  cuenta al entrar.
- El responsable del producto aprobó la spec y el plan técnico con estas
  decisiones.

### Session 2026-12-19 (portal caído)

El portal no respondió el 2026-12-19 ni desde un servidor de GitHub ni desde
México (la última actualización buena fue el 2026-12-18 a las 18:33, hora local),
probablemente por el periodo vacacional. El responsable del producto aprobó tres
cambios:

- Q: ¿Se espera al portal para escribir código? → A: no. La comprobación del
  portal bloquea anunciar la app y encender la actualización programada, no el
  código ni un despliegue de prueba privado (FR-001). Si el portal bloquea
  servidores de fuera de México, la app publicada sigue sirviendo: la
  actualización se puede hacer desde una computadora en México que escriba en la
  base de producción.
- Q: ¿La base de producción empieza vacía? → A: no. Se copia una sola vez la
  oferta del último scraping (planes, materias, grupos, sesiones, profesores y
  registro de actualizaciones). Nunca se copian datos de alumnos, tampoco los del
  responsable. Reemplaza la respuesta de la sesión de aprobación.
- Q: ¿La actualización programada corre desde el primer despliegue? → A: no.
  Queda apagada hasta que pase la comprobación del portal, para no acumular
  corridas fallidas; correrla a mano sí se puede (FR-008, FR-010).

### Session 2026-12-20 (privacidad)

Para pasar la pantalla de consentimiento de Google a «In production», Google pide
una página de inicio y un enlace a una política de privacidad, aunque la app solo
pida el correo y el perfil básico. Mientras tanto la app queda en «Testing», con
usuarios de prueba. El responsable del producto aprobó:

- Q: ¿Cómo se cumple el requisito de Google? → A: con una página pública «Aviso
  de privacidad» dentro de la app y un enlace a ella desde la página de inicio de
  sesión (FR-020). Es informativa: no agrega funciones (FR-007).
- Q: ¿Qué dice? → A: que Course Grid no es un servicio oficial del Instituto
  Tecnológico de La Laguna; qué datos guarda y para qué; que se guardan en
  servidores de proveedores en la nube en Estados Unidos, sin nombrarlos; que la
  única cookie es la de sesión; y cómo pedir que se borren los datos.
- Q: ¿Cómo se borran los datos? → A: a petición, escribiendo a
  mayent.dev@gmail.com desde el correo de la cuenta. Se borran en un plazo de 7
  días. No hay un botón para borrar la cuenta dentro de la app.
- La pantalla de consentimiento queda sin logo: subirlo obliga a pasar la
  verificación de Google.

### Session 2026-12-20 (animación de carga)

- Q: ¿La espera mientras despierta el servidor puede tener una animación? → A: Sí
  (decisión del responsable del producto del 2026-12-20). Reemplaza el «solo
  texto» de la sesión de aprobación. Al centro de la pantalla, una tarjeta con una
  semana en miniatura que se arma sola: cada materia cae en sus casillas con su
  color de marcatextos, una tras otra; con la semana llena se borra en el mismo
  orden y vuelve a empezar. Abajo siguen «Cargando…» y, a los 5 s, el aviso del
  servidor. La tarjeta aparece tras una pausa corta para no parpadear cuando la
  carga es instantánea; con «reducir movimiento» se ve la semana llena y fija; es
  decorativa, así que los lectores de pantalla solo anuncian los textos (FR-006).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Usar Course Grid desde internet (Priority: P1)

Un alumno abre la dirección pública de Course Grid desde cualquier dispositivo,
inicia sesión con su cuenta de Google y usa la app igual que en la versión local:
marca su avance, elige materias, genera horarios y los guarda. Sus datos siguen
ahí la próxima vez que entra, desde el mismo dispositivo o desde otro.

**Why this priority**: Es el objetivo de la fase. Sin esto, ningún alumno puede
usar la app.

**Independent Test**: Desde un teléfono que no sea la computadora del responsable,
abrir la dirección pública, iniciar sesión, guardar un horario, cerrar el
navegador y volver a entrar desde otra computadora: el horario sigue guardado.

**Acceptance Scenarios**:

1. **Given** la app publicada, **When** un alumno abre la dirección pública,
   **Then** la página carga por una conexión segura (candado del navegador) y
   muestra la pantalla de inicio de sesión.
2. **Given** la pantalla de inicio de sesión, **When** el alumno entra con Google,
   **Then** vuelve a la app con su sesión iniciada y la sesión se mantiene al
   recargar y al navegar entre pestañas.
3. **Given** un alumno con sesión iniciada, **When** guarda su avance, sus materias
   y un horario, **Then** al volver a entrar, desde el mismo dispositivo o desde
   otro, encuentra todo como lo dejó.
4. **Given** que nadie ha usado la app en un rato y el servidor está dormido,
   **When** un alumno abre la dirección pública, **Then** ve de inmediato un
   estado de carga y la app queda lista en alrededor de un minuto, sin páginas en
   blanco ni errores.
5. **Given** un navegador que bloquea cookies de terceros (por ejemplo, Safari o
   una ventana de incógnito), **When** el alumno inicia sesión, **Then** la sesión
   funciona igual que en cualquier otro navegador.

---

### User Story 2 - La oferta se actualiza sola (Priority: P1)

Aunque el servidor pase días dormido, la oferta del portal se actualiza cada 3
días sin que nadie intervenga. El responsable del producto también
puede pedir una actualización en el momento, sin iniciar sesión en la app.

**Why this priority**: Sin una oferta reciente, los horarios que genera la app
pueden incluir grupos que ya no existen o faltar grupos nuevos, y el alumno
tomaría decisiones con datos viejos.

**Independent Test**: Dejar la app sin visitas durante más de 3 días y comprobar,
en el historial de actualizaciones, que hubo una actualización exitosa en los
últimos 3 días; luego lanzar una actualización a mano y verla terminar.

**Acceptance Scenarios**:

1. **Given** la app sin visitas durante 3 días completos, **When** se revisa el
   historial de actualizaciones, **Then** cada plan guardado tiene una
   actualización exitosa de los últimos 3 días.
2. **Given** una actualización hecha hace menos de 3 días, **When** el proceso
   programado vuelve a correr, **Then** no se le pide la oferta al portal otra vez
   y queda registrado que no hacía falta.
3. **Given** el responsable del producto, **When** lanza la actualización a mano
   desde el repositorio, **Then** puede pedir que se haga aunque no hayan pasado
   3 días, y ve si terminó bien o mal.
4. **Given** alguien sin la llave secreta, **When** intenta disparar la
   actualización, **Then** se rechaza y no se le pide nada al portal.
5. **Given** que el portal falla o devuelve una oferta vacía, **When** corre la
   actualización, **Then** la oferta anterior se conserva y el proceso queda
   marcado como fallido para que el responsable lo vea.

---

### User Story 3 - Desplegar y repetir el despliegue sin sorpresas (Priority: P2)

El responsable del producto publica una versión nueva al mergear a `main`, y los
cambios de la base de datos se aplican solos en cada despliegue. Una guía le
permite, a él o a otra persona, reconstruir todo el despliegue desde cero.

**Why this priority**: Sin despliegues repetibles, cada versión nueva arriesga
romper la app publicada o dejar la base de datos a medias. Es menos urgente que
publicar la app porque se puede hacer a mano las primeras veces.

**Independent Test**: Seguir la guía en una cuenta nueva de los proveedores y
llegar a una app funcionando; mergear un cambio con una migración y comprobar que
la app publicada la tiene aplicada.

**Acceptance Scenarios**:

1. **Given** un cambio mergeado a `main`, **When** termina el despliegue, **Then**
   la app publicada tiene la versión nueva sin pasos manuales.
2. **Given** un cambio que incluye una migración de base de datos, **When** se
   despliega, **Then** la migración se aplica antes de que el servidor nuevo
   atienda visitas.
3. **Given** una migración que falla, **When** se despliega, **Then** el
   despliegue se detiene y la versión anterior sigue atendiendo.
4. **Given** la guía de despliegue, **When** alguien la sigue desde cero, **Then**
   encuentra todas las variables de configuración, los pasos de Google y los de
   cada proveedor, sin necesidad de preguntar.

---

### Edge Cases

- **El portal no responde desde la región del servidor**: se detecta con la
  comprobación del portal. La app no se anuncia ni se enciende la actualización
  programada hasta que el responsable decida; el despliegue de prueba privado
  puede seguir con la oferta copiada.
- **El servidor despierta justo cuando corre la actualización programada**: el
  proceso espera a que despierte; si no despierta a tiempo, lo reintenta y, si
  aun así falla, queda marcado como fallido.
- **Dos actualizaciones al mismo tiempo** (la programada y una manual): solo una
  corre; la otra recibe la respuesta de que ya hay una en curso.
- **La llave secreta se filtra**: el responsable la cambia en el servidor y en el
  repositorio, y la llave anterior deja de servir.
- **La base de datos gratuita está suspendida por inactividad**: la primera
  consulta la despierta; el alumno solo nota la misma espera del estado de carga.
- **Se acaba la cuota mensual del plan gratuito** (horas de servidor o de base de
  datos): con el uso esperado no debería pasar; si pasa, la app deja de responder
  hasta el mes siguiente y la guía explica cómo revisarlo.
- **Un alumno tenía la app abierta cuando se publicó una versión nueva**: al
  recargar obtiene la versión nueva; su sesión sigue activa.

## Requirements *(mandatory)*

### Functional Requirements

**Comprobación previa**

- **FR-001**: Antes de anunciar la app y de encender la actualización programada,
  el sistema MUST comprobar que el portal del Tec responde y entrega la oferta
  desde la región donde corre el servidor. Si no la entrega, ninguna de las dos
  cosas ocurre hasta que el responsable del producto decida.
- **FR-001a**: La base de producción MUST empezar con una copia única de la
  oferta del último scraping exitoso y sin ningún dato de alumnos.

**App publicada**

- **FR-002**: La app MUST estar disponible en una dirección pública servida solo
  por conexión segura (HTTPS).
- **FR-003**: El inicio de sesión con Google MUST funcionar en la app publicada,
  incluido el regreso a la página que el alumno quería abrir.
- **FR-004**: La sesión MUST funcionar en navegadores que bloquean cookies de
  terceros: para el navegador, la página y el servidor MUST ser el mismo sitio.
- **FR-005**: Los datos del alumno (avance, materias, profesores excluidos, rango
  de horas y horarios guardados) MUST conservarse entre visitas, dispositivos y
  despliegues.
- **FR-006**: Mientras el servidor despierta, la página MUST mostrar un estado de
  carga en lugar de una página en blanco o un error. Ese estado lleva una semana
  en miniatura que se arma sola (ver Clarifications, sesión de la animación de
  carga).
- **FR-007**: La app publicada MUST ofrecer las mismas funciones que la versión
  local; esta fase no agrega ni quita funciones para el alumno. El aviso de
  privacidad (FR-020) es una página informativa, no una función.
- **FR-020**: La app MUST tener una página pública «Aviso de privacidad», que se
  abre con o sin sesión, y la página de inicio de sesión MUST enlazarla. El aviso
  dice qué datos se guardan, para qué, dónde, qué cookies se usan y cómo pedir que
  se borren (ver Clarifications, sesión de privacidad).

**Actualización de la oferta**

- **FR-008**: Una vez pasada la comprobación del portal, un proceso programado,
  externo al servidor, MUST disparar la
  actualización de la oferta de todos los planes guardados cada 3 días, aunque el
  servidor esté dormido. Decisión del responsable del producto del 2026-12-19:
  la oferta cambia poco y así se carga menos al portal.
- **FR-009**: La actualización programada MUST respetar la vigencia de la oferta:
  si la última actualización exitosa de un plan está dentro de la vigencia, no se
  le pide la oferta al portal. En producción la vigencia es de 3 días, fijada un
  poco por debajo de 72 horas para absorber los retrasos del programador. En
  desarrollo local sigue siendo de 24 horas.
- **FR-010**: El responsable del producto MUST poder lanzar el mismo proceso a mano
  desde el repositorio, con la opción de forzar la actualización aunque no haya
  vencido la vigencia.
- **FR-011**: El proceso MUST identificarse ante el servidor con una llave secreta
  propia, distinta de la sesión de Google. Sin la llave correcta, la petición se
  rechaza.
- **FR-012**: La llave MUST guardarse solo como secreto en el servidor y en el
  repositorio, nunca en el código ni en el historial; cambiarla MUST invalidar la
  anterior.
- **FR-013**: El resultado de cada ejecución (exitosa, sin necesidad de
  actualizar, o fallida) MUST quedar visible para el responsable en el historial
  del proceso.
- **FR-014**: Las reglas actuales de la actualización se conservan: una sola
  actualización por plan a la vez, y una oferta vacía o un error del portal nunca
  borran la oferta anterior.

**Despliegue**

- **FR-015**: Mergear a `main` MUST publicar la versión nueva sin pasos manuales.
- **FR-016**: Cada despliegue MUST aplicar las migraciones pendientes de la base de
  datos antes de que el servidor nuevo atienda visitas; si una migración falla, el
  despliegue se detiene y la versión anterior sigue atendiendo.
- **FR-017**: La configuración sensible (conexión a la base de datos, credenciales
  de Google, firma de sesiones, llave de actualización, correos de
  administradores) MUST vivir solo en la configuración de los proveedores, nunca
  en el repositorio.
- **FR-018**: La documentación MUST incluir una guía de despliegue con: las
  variables de configuración y su propósito, la configuración de Google OAuth para
  la dirección pública, los pasos en cada proveedor, cómo lanzar la actualización
  a mano y cómo revisar las cuotas del plan gratuito.
- **FR-019**: El desarrollo local MUST seguir funcionando igual que hoy, con los
  mismos comandos.

### Key Entities

- **Llave de actualización**: secreto compartido entre el proceso programado y el
  servidor. Autoriza solo la actualización de la oferta; no da acceso a datos de
  alumnos.
- **Ejecución del proceso programado**: cada corrida, programada o manual, con su
  resultado. Complementa el registro de actualizaciones que ya guarda el servidor.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un alumno sin conocimientos técnicos abre la dirección pública desde
  su teléfono, inicia sesión y genera su primer horario sin ayuda.
- **SC-002**: Con el servidor despierto, cada pantalla de la app publicada responde
  en menos de 3 segundos; con el servidor dormido, la app queda lista en menos de
  2 minutos y el alumno ve un estado de carga desde el primer segundo.
- **SC-003**: Durante 9 días seguidos sin intervención, cada plan guardado tiene al
  una actualización exitosa al menos cada 3 días.
- **SC-004**: El portal recibe como máximo una petición de oferta por plan cada 3
  días, salvo las actualizaciones forzadas a mano.
- **SC-005**: El inicio de sesión funciona en Chrome, Firefox, Safari (incluido el
  de iPhone) y en ventanas de incógnito.
- **SC-006**: Siguiendo solo la guía, el despliegue completo se reconstruye desde
  cero en menos de una hora.
- **SC-007**: El costo mensual de operación es cero.

## Assumptions

- Proveedores elegidos por el responsable del producto: Render (servidor y página)
  y Neon (base de datos), ambos en su plan gratuito. Los límites vigentes al
  2026-12-19: el servidor se duerme tras 15 minutos sin visitas y tarda alrededor
  de un minuto en despertar, con 750 horas al mes; la base de datos ofrece 1 GB y
  100 horas de cómputo al mes. La base local actual ocupa unos 9 MB.
- La dirección pública es la que asigna el proveedor (sin dominio propio).
- El uso esperado es el de los alumnos de un plan de estudios del Tec, dentro de
  las cuotas del plan gratuito.
- La app publicada arranca con una copia de la oferta del último scraping
  (FR-001a). Los alumnos crean sus cuentas al entrar; no se migran datos de
  alumnos de la base local.
- El proyecto de Google Cloud que hoy da el inicio de sesión se reutiliza,
  agregando la dirección pública a sus orígenes y direcciones de regreso
  autorizados.
- El proceso programado corre en GitHub Actions, que es gratis para este
  repositorio.
- El proceso programado revisa una vez al día y solo actualiza cuando vence la
  vigencia de 3 días; si una actualización falla, la revisión del día siguiente
  la reintenta. El detalle se fija en el plan técnico.

## Traceability

- Decisión del responsable del producto: 2026-12-19, en la conversación de cierre
  de FO-01 (proveedores Render y Neon, plan gratuito).
- Relacionada con US-01 (scraper con caché, [001](../001-scraper-horarios-cache/spec.md))
  y US-02 (autenticación con Google, [002](../002-autenticacion-google/spec.md)):
  esta fase no cambia sus reglas, solo dónde corren y cómo se dispara la
  actualización.
- Queda pendiente para otra fase: elegir el plan de estudios por alumno y el
  comando local de actualización.
- Enmienda del 2026-12-20: el aviso de privacidad (FR-020), aprobado por el
  responsable del producto para publicar la pantalla de consentimiento de Google.
