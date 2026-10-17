# Web Scraper Implementation

This document describes the ASP.NET Web Forms scraper used by the backend to
extract the academic schedule offering from the ITLALAGUNA source.

## Overview

The target site (`https://apps2.itlalaguna.edu.mx/horarios/login.aspx`) is an
ASP.NET Web Forms page. Submitting its search form requires the hidden security
fields (`__VIEWSTATE`, `__VIEWSTATEGENERATOR`, `__EVENTVALIDATION`) that are
rendered on the initial GET. The scraper therefore follows a strict two-step
flow: load the form, then submit it.

The implementation lives in `apps/backend/src/scraper/` and follows a
separation-of-responsibilities design: HTTP transport, HTML parsing, and
orchestration are isolated from each other.

## Request flow

1. **Initial GET** — `AspNetFormClient.get()` requests the target URL with a
   real browser `User-Agent`. Any `Set-Cookie` headers are stored in an
   in-memory cookie jar.
2. **Extract tokens** — `HorariosHtmlParser.extractHiddenTokens()` loads the
   HTML with Cheerio and reads:
   - `#__VIEWSTATE`
   - `#__VIEWSTATEGENERATOR`
   - `#__EVENTVALIDATION`
3. **Form POST** — `AspNetFormClient.postForm()` sends a
   `Content-Type: application/x-www-form-urlencoded` request to the same URL
   with the three tokens plus the search parameters (for example
   `ddlPlan=a` and `btnConsultar=Consultar`). The same cookie jar is reused so
   the ASP.NET session is preserved.
4. **Parse results** — `HorariosHtmlParser.parseHorariosTable()` iterates over
   `#gvHorarios tbody tr`, groups rows by `clave + sección`, and builds one
   `CourseOffering` per group. Each weekday column with an assigned classroom
   becomes a `CourseSession`; a `.hh-exc` cell overrides the base time for that
   day.

## Components

| File | Responsibility |
| --- | --- |
| `aspnet-form.client.ts` | Axios wrapper. Browser headers, manual cookie jar, `x-www-form-urlencoded` serialization. Stateless: the cookie jar is passed by the caller, so concurrent scrapes never share session state. |
| `horarios-html.parser.ts` | Pure Cheerio transformations. Extracts the hidden tokens and maps the results table. No I/O. |
| `horarios-scraper.service.ts` | Orchestrates the two-step flow and builds the POST payload. Security tokens are injected last so callers can never override them. |
| `scraper.controller.ts` | Exposes the `POST /api/scraper/refresh` endpoint. |
| `dto/consultar-horarios.dto.ts` | Search parameters (`ddlPlan`) plus arbitrary extra form fields. The submit button value is fixed server-side. |
| `scraper.module.ts` | Wires the providers and controller into NestJS. |

## Data model

The response contract is shared between backend and frontend in
`packages/shared/src/scraper.ts`:

```ts
type DiaSemana = 'Lunes' | 'Martes' | 'Miércoles' | 'Jueves' | 'Viernes';

interface CourseSession {
  dia: DiaSemana;
  horaInicio: string;
  horaFin: string;
  salon: string;
}

interface CourseOffering {
  materia: string;
  profesor: string;
  clave: string;
  seccion: string;
  horarios: CourseSession[];
  creditos: number | null;
  ultimaActualizacion: string;
}
```

Fields are extracted by CSS class (`.c-clave`, `.c-grupo`, `.c-materia`,
`.c-cat`). The base time comes from `.c-horario .hh`, and the classroom and
possible time exception for each weekday come from the columns
`td:nth-child(5)` through `td:nth-child(9)`. `ultimaActualizacion` is the
scrape timestamp. **`creditos` is always `null`**: the source grid does not
expose credits; the field is reserved for the persistence layer.

## API

```http
POST /api/scraper/refresh
Content-Type: application/json

{
  "ddlPlan": "a"
}
```

The `api` prefix is set globally in `main.ts` (`app.setGlobalPrefix('api')`).
Returns `200 OK` with an array of `CourseOffering`:

```json
[
  {
    "materia": "ÁLGEBRA LINEAL",
    "profesor": "MAESTRO POR ASIGNAR",
    "clave": "Da3",
    "seccion": "A",
    "horarios": [
      {
        "dia": "Lunes",
        "horaInicio": "09:00",
        "horaFin": "10:00",
        "salon": "38D"
      }
    ],
    "creditos": null,
    "ultimaActualizacion": "2026-10-17T16:01:33.957Z"
  }
]
```

A missing `ddlPlan` yields `400 Bad Request`. Any additional unknown field is
forwarded to the form POST, except `btnConsultar`: the backend always sends it
with the fixed value `Consultar`, because the ASP.NET handler only runs when
that field is present. Clients cannot override it.

## Configuration

Values in `constants.ts`:

- `HORARIOS_URL` — target page.
- `BROWSER_USER_AGENT` — browser User-Agent sent on every request.
- `DEFAULT_BUTTON_VALUE` — fixed `btnConsultar` value sent on every POST.
- `HORARIOS_TABLE_SELECTOR` — results grid selector.
- `REQUEST_TIMEOUT_MS` — per-request timeout.

## Shared package

`packages/shared` is an npm workspace compiled to `dist`. The backend depends
on `@course-grid/shared` and rebuilds it automatically through the
`prebuild`, `prestart:dev`, and `pretest` hooks. To build it manually:

```bash
npm run build:shared
```

## Testing

Unit tests cover the parser (token extraction, offering grouping, weekday
sessions and time exceptions) and the service flow (GET → tokens → POST →
parse, cookie reuse, and input validation).

```bash
npm test --workspace=backend
```

## Out of scope

Caching of scraped data is intentionally not implemented yet; it is tracked as
a follow-up for the MVP.
