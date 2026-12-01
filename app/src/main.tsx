import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WagmiProvider } from 'wagmi';
import { RouterProvider } from 'react-router-dom';
import './index.css';
import { router } from './router.ts';
import { applyTheme, getTheme } from './lib/theme';
import { walletConfig } from './lib/pusaka/wagmi';

applyTheme(getTheme());
const queryClient = new QueryClient();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WagmiProvider config={walletConfig}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </WagmiProvider>
  </StrictMode>,
);

function hideSplash() {
  requestAnimationFrame(() => { document.getElementById('splash')?.remove(); });
}
if (router.state.initialized) hideSplash();
else {
  const stop = router.subscribe((state) => {
    if (!state.initialized) return;
    stop();
    hideSplash();
  });
}
