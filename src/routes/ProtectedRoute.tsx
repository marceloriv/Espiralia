import React, { Suspense, lazy } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { RouteLoadingFallback } from '../components/RouteLoadingFallback';
import { ErrorBoundary } from '../components/ErrorBoundary';
import type { ViewType, Profile } from '../types';
import { turnPage } from '../utils/pageTurn';
import { SessionNavProvider } from '../utils/SessionNavProvider';

const AppLayout = lazy(() => import('../components/AppLayout').then(m => ({ default: m.AppLayout })));

interface ProtectedRouteProps {
  activeProfile: Profile | null;
  onLockProfile: () => void;
  onProfileUpdated?: (profile: Profile) => void;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  activeProfile,
  onLockProfile,
  onProfileUpdated,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  if (!activeProfile) {
    return <Navigate to="/login" replace />;
  }

  // Deduce current view from pathname
  const path = location.pathname.replace('/', '') || 'dashboard';
  const currentView: ViewType = ['dashboard', 'agenda', 'planner', 'todo', 'notes', 'folders', 'integrations'].includes(path)
    ? (path as ViewType)
    : 'dashboard';

  const handleViewChange = (view: ViewType) => {
    turnPage(() => {
      void navigate(`/${view}`);
    });
  };

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <SessionNavProvider key={activeProfile.id}>
        <AppLayout
          profile={activeProfile}
          currentView={currentView}
          onViewChange={handleViewChange}
          onLockProfile={onLockProfile}
          onProfileUpdated={onProfileUpdated}
        >
          <ErrorBoundary
            ruta={location.pathname}
            texto="Tus datos siguen guardados en este navegador. Puedes abrir otra vista desde el menú. Al recargar se pierde lo que no hayas guardado."
          >
            <Outlet />
          </ErrorBoundary>
        </AppLayout>
      </SessionNavProvider>
    </Suspense>
  );
};
