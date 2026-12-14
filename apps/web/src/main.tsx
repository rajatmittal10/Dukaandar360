import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { App } from './App';
import { bootstrapAuth } from './lib/api';
import { initTheme } from './lib/theme';
import { i18nReady } from './i18n';
// Inter font, bundled with the app: no request goes to Google or any other server.
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './index.css';

// TanStack Query caches server data, so moving between pages is instant
// and the same data is not fetched twice.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

// Try to restore the session from the refresh cookie before showing anything.
void bootstrapAuth();
initTheme();

// Wait for the saved language to load, so the app never flashes in English first.
void i18nReady.finally(() =>
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* Animations respect the device's "reduce motion" setting. */}
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
  ),
);
