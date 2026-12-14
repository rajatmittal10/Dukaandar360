import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from './authStore';

function FullPageLoader() {
  const { t } = useTranslation();
  return <div className="grid min-h-screen place-items-center text-stone-500">{t('common.loading')}</div>;
}

/** Only logged-in users get through; others go to /login. */
export function RequireAuth() {
  const status = useAuth((s) => s.status);
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'guest') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Login/signup pages: if already logged in, go to the dashboard. */
export function GuestOnly() {
  const status = useAuth((s) => s.status);
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <Outlet />;
}
