/**
 * Presentation of the career names (spec 010, research R10). The portal writes
 * them in capitals without accents («INGENIERIA MECATRONICA»); the screens show
 * «Ingeniería Mecatrónica». Presentation only: it never filters or reorders.
 */

/** Words the portal writes without their accent, by their plain lowercase form. */
const ACCENTED: Record<string, string> = {
  ingenieria: 'ingeniería',
  electrica: 'eléctrica',
  electronica: 'electrónica',
  energias: 'energías',
  gestion: 'gestión',
  mecanica: 'mecánica',
  mecatronica: 'mecatrónica',
  quimica: 'química',
  administracion: 'administración',
  informatica: 'informática',
  tecnologias: 'tecnologías',
  bioquimica: 'bioquímica',
  logistica: 'logística',
  aeronautica: 'aeronáutica',
  biomedica: 'biomédica',
  automatizacion: 'automatización',
  innovacion: 'innovación',
  computacion: 'computación',
};

const CONNECTORS = new Set(['en', 'de', 'del', 'la', 'y', 'e']);

/** Words after which the short name keeps a second word. */
const TWO_WORD_SHORT = new Set(['energías', 'gestión']);

const PREFIX = /^(?:ingeniería en|ingeniería|licenciatura en)\s+/i;

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * «INGENIERIA EN SISTEMAS COMPUTACIONALES» → «Ingeniería en Sistemas
 * Computacionales». A career whose name is not known yet shows «Carrera <code>».
 */
export function formatPlanName(name: string | null, code: string): string {
  // Names stored before the parser dropped the portal's «(code)» still carry it.
  const words =
    name
      ?.replace(/\s*\([^()]*\)\s*$/, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean) ?? [];

  if (words.length === 0) {
    return `Carrera ${code}`;
  }

  return words
    .map((raw, index) => {
      const word = raw.toLowerCase();

      if (index > 0 && CONNECTORS.has(word)) {
        return word;
      }

      return capitalize(ACCENTED[word] ?? word);
    })
    .join(' ');
}

/**
 * The name without «Ingeniería en» or «Licenciatura en»: Sistemas, Mecatrónica,
 * Química… «Energías Renovables» and «Gestión Empresarial» keep both words.
 */
export function shortPlanName(name: string | null, code: string): string {
  const full = formatPlanName(name, code);
  const stripped = full.replace(PREFIX, '');

  if (stripped === full && name === null) {
    return full;
  }

  const words = stripped.split(' ');
  const keep = TWO_WORD_SHORT.has(words[0].toLowerCase()) ? 2 : 1;

  return words.slice(0, keep).join(' ');
}
