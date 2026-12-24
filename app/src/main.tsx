import { createRoot } from 'react-dom/client';
import { App } from './ui/App.tsx';
import { startTheme } from './ui/theme.ts';
import './ui/style.css';

startTheme();
createRoot(document.getElementById('root')!).render(<App />);
