import { Navigate, Route, Routes } from 'react-router-dom';
import { SessionRoot } from './auth/SessionRoot';
import { HomePage } from './pages/HomePage';
import { PreferencesPage } from './pages/PreferencesPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { ProgressPage } from './pages/ProgressPage';
import { SavedSchedulesPage } from './pages/SavedSchedulesPage';
import { SchedulesPage } from './pages/SchedulesPage';

export default function App() {
  return (
    <Routes>
      {/* Public: opens with or without a session (DE-01, FR-020). */}
      <Route path="/privacidad" element={<PrivacyPage />} />
      <Route path="/" element={<SessionRoot />}>
        <Route index element={<HomePage />} />
        <Route path="progress" element={<ProgressPage />} />
        <Route path="preferences" element={<PreferencesPage />} />
        <Route path="schedules" element={<SchedulesPage />} />
        <Route path="saved-schedules" element={<SavedSchedulesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
