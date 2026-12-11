import {createRoot} from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import AppDefault, { App as AppNamed } from './App';
import 'leaflet/dist/leaflet.css';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({ immediate: true });
}

const App = AppDefault || AppNamed;

createRoot(document.getElementById('root')!).render(<App />);

