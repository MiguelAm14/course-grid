/** Response of `POST /api/guests/cleanup`. */
export interface GuestCleanupResponse {
  /** Guests deleted by this run. */
  deleted: number;
}
