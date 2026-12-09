import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Spinner from '../components/Spinner.jsx';
import AppShell from '../components/AppShell.jsx';
import Forbidden from '../pages/Forbidden.jsx';
import { ROLE_HOME } from '../utils/roles.js';

/**
 * Screen-level guard. This is a convenience for the person using the app; the real
 * protection is the backend, which returns 401/403 whatever the UI does.
 * Used as a layout route: the page it protects renders where <Outlet /> is.
 */
export function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <AppShell>
        <Forbidden />
      </AppShell>
    );
  }
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

/** Login/register pages: a signed-in person is sent to their own dashboard instead. */
export function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Checking your session…" />;
  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;
  return children;
}

/** "/" sends people where they belong. */
export function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Checking your session…" />;
  return <Navigate to={user ? ROLE_HOME[user.role] : '/login'} replace />;
}
