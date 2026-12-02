/* ═══════════════════════════════════════════════════════════════
   ShieldX — Main Entry Point & Router
   ═══════════════════════════════════════════════════════════════ */

import { renderNav } from './components/nav.js';
import { renderDashboard } from './pages/dashboard.js';
import { renderScanner } from './pages/scanner.js';
import { renderCleaner } from './pages/cleaner.js';
import { renderShield } from './pages/shield.js';
import { renderOptimizer } from './pages/optimizer.js';
import { renderSettings } from './pages/settings.js';
import { renderUnused } from './pages/unused-apps.js';
import { renderProtection } from './pages/protection.js';
import { EngineService, isNative } from './services/engine-service.js';
import { createParticles } from './components/particles.js';

// ── State ──
let currentPage = 'dashboard';
let isNavigating = false;

const pages = {
  dashboard: renderDashboard,
  scanner: renderScanner,
  cleaner: renderCleaner,
  shield: renderShield,
  optimizer: renderOptimizer,
  settings: renderSettings,
  unused: renderUnused,
  protection: renderProtection,
};

// ── Navigate ──
export function navigateTo(page) {
  if (page === currentPage || isNavigating) return;
  if (!pages[page]) return;
  
  isNavigating = true;
  const container = document.getElementById('page-container');
  const currentContent = container.firstChild;
  
  if (currentContent) {
    currentContent.classList.add('page-exit');
    setTimeout(() => {
      currentPage = page;
      renderPage();
      isNavigating = false;
    }, 200);
  } else {
    currentPage = page;
    renderPage();
    isNavigating = false;
  }
}

function renderPage() {
  const container = document.getElementById('page-container');
  const renderer = pages[currentPage];
  
  if (renderer) {
    container.innerHTML = '';
    try {
      const pageEl = renderer();
      container.appendChild(pageEl);
    } catch (e) {
      console.error(`Error rendering page ${currentPage}:`, e);
      container.innerHTML = `
        <div style="padding:32px;text-align:center;color:var(--neon-red);">
          <p style="font-size:40px;color:var(--neon-amber);">!</p>
          <p style="margin-top:12px;">Error al cargar: ${currentPage}</p>
          <p style="font-size:12px;color:var(--text-muted);margin-top:8px;">${e.message}</p>
        </div>
      `;
    }
    renderNav(currentPage);
  }
}

// ── Init ──
function init() {
  createParticles();
  renderPage();

  // Listen for custom navigation events (from pages without circular imports)
  window.addEventListener('shieldx-navigate', (e) => {
    navigateTo(e.detail);
  });

  // Abrir la página indicada al tocar una alerta de ShieldX
  if (isNative()) {
    EngineService.consumeLaunchPage().then(p => { if (p) navigateTo(p); });
    EngineService.onNavigate(p => navigateTo(p));
  }
}

document.addEventListener('DOMContentLoaded', init);
