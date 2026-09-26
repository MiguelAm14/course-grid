# Contexto del Proyecto: Generador y Optimizador de Horarios Estudiantiles

## 1. Visión General
Aplicación web diseñada para resolver el problema de optimización de horarios para estudiantes del Instituto Tecnológico de La Laguna. El sistema permite a los usuarios seleccionar las materias que desean cursar, aplicar filtros (profesores y turnos preferidos) y utilizar un motor algorítmico que genera todas las combinaciones posibles de horarios válidos (sin empalmes de tiempo).

El alcance actual está estrictamente limitado al MVP (Producto Mínimo Viable).

## 2. Arquitectura y Stack Tecnológico
El proyecto utiliza una arquitectura de Monorepo estructurada de la siguiente manera:
- **Lenguaje Base:** TypeScript estricto en todo el proyecto.
- **Frontend:** React.js (ubicado en `/apps/frontend`).
- **Backend:** NestJS (ubicado en `/apps/backend`).
- **Autenticación:** Google OAuth 2.0 (JWT para comunicación con el backend).
- **Integración de Datos:** Web Scraper interno (con caché) para consumir la oferta académica.

## 3. Alcance del MVP (Características Core)
Las siguientes características definen el límite estricto del desarrollo actual. Cualquier funcionalidad fuera de esta lista debe ser considerada fuera del alcance (Out of Scope) por el momento.

- **Autenticación:** Login exclusivo mediante Google OAuth. No hay registro manual de contraseñas.
- **Scraper de Horarios:** Un servicio en NestJS extrae la información oficial y la almacena en caché (base de datos) para no saturar la fuente original. No hay captura manual de materias por parte del usuario en esta fase.
- **Seguimiento de Retícula (Control Visual):** Interfaz para que el alumno marque manualmente las materias ya acreditadas. El sistema no valida prerrequisitos en esta versión, es puramente visual.
- **Configuración de Preferencias:** El usuario selecciona materias para el próximo semestre y filtra/descarta profesores específicos o turnos.
- **Motor Algorítmico (Core):** Lógica matemática en el backend que procesa las combinaciones. La única restricción estricta es **cero empalmes de tiempo**.
- **Gestión de Perfil:** Capacidad de guardar las opciones de horarios favoritas generadas por el sistema para consultarlas posteriormente.

## 4. Reglas de Desarrollo y Estilo de Código (Directivas para la IA)
Al generar código o sugerir implementaciones, el agente debe adherirse a las siguientes directrices:

1. **Trunk-Based Development:** Las sugerencias deben estar orientadas a integraciones pequeñas y frecuentes. Las implementaciones grandes deben dividirse en tareas técnicas manejables.
2. **Aislamiento del Monorepo:** El código de NestJS no debe acoplarse directamente con el código de React. Se deben utilizar interfaces de TypeScript compartidas para los contratos de la API.
3. **Evitar Sobreingeniería:** Mantener las soluciones simples. Si una validación compleja (como el límite máximo de créditos o reglas de cadena de materias) no está especificada en el MVP, omitirla.
4. **Manejo del Estado:** Para React, sugerir patrones limpios para el manejo de formularios complejos (ej. selección de múltiples filtros y profesores).
5. **Algoritmo de Empalmes:** Al trabajar en el motor de generación, priorizar el rendimiento y la inmutabilidad de los datos al manejar estructuras de tiempo (matrices o rangos horarios).