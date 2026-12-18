import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { StudentDataProvider } from './data/StudentDataProvider';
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
      <Route path="/" element={<HomePage />} />
      {/*
        Temporary protected layout (tasks T024): loads the shared student data
        once for every protected page. T040 replaces it with SessionRoot.
      */}
      <Route
        element={
          <ProtectedRoute>
            <StudentDataProvider>
              <Outlet />
            </StudentDataProvider>
          </ProtectedRoute>
        }
      >
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/progress" element={<ProgressPage />} />
        <Route path="/preferences" element={<PreferencesPage />} />
        <Route path="/schedules" element={<SchedulesPage />} />
        <Route path="/saved-schedules" element={<SavedSchedulesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
