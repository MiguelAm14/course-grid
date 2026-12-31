/** Public timetable page; the plan code goes in the `plan` query parameter. */
export const HORARIOS_URL = 'https://apps3.itlalaguna.edu.mx/horarios/';

export const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export const BROWSER_ACCEPT =
  'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8';

export const HORARIOS_ROW_SELECTOR = '#tablaHorarios tbody tr';

export const REQUEST_TIMEOUT_MS = 15_000;

/** After a block, the portal is left alone for this long (spec 010, FR-008). */
export const PORTAL_BLOCK_WINDOW_MS = 6 * 60 * 60 * 1000;
