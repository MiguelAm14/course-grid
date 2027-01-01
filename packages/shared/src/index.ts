export type {
  CourseOffering,
  CourseSession,
  DiaSemana,
} from './scraper.js';

export type {
  CatalogOffering,
  CatalogOfferingsResponse,
  CatalogPlanSummary,
  ScrapeErrorCode,
  ScrapeRunCounts,
  ScrapeRunSummary,
  ScrapeStatus,
  ScrapeStatusResponse,
  ScrapeTrigger,
} from './catalog.js';

export type {
  AccountPlanRequest,
  AccountPlanResponse,
} from './account.js';

export type {
  AuthRedirectError,
  AuthRedirectResult,
  AuthSessionResponse,
  AuthUser,
} from './auth.js';

export type { GuestCleanupResponse } from './guests.js';

export type {
  ApprovalResponse,
  ProgressResponse,
  ProgressSubject,
  UpdateApprovalRequest,
} from './progress.js';

export type {
  ExclusionResponse,
  HourRange,
  HourRangePayload,
  PreferencesResponse,
  ProfessorRef,
  SelectedSubject,
  SelectionResponse,
  SubjectExclusions,
  SubjectSearchResponse,
  SubjectSearchResult,
} from './preferences.js';

export type {
  BlockedTime,
  BlockingFilter,
  BlockingFilterKind,
  GenerateSchedulesRequest,
  ScheduleCombination,
  ScheduleGenerationResponse,
  ScheduleOverlap,
  ScheduleSection,
  ScheduleSort,
} from './schedules.js';

export type {
  RenameScheduleRequest,
  SaveScheduleRequest,
  SavedScheduleResponse,
  SavedScheduleSection,
} from './saved-schedules.js';

export type { HealthResponse } from './health.js';
