import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createBackend } from './backend';
import './styles.css';

const root = document.getElementById('root');

async function start(): Promise<void> {
  if (!root) return;
  const view = createRoot(root);
  try {
    const backend = await createBackend();
    view.render(
      <StrictMode>
        <App backend={backend} />
      </StrictMode>,
    );
  } catch {
    view.render(
      <main id="main" className="page">
        <h1>Portable Forms cannot start here.</h1>
        <p>This browser does not let the page keep data. Try a normal window, not a private one, or another browser.</p>
      </main>,
    );
  }
}

void start();
