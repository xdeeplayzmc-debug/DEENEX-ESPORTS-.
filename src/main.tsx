import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ArenaProvider } from './context/ArenaContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ArenaProvider>
        <App />
      </ArenaProvider>
    </ErrorBoundary>
  </StrictMode>,
);
