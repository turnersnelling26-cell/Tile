import { createRoot } from 'react-dom/client';
import { App } from './ui/App.tsx';
import { Door } from './ui/Door.tsx';
import { startTheme } from './ui/theme.ts';
import './ui/style.css';

startTheme();
createRoot(document.getElementById('root')!).render(location.hash === '#shot' ? <App /> : <Door><App /></Door>);
