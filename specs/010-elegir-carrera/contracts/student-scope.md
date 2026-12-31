# Contract: student data scoped to the career

FR-014, FR-016, FR-017, FR-018. The server takes the career from the session
(`user.plan`), never from the client. All these endpoints answer 409 «Elige tu
carrera primero.» when the account has no career. Shapes are unchanged unless
noted.

| Endpoint | Before | Now |
| --- | --- | --- |
| `GET /api/progress/subjects?plan=` | Career from `?plan`. | Career from the account. `?plan` is accepted and ignored, for cached frontends. `ProgressResponse.plan` is the account's career. |
| `PUT /api/progress/subjects/:id/approval` | Any subject. | 404 with the existing «La materia "<id>" no existe.» if the subject is not in the account's career. |
| `GET /api/preferences` | Every selection and exclusion of the user. | Only those whose subject is in the account's career. `hours` unchanged (per account). |
| `PUT/DELETE /api/preferences/subjects/:id` | Any subject. | PUT: 404 if the subject is not in the career. DELETE stays idempotent and only removes the user's own row. |
| `PUT/DELETE /api/preferences/subjects/:id/exclusions/:prof` | Any subject. | Same rule as above. |
| `PUT /api/preferences/hours` | Per account. | Unchanged (FR-018). |
| `POST /api/schedules/generate` | Selected subjects of the user. | Only the career's selected subjects (through the scoped preferences). `blockingFilters`, `totalWithoutFilters` and the rest behave as before. |
| `GET /api/saved-schedules` | Every schedule of the user. | Only schedules whose offerings belong to the career (FR-017). The tab counter follows. |
| `POST /api/saved-schedules` | Offerings must exist. | They must also belong to the career, else 404 «Alguna de las secciones no existe.». |
| `PATCH/DELETE /api/saved-schedules/:id` | By id and owner. | Unchanged. |

**Not scoped**: `GET /api/catalog/subjects?plan=` and `GET /api/catalog/offerings?plan=`
are public catalog reads. The frontend passes the account's career.

**Invariant (SC-005)**: no endpoint deletes or rewrites rows of another career.
Switching away and back returns the same progress, selections, exclusions and
saved schedules.
