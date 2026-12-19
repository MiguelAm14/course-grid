# Contract: health check

```http
GET /api/health
```

- No authentication and no database access: it answers while Neon is suspended.
- Response `200`:

  ```json
  { "status": "ok" }
  ```

- Header `Cache-Control: no-store`, like every `/api` response (R7).

Used by:

- Render's `healthCheckPath`, which decides whether a new deploy goes live;
- the refresh workflow, to wake the server before calling the refresh.

The type is declared in `@course-grid/shared` as
`HealthResponse { status: 'ok' }`.

**Test**: a unit test of the controller, and an e2e test checking `200`, the body
and the `Cache-Control` header.
