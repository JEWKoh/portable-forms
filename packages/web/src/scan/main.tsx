import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBackend } from '../backend';
import { ScanScreen } from './ScanScreen';
import '../styles.css';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ScanScreen createBackend={createBackend} open={(address) => window.location.assign(address)} />
    </StrictMode>,
  );
}
