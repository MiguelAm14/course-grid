# Quickstart: Autenticación con Google OAuth

**Feature**: `002-autenticacion-google` | **Date**: 2026-11-14

Guía para validar la feature de punta a punta. No contiene la implementación; los
detalles están en [plan.md](./plan.md), [data-model.md](./data-model.md) y
[contracts/](./contracts/).

## Prerrequisitos

- Node.js 20.19+/22.12+/24+, npm 10+.
- Docker Desktop con PostgreSQL 17 (`npm run db:up`).
- Un proyecto en **Google Cloud Console** con la API de OAuth configurada
  (subtareas US-02.1 y US-02.2):
  - tipo de aplicación: **Web application**;
  - redirect URI de desarrollo:
    `http://localhost:3000/api/auth/google/callback`;
  - redirect URI de producción: `https://<tu-dominio>/api/auth/google/callback`.
- Una cuenta de Google de prueba que puedas autorizar.

## Preparación

```bash
npm install
cp apps/backend/.env.example apps/backend/.env   # PowerShell: Copy-Item
npm run db:up
npm run db:migrate --workspace=backend
npm run build:shared
```

Agrega estas variables a `apps/backend/.env` (se documentan en `.env.example`):

```dotenv
GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=<client-secret>
GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback
JWT_SECRET=<cadena-aleatoria-larga>
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:5173
COOKIE_SECURE=false
SCRAPER_ADMIN_EMAILS=tu-correo@gmail.com
```

Y en `apps/frontend/.env` (copia de `.env.example`):

```dotenv
VITE_API_URL=http://localhost:3000/api
```

Levanta la aplicación:

```bash
npm run dev
```

Abre `http://localhost:5173`.

## Escenario 1 — Botón de inicio de sesión visible

**Given** un visitante sin sesión, **When** abre `http://localhost:5173`,
**Then** ve el botón **"Iniciar sesión con Google"** y ningún dato de perfil.

## Escenario 2 — Primer inicio de sesión y alta automática

1. Pulsa **"Iniciar sesión con Google"**.
2. Elige una cuenta de Google y acepta los permisos.
3. Verifica que vuelves a `${FRONTEND_URL}/profile` con tu nombre, correo y foto.

**Esperado**:

```sql
SELECT id, "googleId", email, name, "photoUrl", "tokenVersion", "preferredShift"
FROM "User"
WHERE email = 'tu-correo@gmail.com';
```

- existe **una** fila con `tokenVersion = 0` y `preferredShift = 'ANY'`;
- la cookie `cg_session` aparece en DevTools → Application → Cookies
  (`HttpOnly` marcada, `SameSite=Lax`);
- la cookie `cg_oauth_state` ya fue eliminada.

## Escenario 3 — Segundo login reutiliza el usuario

Cierra sesión (escenario 5), vuelve a iniciar sesión con la misma cuenta y
consulta la tabla.

**Esperado**: sigue habiendo **una sola fila** para el correo, con el mismo `id` y
`tokenVersion` incrementado por el logout.

## Escenario 4 — La sesión sobrevive a recargas

Con la sesión activa, recarga `http://localhost:5173/profile` o vuelve a abrir la
URL en otra pestaña.

**Esperado**: sigues autenticado; el frontend consulta `/api/auth/me` y no pide
login de nuevo.

## Escenario 5 — Cierre de sesión e invalidación inmediata

1. Copia el valor de la cookie `cg_session` desde DevTools.
2. Pulsa **"Cerrar sesión"**.
3. Verifica que vuelves a `/` y que `/profile` te redirige a `/`.

**Esperado**:

```bash
curl -i http://localhost:3000/api/auth/me \
  -H "Cookie: cg_session=<token-copiado>"
```

responde `401`, aunque el token no haya expirado. En la base,
`User.tokenVersion` aumentó en 1.

## Escenario 6 — Rutas privadas sin sesión y con sesión expirada

| Petición | Esperado |
| --- | --- |
| `GET /api/auth/me` sin cookie ni header | `401` |
| `GET /api/auth/me` con token inválido | `401` |
| `GET /api/auth/me` con token de un usuario borrado de la base | `401` |
| `GET /api/auth/me` con token válido | `200` |

Para la expiración: ajusta `JWT_EXPIRES_IN=2s`, reinicia el backend, inicia sesión,
espera 3 segundos y recarga `/profile`.

**Esperado**: `/auth/me` responde `401` y el frontend vuelve a `/`.

## Escenario 7 — Correo asociado a otra identidad de Google

1. Inicia sesión y cierra sesión.
2. Simula un conflicto cambiando el `googleId` del usuario:
   ```sql
   UPDATE "User"
   SET "googleId" = 'simulated-other-google-id'
   WHERE email = 'tu-correo@gmail.com';
   ```
3. Vuelve a iniciar sesión con la misma cuenta.

**Esperado**: el login falla y vuelve a `/?auth=oauth_failed`; **no** se crea un
usuario nuevo ni se modifican datos. El log del backend registra `EMAIL_CONFLICT`.

Restaura el estado con:

```sql
UPDATE "User"
SET "googleId" = '<google-id-real>'
WHERE email = 'tu-correo@gmail.com';
```

## Escenario 8 — Cancelación de consentimiento y configuración ausente

- **Cancelar** en la pantalla de Google: vuelves a `/?auth=oauth_failed` y no se
  crea ni modifica ningún usuario.
- **Sin credenciales**: vacía `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, reinicia
  el backend y pulsa el botón.

**Esperado** (`503`):

```bash
curl -i http://localhost:3000/api/auth/google
```

El resto de la API (catálogo, scraper con sesión) sigue funcionando.

## Escenario 9 — Endpoints de scraper con JWT y allowlist

Con la cookie del administrador definido en `SCRAPER_ADMIN_EMAILS`:

```bash
curl -i -X POST http://localhost:3000/api/scraper/refresh \
  -H "Cookie: cg_session=<token>" \
  -H "Content-Type: application/json" \
  -d '{"ddlPlan":"a"}'

curl -i "http://localhost:3000/api/scraper/status?plan=a" \
  -H "Cookie: cg_session=<token>"
```

| Caso | Esperado |
| --- | --- |
| Sin cookie ni `Authorization` | `401` |
| Sesión de un correo fuera de la allowlist | `403` |
| Sesión de un correo de la allowlist | `200` |
| `SCRAPER_ADMIN_EMAILS` vacía | `503` |

También debe funcionar con `Authorization: Bearer <token>` (mismo JWT). El
antiguo `SCRAPER_ADMIN_TOKEN` ya no existe.

## Escenario 10 — Aislamiento entre usuarios

1. Inicia sesión con una cuenta y guarda su `id`/correo.
2. Inicia sesión con otra cuenta en una ventana privada.

**Esperado**: cada sesión devuelve su propio `AuthUser` en `/auth/me`; ninguna
respuesta contiene datos de la otra cuenta. Las rutas futuras deben tomar el
`userId` del token, nunca de la petición.

## Pruebas automatizadas

```bash
# Contratos compartidos
npm run build:shared

# Backend: unitarias sin base
npm test --workspace=backend

# Backend: e2e con PostgreSQL migrado
npm run test:e2e --workspace=backend

# Frontend: unitarias (jsdom)
npm test --workspace=frontend

# Verificación completa
npm run lint:check --workspace=backend
npm run lint --workspace=frontend
npm run build --workspace=backend
npm run build --workspace=frontend
```

**Esperado**: todo en verde. Los e2e no llaman a Google: siembran usuarios y
firman JWT con el secreto de pruebas.

## Troubleshooting

| Síntoma | Causa probable | Acción |
| --- | --- | --- |
| `redirect_uri_mismatch` | La URL no está registrada en Google Cloud | Registra exactamente `GOOGLE_CALLBACK_URL` |
| `503` al pulsar el botón | Credenciales de Google vacías o placeholder | Completa `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` y reinicia |
| `401` al recargar el perfil | Cookie bloqueada, expirada o `JWT_SECRET` cambió | Revisa DevTools, `exp` y que el secreto no haya cambiado |
| El login vuelve a `/?auth=oauth_failed` | Cancelaste, el perfil no trae correo o hay `EMAIL_CONFLICT` | Revisa los logs del backend con contexto `Auth` |
| `403` en el refresco del scraper | Tu correo no está en `SCRAPER_ADMIN_EMAILS` | Agrégalo y reinicia el backend |
| `503` en el refresco del scraper | `SCRAPER_ADMIN_EMAILS` vacía | Define al menos un correo |
| El frontend no envía la cookie | `VITE_API_URL` incorrecta o CORS sin credenciales | Verifica `.env` del frontend y `FRONTEND_URL` del backend |
| Funciona en localhost pero no en producción | `Secure`/`SameSite` o HTTP sin TLS | Usa HTTPS y `COOKIE_SECURE=true`; si el frontend está en otro sitio, documenta el cambio a `SameSite=None` |
