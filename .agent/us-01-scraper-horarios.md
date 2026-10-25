---
id: US-01
titulo: Scraper de horarios con sistema de caché
epica: "Épica 1: Extracción de Datos y Autenticación"
epica_issue: 3
issue: 4
estado: In progress
url: https://github.com/MiguelAm14/course-grid/issues/4
sincronizado: 2026-10-25
---

# US-01 · Scraper de horarios con sistema de caché

## Historia de usuario

> **Como** sistema, **quiero** extraer y almacenar en caché la oferta académica
> del Tec Laguna **para que** el algoritmo consulte los datos rápidamente sin
> saturar el portal oficial.

## Criterios de aceptación

- [ ] Debe existir un endpoint protegido (`/api/scraper/refresh`) que dispare el scraping de los horarios actualizados
  - El endpoint `POST /api/scraper/refresh` ya existe; la protección JWT se completará con US-02.9.
- [ ] Los datos extraídos deben estandarizarse (materia, profesor, días, horas) y guardarse en la base de datos
- [ ] El sistema debe registrar la fecha y hora de la última actualización de los datos
- [ ] El caché debe actualizarse automáticamente cada 24 horas o manualmente por administrador
- [ ] El endpoint debe estar protegido mediante autenticación JWT

## Subtareas técnicas

- [x] **US-01.1** Programar el script de scraping (usando Cheerio o Puppeteer) dentro de un servicio en NestJS
  - Implementado en `apps/backend/src/scraper/` con Cheerio + axios. Verificado end-to-end el 2026-10-17: `POST /api/scraper/refresh` devolvió 36 ofertas (37 filas agrupadas) con el contrato `CourseOffering`.
- [x] **US-01.2** Diseñar el esquema de base de datos para almacenar el catálogo académico de forma relacional (tablas: Materias, Profesores, Horarios, Secciones)
  - Implementado en `apps/backend/prisma/schema.prisma` con `AcademicPlan`, `Subject`, `Professor`, `CourseOffering`, `ClassSession` y `ScrapeRun`. Migración inicial en `apps/backend/prisma/migrations/20261025120000_init/`. Validado con `prisma validate`, `prisma generate`, build, lint y tests; migración aplicada localmente con Docker/PostgreSQL.
- [ ] **US-01.3** Implementar lógica para evitar duplicados al actualizar el caché (verificación por ID único de materia-profesor-sección)
  - La restricción `@@unique([subjectId, professorId, section])` ya existe en el esquema. La lógica de upsert y desactivación se implementará en la Fase 4.
- [ ] **US-01.4** Implementar la política de caché sobre PostgreSQL (última corrida exitosa)
- [ ] **US-01.5** Implementar manejo de errores y reintentos en caso de fallos en el scraping
- [ ] **US-01.6** Crear logs detallados de cada operación de scraping

## Estructura de datos esperada

```json
{
  "materia": "Cálculo I",
  "profesor": "Dr. Juan Pérez",
  "clave": "MAT-101",
  "seccion": "A",
  "horarios": [
    {
      "dia": "Lunes",
      "horaInicio": "08:00",
      "horaFin": "09:30",
      "salon": "A-201"
    }
  ],
  "creditos": 4,
  "ultimaActualizacion": "2026-09-26T10:30:00Z"
}
```

## Dependencias

- Depende de: Configuración de base de datos
- Bloquea a: Historia 3, Historia 4, Historia 5 (todas requieren datos del scraper)
