import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { startPlayer } from './state/player.ts';
import { poll, syncChannel } from './state/studio.ts';
import './style.css';

startPlayer();
void poll();
void syncChannel();
setInterval(poll, 3000);
setInterval(syncChannel, 60_000);
addEventListener('visibilitychange', () => void syncChannel());
createRoot(document.getElementById('root')!).render(<App />);
