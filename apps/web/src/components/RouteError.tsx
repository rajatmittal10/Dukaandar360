import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from './ui';

/** Shown instead of a blank/crashed screen when a page throws an unexpected error. */
export function RouteError() {
  const { t } = useTranslation();
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unknown error';

  if (import.meta.env.DEV) console.error(error);

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-[18px] font-semibold">{t('common.errorTitle')}</h1>
        <p className="mt-2 text-stone-600">{t('common.errorBody')}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button onClick={() => window.location.reload()}>{t('common.reload')}</Button>
          <Button variant="secondary" onClick={() => window.location.assign('/')}>
            {t('common.goHome')}
          </Button>
        </div>
        {import.meta.env.DEV && (
          <pre className="mt-6 overflow-x-auto rounded-[10px] bg-stone-100 p-3 text-left text-[12px] text-stone-700">{message}</pre>
        )}
      </div>
    </div>
  );
}
