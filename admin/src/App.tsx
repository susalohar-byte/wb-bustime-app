import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { ConfirmProvider } from './components/Confirm';
import { Layout } from './components/Layout';
import { Loading } from './components/States';
import { ToastProvider } from './components/Toast';
import { isConfigured } from './lib/supabase';
import { Dashboard } from './pages/Dashboard';
import { FeedbackPage } from './pages/Feedback';
import { ImportPage } from './pages/Import';
import { Login } from './pages/Login';
import { NotAdmin } from './pages/NotAdmin';
import { RouteEdit } from './pages/RouteEdit';
import { RoutesPage } from './pages/Routes';
import { SettingsPage } from './pages/Settings';
import { SetupScreen } from './pages/SetupScreen';
import { StopsPage } from './pages/Stops';
import { TripEdit } from './pages/TripEdit';
import { TripsPage } from './pages/Trips';

// Key the editors by id so /routes/new -> /routes/:id (or trip -> duplicated trip) always starts from fresh state.
function RouteEditKeyed() {
  const { id } = useParams();
  return <RouteEdit key={id ?? 'new'} />;
}
function TripEditKeyed() {
  const { id } = useParams();
  return <TripEdit key={id ?? 'new'} />;
}

function Gate() {
  const { status } = useAuth();
  if (status === 'loading' || status === 'checking') {
    return (
      <div className="center-screen">
        <Loading text={status === 'checking' ? 'Checking admin access…' : 'Loading…'} />
      </div>
    );
  }
  if (status === 'signed_out') return <Login />;
  if (status === 'not_admin' || status === 'error') return <NotAdmin />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="stops" element={<StopsPage />} />
        <Route path="routes" element={<RoutesPage />} />
        <Route path="routes/new" element={<RouteEditKeyed />} />
        <Route path="routes/:id" element={<RouteEditKeyed />} />
        <Route path="trips" element={<TripsPage />} />
        <Route path="trips/new" element={<TripEditKeyed />} />
        <Route path="trips/:id" element={<TripEditKeyed />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="feedback" element={<FeedbackPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  if (!isConfigured) return <SetupScreen />;
  return (
    <BrowserRouter>
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <Gate />
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
