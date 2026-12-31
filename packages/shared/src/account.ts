/** Body of `PUT /api/account/plan`. */
export interface AccountPlanRequest {
  /** Career code as the portal writes it; case-sensitive. */
  plan: string;
}

/** Response of `PUT /api/account/plan`. */
export interface AccountPlanResponse {
  plan: string;
}
