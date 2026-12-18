import { Navigate, Route, Routes } from 'react-router-dom';
import { SessionRoot } from './auth/SessionRoot';
import { HomePage } from './pages/HomePage';
import { PreferencesPage } from './pages/PreferencesPage';
import { ProfilePage } from './pages/ProfilePage';
import { ProgressPage } from './pages/ProgressPage';
import { SavedSchedulesPage } from './pages/SavedSchedulesPage';
import { SchedulesPage } from './pages/SchedulesPage';
import './App.css';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<SessionRoot />}>
        <Route index element={<HomePage />} />
        <Route path="progress" element={<ProgressPage />} />
        <Route path="preferences" element={<PreferencesPage />} />
        <Route path="schedules" element={<SchedulesPage />} />
        <Route path="saved-schedules" element={<SavedSchedulesPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
