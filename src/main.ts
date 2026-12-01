import './styles.css';
import { App } from './core/app';

function fatal(message: string): void {
  const el = document.querySelector('#loading')!;
  el.classList.remove('hidden');
  el.classList.add('failed');
  el.querySelector('p')!.textContent = message;
}

async function boot(): Promise<void> {
  // give the loading screen a frame to appear before the heavy setup
  await new Promise((r) => setTimeout(r, 30));
  const app = new App();
  await app.start();
  document.querySelector('#loading')!.classList.add('hidden');
  // exposed for debugging and automated browser tests
  Object.assign(window, { deepEmpire: app });
}
addEventListener('error', (e) => console.error('Deep Empire:', e.message));
boot().catch((e: Error) => { console.error(e); fatal(`The game could not start. ${e.message}`); });
