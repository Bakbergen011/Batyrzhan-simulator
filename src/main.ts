import './ui/styles.css';
import { Engine } from './core/Engine';

const canvas = document.getElementById('sim-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

if (canvas && uiRoot) {
  const engine = new Engine(canvas, uiRoot);
  window.addEventListener('beforeunload', () => engine.dispose());
}
