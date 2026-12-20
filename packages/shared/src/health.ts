/** Body of `GET /api/health`: the server is up. It never touches the database. */
export interface HealthResponse {
  status: 'ok';
}
