/** Body of `POST /api/scraper/refresh`. */
export class RefreshCatalogDto {
  /** Value of the portal's `ddlPlan` dropdown, for example `a`. */
  ddlPlan!: string;

  /** Ignores the 24 h cache and always queries the portal. */
  force?: boolean;
}
