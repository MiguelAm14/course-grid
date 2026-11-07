import { vi } from 'vitest';

/** Initial ASP.NET form with the security tokens required to submit it. */
export const PORTAL_FORM_HTML = `
<!DOCTYPE html>
<html>
  <body>
    <form id="form1">
      <input type="hidden" id="__VIEWSTATE" value="VIEWSTATE-123" />
      <input type="hidden" id="__VIEWSTATEGENERATOR" value="GEN-456" />
      <input type="hidden" id="__EVENTVALIDATION" value="EVENT-789" />
    </form>
  </body>
</html>
`;

/** Results grid with two offerings, one of them with two weekly sessions. */
export const PORTAL_RESULTS_HTML = `
<!DOCTYPE html>
<html>
  <body>
    <table id="gvHorarios">
      <tbody>
        <tr>
          <td class="c-clave">MAT101</td>
          <td class="c-grupo">A</td>
          <td class="c-materia">Cálculo Diferencial</td>
          <td class="c-horario"><span class="hh">09:00-10:30</span></td>
          <td class="c-dia"><span class="aula">A-201</span></td>
          <td class="c-dia"><span class="aula">A-201</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-cat">Juan Pérez</td>
        </tr>
        <tr>
          <td class="c-clave">FIS201</td>
          <td class="c-grupo">B</td>
          <td class="c-materia">Física General</td>
          <td class="c-horario"><span class="hh">11:00-12:00</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="aula">LAB-1</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-dia"><span class="libre">·</span></td>
          <td class="c-cat">Ana Gómez</td>
        </tr>
      </tbody>
    </table>
  </body>
</html>
`;

export interface PortalClientDouble {
  get: ReturnType<typeof vi.fn>;
  postForm: ReturnType<typeof vi.fn>;
}

/** Fake `AspNetFormClient` that never touches the real portal. */
export function createPortalClientDouble(
  resultsHtml: string = PORTAL_RESULTS_HTML,
): PortalClientDouble {
  return {
    get: vi.fn().mockResolvedValue({
      html: PORTAL_FORM_HTML,
      cookies: new Map(),
    }),
    postForm: vi.fn().mockResolvedValue({
      html: resultsHtml,
      cookies: new Map(),
    }),
  };
}

/** Fake client whose POST fails with an HTTP error. */
export function createFailingPortalClient(status = 503): PortalClientDouble {
  return {
    get: vi.fn().mockResolvedValue({
      html: PORTAL_FORM_HTML,
      cookies: new Map(),
    }),
    postForm: vi.fn().mockRejectedValue(
      Object.assign(new Error(`HTTP ${status}`), {
        isAxiosError: true,
        response: { status },
      }),
    ),
  };
}
