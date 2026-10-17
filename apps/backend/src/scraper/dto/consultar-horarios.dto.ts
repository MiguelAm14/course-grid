export class ConsultarHorariosDto {
  /** Value of the ASP.NET dropdown `ddlPlan`, e.g. `a`. */
  ddlPlan!: string;

  /**
   * Any additional form field ASP.NET may require. The security tokens are
   * always injected server-side and cannot be overridden from here.
   */
  [key: string]: string | undefined;
}
