import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type {
  BlockedTime,
  BlockingFilter,
  HourRange,
  ProfessorRef,
  SavedScheduleResponse,
  ScheduleGenerationResponse,
} from '@course-grid/shared';
import { BottomActionBar } from '../components/BottomActionBar';
import { BottomSheet } from '../components/BottomSheet';
import { BookmarkIcon, Button } from '../components/Button';
import { OptionStrip } from '../components/OptionStrip';
import { OptionsPanel } from '../components/OptionsPanel';
import { OverlapChip, OverlapDetails } from '../components/OverlapMark';
import { SubjectLegend } from '../components/SubjectLegend';
import type { LegendSection } from '../components/SubjectLegend';
import { useToast } from '../components/toast-context';
import { WeekCalendar } from '../components/WeekCalendar';
import { LoadingLine } from '../components/LoadingLine';
import { updateExclusions } from '../data/exclusions';
import { useStudentData } from '../data/student-data-context';
import { apiFetch, ApiError } from '../lib/api';
import { markSchedulesViewed } from '../lib/flow-steps';
import {
  NO_SETTINGS,
  causeHint,
  causeLabel,
  changedCount,
  optionsCount,
  rangeWithout,
  summaryTail,
  toRequest,
} from '../lib/schedule-settings-view';
import type { ScheduleSettings } from '../lib/schedule-settings-view';
import {
  autoName,
  combinationSignature,
  formatDuration,
  formatPersonName,
  freeTimeWords,
  formatHour,
  toFacts,
} from '../lib/schedule-view';
import type { ViewSection } from '../lib/schedule-view';
import { useSubjectColors } from '../lib/subject-colors';
import { useMediaQuery, useNarrow } from '../lib/use-narrow';
import './SchedulesPage.css';

const TEXT_FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const NO_LIMITS: HourRange = { desde: null, hasta: null };
/** Wait this long after the last change before asking again (FR-029). */
const SETTLE_MS = 300;
/** From this width the panel sits next to the calendar; below it is a sheet. */
const WIDE_QUERY = '(min-width: 1024px)';

interface GenerationResult {
  /** The request this answer belongs to; a different key means it is stale. */
  key: string;
  response: ScheduleGenerationResponse;
  /** Draft id of each blocked time sent, to name the causes. */
  blockedIds: number[];
  /** The blocked times sent, drawn on the calendar with this answer. */
  blockedTimes: BlockedTime[];
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <path
        d="M3 6h8M15 6h2M3 14h2M9 14h8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="13" cy="6" r="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="7" cy="14" r="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

/** Weekly calendar of the generated combinations, with a strip to compare them. */
export function SchedulesPage() {
  const [searchParams] = useSearchParams();
  const savedId = searchParams.get('saved');
  const navigate = useNavigate();
  const { showToast } = useToast();
  const narrow = useNarrow();
  const wide = useMediaQuery(WIDE_QUERY);
  const {
    saved,
    loading,
    selectedCount,
    preferences,
    setPreferences,
    setSaved,
    refresh,
  } = useStudentData();
  const panelTitleId = useId();
  const sheetTitleId = useId();

  const [result, setResult] = useState<GenerationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const [allError, setAllError] = useState<string | null>(null);

  /** The panel settings live only on this page (FR-025). */
  const [settings, setSettings] = useState<ScheduleSettings>(NO_SETTINGS);
  /** Bumped after saving the hours or a professor, which the API reads itself. */
  const [accountVersion, setAccountVersion] = useState(0);
  const [panelHidden, setPanelHidden] = useState(false);
  const [panelToggled, setPanelToggled] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const preferencesReady = !loading.preferences;
  const savedReady = !loading.saved;
  const viewingSaved = savedId !== null;
  const hours = preferences?.hours ?? NO_LIMITS;
  const subjects = useMemo(() => preferences?.selectedSubjects ?? [], [preferences]);
  const exclusions = useMemo(() => preferences?.exclusions ?? [], [preferences]);

  const request = useMemo(() => toRequest(settings), [settings]);
  const body = useMemo(() => JSON.stringify(request.body), [request]);
  /** As a string so an edit that sends the same body does not ask again. */
  const blockedKey = request.blockedIds.join(',');
  const pinned = settings.pinned;
  const requestKey = `${accountVersion}|${attempt}|${body}`;

  useEffect(() => {
    if (viewingSaved || !preferencesReady || selectedCount === 0) {
      return;
    }

    let active = true;
    const timer = window.setTimeout(
      () => {
        apiFetch<ScheduleGenerationResponse>('/schedules/generate', { method: 'POST', body })
          .then((response) => {
            if (!active) {
              return;
            }

            loadedOnce.current = true;
            const blockedIds = blockedKey === '' ? [] : blockedKey.split(',').map(Number);
            const sent = JSON.parse(body) as { blockedTimes?: BlockedTime[] };
            setResult({ key: requestKey, response, blockedIds, blockedTimes: sent.blockedTimes ?? [] });
            setIndex(0);

            if (response.combinations.length > 0) {
              markSchedulesViewed();
            }

            const ignored = new Set(response.ignoredPinnedOfferingIds);
            const gone = pinned.filter((pin) => ignored.has(pin.offeringId));

            if (gone.length > 0) {
              setNotice(
                gone
                  .map(
                    (pin) =>
                      `Soltamos el grupo ${pin.seccion} de ${pin.materia}: ya no está en la oferta.`,
                  )
                  .join(' '),
              );
              setSettings((current) => ({
                ...current,
                pinned: current.pinned.filter((pin) => !ignored.has(pin.offeringId)),
              }));
            }
          })
          .catch(() => {
            if (active) {
              setError('No pudimos generar los horarios. Inténtalo de nuevo.');
            }
          });
      },
      loadedOnce.current ? SETTLE_MS : 0,
    );

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [viewingSaved, preferencesReady, selectedCount, body, requestKey, blockedKey, pinned]);

  /** The API trims long results; this asks again for every combination. */
  async function loadAll(total: number): Promise<void> {
    setLoadingAll(true);
    setAllError(null);
    const key = requestKey;

    try {
      const everything = await apiFetch<ScheduleGenerationResponse>('/schedules/generate', {
        method: 'POST',
        body: JSON.stringify({ ...request.body, limit: total }),
      });
      setResult((current) =>
        current && current.key === key ? { ...current, response: everything } : current,
      );
    } catch {
      setAllError('No pudimos cargar todas las opciones. Inténtalo de nuevo.');
    } finally {
      setLoadingAll(false);
    }
  }

  const response = result?.response ?? null;
  const updating = result !== null && result.key !== requestKey;

  const savedSchedule = viewingSaved
    ? (saved?.find((schedule) => schedule.id === savedId) ?? null)
    : null;

  const combinations = useMemo(() => response?.combinations ?? [], [response]);
  const current = combinations[index] ?? null;
  const sections: ViewSection[] = savedSchedule
    ? savedSchedule.sections
    : (current?.sections ?? []);
  const overlaps = useMemo(
    () => (savedSchedule ? savedSchedule.overlaps : (current?.overlaps ?? [])) ?? [],
    [savedSchedule, current],
  );

  const colorSubjects = useMemo(() => {
    const all = savedSchedule ? savedSchedule.sections : combinations.flatMap((c) => c.sections);
    return all.map((section) => ({ subjectId: section.subjectId, clave: section.clave }));
  }, [savedSchedule, combinations]);
  const colors = useSubjectColors(colorSubjects);

  const savedSignatures = useMemo(
    () =>
      new Set(
        (saved ?? []).map((schedule) =>
          combinationSignature(schedule.sections.map((section) => section.offeringId)),
        ),
      ),
    [saved],
  );
  const currentSignature = current
    ? combinationSignature(current.sections.map((section) => section.offeringId))
    : null;
  const isSaved = currentSignature !== null && savedSignatures.has(currentSignature);

  const move = useCallback(
    (step: number) =>
      setIndex((value) => Math.min(Math.max(value + step, 0), Math.max(combinations.length - 1, 0))),
    [combinations.length],
  );

  useEffect(() => {
    if (viewingSaved || sheetOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;

      if (target && (TEXT_FIELDS.has(target.tagName) || target.isContentEditable)) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        move(-1);
      } else if (event.key === 'ArrowRight') {
        move(1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewingSaved, sheetOpen, move]);

  async function saveCurrent(): Promise<void> {
    if (!current || saving || isSaved) {
      return;
    }

    setSaving(true);

    try {
      const created = await apiFetch<SavedScheduleResponse>('/saved-schedules', {
        method: 'POST',
        body: JSON.stringify({
          name: autoName(toFacts(current.sections)),
          offeringIds: current.sections.map((section) => section.offeringId),
        }),
      });
      setSaved((list) => [created, ...list]);
      showToast({
        message: `Horario guardado: ${created.name}`,
        action: { label: 'Ver en Guardados', onClick: () => navigate('/saved-schedules') },
        undo: async () => {
          setSaved((list) => list.filter((schedule) => schedule.id !== created.id));

          try {
            await apiFetch<void>(`/saved-schedules/${created.id}`, { method: 'DELETE' });
          } catch {
            void refresh('saved');
            showToast({
              message: 'No pudimos deshacer el guardado. Revisa tus horarios guardados.',
              tone: 'error',
            });
          }
        },
      });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        void refresh('saved');
        showToast({ message: 'Ya guardaste esta combinación.' });
      } else {
        showToast({
          message: 'No pudimos guardar el horario. Inténtalo de nuevo.',
          tone: 'error',
        });
      }
    } finally {
      setSaving(false);
    }
  }

  /** The hours are saved in the account, then the options are asked for again. */
  async function changeHours(next: HourRange): Promise<void> {
    const previous = hours;
    setPreferences((value) => ({ ...value, hours: next }));

    try {
      await apiFetch('/preferences/hours', { method: 'PUT', body: JSON.stringify(next) });
      setAccountVersion((value) => value + 1);
    } catch {
      setPreferences((value) => ({ ...value, hours: previous }));
      showToast({
        message: 'No se guardaron tus horas de clase. Inténtalo de nuevo.',
        tone: 'error',
      });
    }
  }

  /** Same preference as in Materias (FR-012). */
  async function setExcluded(
    subjectId: string,
    materia: string,
    professor: ProfessorRef,
    excluded: boolean,
  ): Promise<boolean> {
    const apply = (value: boolean) =>
      setPreferences((currentPreferences) => ({
        ...currentPreferences,
        exclusions: updateExclusions(currentPreferences.exclusions, subjectId, professor, value),
      }));

    apply(excluded);

    try {
      await apiFetch(`/preferences/subjects/${subjectId}/exclusions/${professor.professorId}`, {
        method: excluded ? 'PUT' : 'DELETE',
      });
      setAccountVersion((value) => value + 1);
      return true;
    } catch {
      apply(!excluded);
      showToast({
        message: `No se guardó el cambio de profesores de «${materia}». Inténtalo de nuevo.`,
        tone: 'error',
      });
      return false;
    }
  }

  function materiaOf(subjectId: string): string {
    return subjects.find((subject) => subject.subjectId === subjectId)?.materia ?? '';
  }

  function pinGroup(section: LegendSection): void {
    setSettings((value) => ({
      ...value,
      pinned: [
        ...value.pinned.filter((pin) => pin.subjectId !== section.subjectId),
        {
          offeringId: section.offeringId,
          subjectId: section.subjectId,
          materia: section.materia,
          seccion: section.seccion,
        },
      ],
      droppedSubjectIds: value.droppedSubjectIds.filter((id) => id !== section.subjectId),
    }));
  }

  function unpinGroup(subjectId: string): void {
    setSettings((value) => ({
      ...value,
      pinned: value.pinned.filter((pin) => pin.subjectId !== subjectId),
    }));
  }

  function dropSubject(section: LegendSection): void {
    setSettings((value) => ({
      ...value,
      droppedSubjectIds: [...value.droppedSubjectIds, section.subjectId],
      pinned: value.pinned.filter((pin) => pin.subjectId !== section.subjectId),
    }));
    showToast({
      message: `Quitaste ${section.materia} por ahora. Sigue en tu lista de Materias.`,
      undo: () =>
        setSettings((value) => ({
          ...value,
          droppedSubjectIds: value.droppedSubjectIds.filter((id) => id !== section.subjectId),
        })),
    });
  }

  function toggleOverlap(subjectId: string, checked: boolean): void {
    setSettings((value) => ({
      ...value,
      overlapSubjectIds: checked
        ? [...value.overlapSubjectIds, subjectId]
        : value.overlapSubjectIds.filter((id) => id !== subjectId),
    }));
  }

  async function excludeProfessor(
    section: LegendSection & { professorId: string },
  ): Promise<void> {
    const professor = { professorId: section.professorId, nombre: section.profesor };
    const done = await setExcluded(section.subjectId, section.materia, professor, true);

    if (done) {
      showToast({
        message: `Excluiste a ${formatPersonName(section.profesor)} de ${section.materia}.`,
        undo: async () => {
          await setExcluded(section.subjectId, section.materia, professor, false);
        },
      });
    }
  }

  function removeCause(filter: BlockingFilter): void {
    switch (filter.kind) {
      case 'HOURS_FROM':
      case 'HOURS_TO':
        void changeHours(rangeWithout(hours, filter.kind));
        return;
      case 'MAX_FREE':
        setSettings((value) => ({ ...value, maxFreeMinutes: null }));
        return;
      case 'BLOCKED_TIME': {
        const id = result?.blockedIds[filter.index ?? -1];
        setSettings((value) => ({
          ...value,
          blockedTimes: value.blockedTimes.filter((blocked) => blocked.id !== id),
        }));
        return;
      }
      case 'PINNED':
        setSettings((value) => ({
          ...value,
          pinned: value.pinned.filter((pin) => pin.offeringId !== filter.offeringId),
        }));
    }
  }

  if (viewingSaved) {
    if (!savedReady) {
      return <p className="cg-schedules__note">Cargando…</p>;
    }

    if (!savedSchedule) {
      return (
        <section className="cg-schedules__empty">
          <h1>No encontramos ese horario</h1>
          <p>Puede que lo hayas eliminado.</p>
          <Link to="/saved-schedules">Volver a Guardados</Link>
        </section>
      );
    }
  } else if (!preferencesReady) {
    return <p className="cg-schedules__note">Cargando…</p>;
  } else if (selectedCount === 0) {
    return (
      <section className="cg-schedules__empty">
        <h1>Primero elige tus materias</h1>
        <p>Necesitamos saber qué materias quieres llevar para armar tus horarios.</p>
        <Link className="cg-button cg-button--primary" to="/preferences">
          Elegir materias
        </Link>
      </section>
    );
  } else if (error) {
    return (
      <section className="cg-schedules__empty">
        <h1>No pudimos generar los horarios</h1>
        <p role="alert">{error}</p>
        <Button
          variant="primary"
          onClick={() => {
            setError(null);
            setAttempt((value) => value + 1);
          }}
        >
          Intentar de nuevo
        </Button>
      </section>
    );
  } else if (!response) {
    return <LoadingLine label="Generando horarios…" />;
  }

  const total = response?.total ?? 0;
  const totalWithoutFilters = response?.totalWithoutFilters ?? 0;
  const blockingFilters = response?.blockingFilters ?? [];
  const changed = changedCount(settings, hours);
  const docked = wide && !panelHidden;

  function panel(titleId: string, headerAction: ReactNode) {
    return (
      <OptionsPanel
        settings={settings}
        onSettingsChange={setSettings}
        hours={hours}
        onHoursChange={(next) => void changeHours(next)}
        subjects={subjects}
        exclusions={exclusions}
        onIncludeProfessor={(subjectId, professor) =>
          void setExcluded(subjectId, materiaOf(subjectId), professor, false)
        }
        total={total}
        totalWithoutFilters={totalWithoutFilters}
        blockingFilters={blockingFilters}
        notice={notice}
        onDismissNotice={() => setNotice(null)}
        titleId={titleId}
        headerAction={headerAction}
      />
    );
  }

  function summaryRow() {
    return (
      <div className="cg-schedules__summary">
        <SettingsIcon />
        <p aria-live="polite">
          <strong>
            {total} de {totalWithoutFilters}
          </strong>
          {summaryTail(totalWithoutFilters, changed)}
          {updating && <span className="cg-schedules__updating"> Actualizando…</span>}
        </p>
        <button
          type="button"
          className="cg-schedules__summary-action"
          aria-label={wide ? 'Mostrar ajustes' : 'Cambiar ajustes'}
          aria-haspopup={wide ? undefined : 'dialog'}
          autoFocus={wide && panelToggled}
          onClick={() => {
            setPanelToggled(true);

            if (wide) {
              setPanelHidden(false);
            } else {
              setSheetOpen(true);
            }
          }}
        >
          {wide ? 'Mostrar' : 'Cambiar'}
        </button>
      </div>
    );
  }

  const zeroBySettings = !savedSchedule && total === 0 && totalWithoutFilters > 0;
  const emptyAnyway = !savedSchedule && total === 0 && totalWithoutFilters === 0;

  let main: ReactNode;

  if (zeroBySettings) {
    main = (
      <section className="cg-schedules__zero" aria-labelledby="cg-zero-title">
        <h1 id="cg-zero-title">Ninguna opción cumple todo</h1>
        <p className="cg-schedules__lead">
          Con tus materias hay {optionsCount(totalWithoutFilters)}, pero ninguna cumple todos tus
          ajustes.{' '}
          {blockingFilters.length > 0
            ? 'Quita uno de estos para recuperar opciones:'
            : 'Quita algunos de tus ajustes para recuperar opciones.'}
        </p>
        {!docked && summaryRow()}
        {blockingFilters.length > 0 ? (
          <ul className="cg-schedules__causes">
            {blockingFilters.map((filter) => (
              <li key={`${filter.kind}-${filter.index}-${filter.offeringId}`}>
                <span>
                  <strong>
                    {causeLabel(filter, {
                      hours,
                      settings,
                      blockedIds: result?.blockedIds ?? [],
                    })}
                  </strong>
                  <span className="cg-schedules__cause-hint">{causeHint(filter)}</span>
                </span>
                <Button onClick={() => removeCause(filter)}>Quitar este ajuste</Button>
              </li>
            ))}
          </ul>
        ) : (
          <Button onClick={() => setSettings(NO_SETTINGS)}>Quitar mis ajustes</Button>
        )}
      </section>
    );
  } else if (emptyAnyway) {
    main = (
      <section className="cg-schedules__empty">
        <h1>No hay combinaciones posibles</h1>
        <p role="status">{response?.emptyReason ?? 'No hay combinaciones disponibles.'}</p>
        <p>Ajusta tus materias, tus profesores o tus horas de clase y vuelve a revisar.</p>
        <Link className="cg-button cg-button--primary" to="/preferences">
          Ajustar selección
        </Link>
      </section>
    );
  } else {
    const facts = toFacts(sections);
    const title = savedSchedule
      ? savedSchedule.name
      : `Opción ${index + 1} de ${response?.total ?? combinations.length}`;

    main = (
      <div className="cg-schedules">
        <header className="cg-schedules__header">
          <div>
            <div className="cg-schedules__title">
              <h1>{title}</h1>
              {overlaps.length > 0 && <OverlapChip />}
            </div>
            <p className="cg-schedules__facts">
              {facts.entryMin !== null && facts.exitMin !== null ? (
                <>
                  <span>
                    Entras a las <strong>{formatHour(facts.entryMin)}</strong>
                  </span>
                  <span>
                    Sales a las <strong>{formatHour(facts.exitMin)}</strong>
                  </span>
                  <span>
                    {facts.freeMinutesWeekly === 0 ? (
                      <strong>Sin huecos</strong>
                    ) : (
                      <>
                        <strong>{formatDuration(facts.freeMinutesWeekly)}</strong>{' '}
                        {freeTimeWords(facts.freeMinutesWeekly)}
                      </>
                    )}
                  </span>
                </>
              ) : (
                'Sin clases'
              )}
            </p>
            <OverlapDetails overlaps={overlaps} sections={sections} />
          </div>

          {savedSchedule ? (
            <Link to="/saved-schedules" className="cg-schedules__back">
              Volver a Guardados
            </Link>
          ) : (
            <BottomActionBar>
              {isSaved ? (
                <Button variant="saved" aria-pressed="true">
                  Guardado
                </Button>
              ) : (
                <Button
                  icon={<BookmarkIcon />}
                  disabled={saving}
                  onClick={() => void saveCurrent()}
                >
                  {saving ? 'Guardando…' : 'Guardar'}
                </Button>
              )}
            </BottomActionBar>
          )}
        </header>

        {!savedSchedule && !docked && summaryRow()}

        {!savedSchedule && response?.truncated && (
          <div className="cg-schedules__note" role="status">
            <p>
              Mostramos las primeras {response.returned} de {response.total} combinaciones.
            </p>
            <Button
              variant="secondary"
              disabled={loadingAll}
              onClick={() => void loadAll(response.total)}
            >
              {loadingAll ? 'Cargando…' : `Ver las ${response.total}`}
            </Button>
            {allError && (
              <p className="cg-schedules__note-error" role="alert">
                {allError}
              </p>
            )}
          </div>
        )}

        {!savedSchedule && (
          <OptionStrip
            combinations={combinations}
            currentIndex={index}
            savedSignatures={savedSignatures}
            colors={colors}
            onSelect={setIndex}
          />
        )}

        <div className="cg-schedules__body">
          <WeekCalendar
            sections={sections}
            colors={colors}
            highlightedSubjectId={highlighted}
            onSubjectFocus={setHighlighted}
            singleDay={narrow}
            label={title}
            overlaps={overlaps}
            blockedTimes={viewingSaved ? undefined : result?.blockedTimes}
          />
          <SubjectLegend
            sections={sections}
            overlaps={overlaps}
            colors={colors}
            highlightedSubjectId={highlighted}
            onSubjectFocus={setHighlighted}
            actions={
              savedSchedule
                ? undefined
                : {
                    pinnedOfferingIds: new Set(settings.pinned.map((pin) => pin.offeringId)),
                    overlapSubjectIds: new Set(settings.overlapSubjectIds),
                    onPin: pinGroup,
                    onUnpin: (section) => unpinGroup(section.subjectId),
                    onExclude: (section) => void excludeProfessor(section),
                    onDrop: dropSubject,
                    onToggleOverlap: (section, checked) =>
                      toggleOverlap(section.subjectId, checked),
                  }
            }
          />
        </div>
      </div>
    );
  }

  if (savedSchedule) {
    return main;
  }

  return (
    <div className={`cg-schedules-page${docked ? ' cg-schedules-page--docked' : ''}`}>
      <div className="cg-schedules-page__main" aria-busy={updating}>
        {main}
      </div>

      {docked && (
        <aside className="cg-schedules-page__panel" aria-labelledby={panelTitleId}>
          {panel(
            panelTitleId,
            <button
              type="button"
              className="cg-schedules-page__hide"
              aria-label="Ocultar ajustes"
              autoFocus={panelToggled}
              onClick={() => {
                setPanelToggled(true);
                setPanelHidden(true);
              }}
            >
              Ocultar
            </button>,
          )}
        </aside>
      )}

      {sheetOpen && !wide && (
        <BottomSheet
          labelledBy={sheetTitleId}
          onClose={() => setSheetOpen(false)}
          footer={
            <Button variant="primary" onClick={() => setSheetOpen(false)}>
              {total === 0
                ? 'Ver por qué no hay opciones'
                : total === 1
                  ? 'Ver la opción'
                  : `Ver las ${optionsCount(total)}`}
            </Button>
          }
        >
          {panel(
            sheetTitleId,
            <button
              type="button"
              className="cg-schedules-page__close"
              aria-label="Cerrar ajustes"
              onClick={() => setSheetOpen(false)}
            >
              <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
                <path
                  d="M5 5l10 10M15 5L5 15"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>,
          )}
        </BottomSheet>
      )}
    </div>
  );
}
