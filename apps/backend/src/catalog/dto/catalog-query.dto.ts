/** Query parameters for `GET /api/catalog/offerings`. */
export class CatalogQueryDto {
  /** Academic plan code (the portal's `ddlPlan` value), for example `a`. */
  plan!: string;
}
