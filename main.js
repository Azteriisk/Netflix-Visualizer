import { DataManager } from './data.js';
import { initVisualization } from './visualization.js';
import { UIController } from './ui.js';

async function bootstrap() {
  const canvasParent = document.getElementById('p5-container');
  const dataManager = new DataManager();
  const visualization = initVisualization({
    canvasParent,
    onHover: (show, position, options) => ui?.handleHover(show, position, options),
  });

  let ui;

  try {
    await dataManager.load();
    ui = new UIController({ dataManager, visualization });
    ui.initialize();
  } catch (error) {
    console.error(error);
    renderError(error);
  }
}

function renderError(error) {
  const panel = document.getElementById('stats-panel');
  panel.innerHTML = `
    <h2>Data unavailable</h2>
    <div class="stat">${error.message}</div>
    <div class="stat">Download the CSV manually and serve it locally to bypass CORS.</div>
  `;
}

document.addEventListener('DOMContentLoaded', bootstrap);
