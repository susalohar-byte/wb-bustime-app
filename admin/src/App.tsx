import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { ConfirmProvider } from './components/Confirm';
import { Layout } from './components/Layout';
import { Loading } from './components/States';
import { ToastProvider } from './components/Toast';
import { BusDetailsPage } from './pages/BusDetails';
import { Dashboard } from './pages/Dashboard';
import { FeedbackPage } from './pages/Feedback';
import { ImportPage } from './pages/Import';
import { Login } from './pages/Login';
import { QuickAdd } from './pages/QuickAdd';
import { RouteEdit } from './pages/RouteEdit';
import { RoutesPage } from './pages/Routes';
import { SettingsPage } from './pages/Settings';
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
  const { status, error, recheck, signOut } = useAuth();
  if (status === 'loading') {
    return (
      <div className="center-screen">
        <Loading text="Checking sign-in…" />
      </div>
    );
  }
  if (status === 'signed_out') return <Login />;
  if (status === 'error') {
    return (
      <div className="center-screen">
        <div className="card auth-card wide">
          <h2>Could not reach the server</h2>
          <div className="alert alert-error">{error}</div>
          <div className="row gap">
            <button className="btn btn-primary" onClick={recheck}>
              Try again
            </button>
            <span className="spacer" />
            <button className="btn" onClick={() => void signOut()}>
              Log out
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="add" element={<QuickAdd />} />
        <Route path="stops" element={<StopsPage />} />
        <Route path="routes" element={<RoutesPage />} />
        <Route path="routes/new" element={<RouteEditKeyed />} />
        <Route path="routes/:id" element={<RouteEditKeyed />} />
        <Route path="trips" element={<TripsPage />} />
        <Route path="trips/new" element={<TripEditKeyed />} />
        <Route path="trips/:id" element={<TripEditKeyed />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="bus-details" element={<BusDetailsPage />} />
        <Route path="feedback" element={<FeedbackPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter basename="/admin">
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
