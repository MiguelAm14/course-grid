/** Query parameters for `GET /api/scraper/status`. */
export class ScraperStatusQueryDto {
  /** Academic plan code (the portal's `ddlPlan` value), for example `a`. */
  plan!: string;
}
