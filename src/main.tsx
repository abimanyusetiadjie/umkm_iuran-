import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { KELURAHAN_PROFILE } from './lib/kelurahan';

document.title = `${KELURAHAN_PROFILE.appName} — ${KELURAHAN_PROFILE.name}`;

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Elemen root tidak ditemukan pada index.html.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
