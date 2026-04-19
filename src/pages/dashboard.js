/* ═══════════════════════════════════════════════════════════════
   ShieldX — Dashboard Page
   ═══════════════════════════════════════════════════════════════ */

import { createScoreRing, animateScoreRing } from '../components/score-ring.js';
import { icons } from '../components/icons.js';
import { StorageService } from '../services/storage-service.js';
import { ScannerService } from '../services/scanner-service.js';
import { navigateTo } from '../main.js';

export function renderDashboard() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-dashboard';

  const score = StorageService.getSecurityScore();
  const lastScan = StorageService.getLastScan();
  const lastScanDate = lastScan 
    ? new Date(lastScan.timestamp).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'Nunca';

  page.innerHTML = `
    <style>
      .dashboard-header-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .settings-btn {
        width: 44px; height: 44px;
        border-radius: var(--radius-md);
        background: var(--bg-glass);
        border: 1px solid var(--border-subtle);
        color: var(--text-secondary);
        display: flex; align-items: center; justify-content: center;
        cursor: pointer;
        transition: var(--transition-smooth);
      }
      .settings-btn:active { transform: scale(0.92); background: var(--bg-glass-hover); }
      .settings-btn svg { width: 22px; height: 22px; }
      .score-section {
        display: flex; flex-direction: column; align-items: center;
        margin-top: 24px;
      }
      .module-grid {
        display: flex; flex-direction: column;
        gap: var(--space-md);
      }
      .module-card {
        display: flex; align-items: center; gap: var(--space-md);
        cursor: pointer; padding: 18px 20px;
      }
      .module-card-icon {
        width: 48px; height: 48px;
        border-radius: var(--radius-md);
        display: flex; align-items: center; justify-content: center;
        flex-shrink: 0;
      }
      .module-card-icon svg { width: 24px; height: 24px; }
      .module-card-info { flex: 1; }
      .module-card-info h3 { font-family: var(--font-display); font-size: 16px; font-weight: 700; }
      .module-card-info p { font-size: 12px; color: var(--text-secondary); margin-top: 2px; }
      .module-card-status { flex-shrink: 0; }
      .scan-spinner {
        width: 24px; height: 24px;
        border: 3px solid var(--bg-surface-2);
        border-top-color: var(--neon-cyan);
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
      }
      @keyframes spin { to { transform: rotate(360deg); } }
      .history-item {
        display: flex; align-items: center; gap: var(--space-md);
        padding: 14px 16px;
        background: var(--bg-glass);
        border-radius: var(--radius-md);
        margin-bottom: var(--space-sm);
        border: 1px solid var(--border-subtle);
      }
      .history-item-icon {
        width: 36px; height: 36px;
        border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        font-size: 18px; flex-shrink: 0;
      }
      .history-item-info { flex: 1; min-width: 0; }
      .history-item-info .title { font-size: 13px; font-weight: 600; }
      .history-item-info .date { font-size: 11px; color: var(--text-muted); margin-top: 2px; }
      .history-item-score { font-family: var(--font-display); font-weight: 700; font-size: 16px; }
      .empty-state { text-align: center; padding: 32px; color: var(--text-muted); }
      .empty-state-icon { font-size: 40px; margin-bottom: 12px; }
    </style>

    <!-- Header -->
    <div class="dashboard-header-top">
      <div>
        <h1 class="font-display" style="font-size:28px;font-weight:800;letter-spacing:-0.5px;">
          Shield<span class="text-cyan">X</span>
        </h1>
        <p class="text-muted text-sm" style="margin-top:2px;">Protección Total</p>
      </div>
      <button class="settings-btn" id="btn-settings" aria-label="Configuración">
        ${icons.settings}
      </button>
    </div>

    <!-- Security Score -->
    <div class="score-section" id="score-section">
      <div class="score-ring-container">
        ${createScoreRing(score, 200)}
      </div>
      <p class="text-muted text-sm text-center" style="margin-top:12px;">
        Último escaneo: ${lastScanDate}
      </p>
    </div>

    <!-- Quick Scan Button -->
    <div style="padding:0 8px;margin-top:20px;" id="qs-btn-area">
      <button class="btn btn-primary btn-full" id="btn-quick-scan" style="height:56px;font-size:15px;">
        <span style="display:inline-flex;width:22px;height:22px;">${icons.scan}</span>
        Escaneo Rápido
      </button>
    </div>

    <!-- Quick Scan Progress (hidden by default) -->
    <div class="card" id="quick-scan-progress" style="display:none;margin-top:16px;">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
        <div class="scan-spinner"></div>
        <div>
          <div class="font-bold" id="qs-status">Escaneando...</div>
          <div class="text-sm text-muted" id="qs-app">Preparando...</div>
        </div>
      </div>
      <div class="progress-bar progress-cyan">
        <div class="progress-fill" id="qs-progress" style="width:0%"></div>
      </div>
    </div>

    <!-- Quick Scan Result (hidden by default) -->
    <div class="card" id="quick-scan-result" style="display:none;margin-top:16px;text-align:center;">
      <div id="qs-result-icon" style="font-size:40px;margin-bottom:8px;">✅</div>
      <div id="qs-result-text" class="font-bold" style="font-size:16px;">Sin amenazas</div>
      <div id="qs-result-detail" class="text-sm text-muted" style="margin-top:4px;">18 apps analizadas</div>
    </div>

    <!-- Module Cards -->
    <div class="module-grid stagger" style="margin-top:24px;">
      <div class="module-card card" data-page="scanner" id="card-scanner">
        <div class="module-card-icon" style="background:var(--neon-cyan-dim);color:var(--neon-cyan);">
          ${icons.shield}
        </div>
        <div class="module-card-info">
          <h3>Antivirus</h3>
          <p>${lastScan ? `${lastScan.threats} amenazas` : 'Sin escanear'}</p>
        </div>
        <div class="module-card-status">
          <span class="badge ${lastScan && lastScan.threats === 0 ? 'badge-safe' : lastScan ? 'badge-danger' : 'badge-info'}">
            ${lastScan && lastScan.threats === 0 ? '✓ OK' : lastScan ? '⚠ Riesgo' : 'Pendiente'}
          </span>
        </div>
      </div>

      <div class="module-card card" data-page="cleaner" id="card-cleaner">
        <div class="module-card-icon" style="background:var(--neon-green-dim);color:var(--neon-green);">
          ${icons.trash}
        </div>
        <div class="module-card-info">
          <h3>Limpieza</h3>
          <p>Liberar espacio</p>
        </div>
        <div class="module-card-status">
          <span class="badge badge-info">Analizar</span>
        </div>
      </div>

      <div class="module-card card" data-page="shield" id="card-shield">
        <div class="module-card-icon" style="background:var(--neon-violet-dim);color:var(--neon-violet);">
          ${icons.fingerprint}
        </div>
        <div class="module-card-info">
          <h3>Anti-Clonación</h3>
          <p>Proteger identidad</p>
        </div>
        <div class="module-card-status">
          <span class="badge badge-safe">✓ Seguro</span>
        </div>
      </div>

      <div class="module-card card" data-page="optimizer" id="card-optimizer">
        <div class="module-card-icon" style="background:var(--neon-amber-dim);color:var(--neon-amber);">
          ${icons.bolt}
        </div>
        <div class="module-card-info">
          <h3>Optimización</h3>
          <p>Velocidad & Batería</p>
        </div>
        <div class="module-card-status">
          <span class="badge badge-info">Ver</span>
        </div>
      </div>
    </div>

    <!-- Scan History -->
    <div style="margin-top:28px;">
      <div class="section-header">
        <h2 class="section-title">Historial Reciente</h2>
      </div>
      <div class="history-list" id="history-list">
        ${renderScanHistory()}
      </div>
    </div>
  `;

  // ── Event Listeners ──
  requestAnimationFrame(() => {
    animateScoreRing(page.querySelector('#score-section'));

    page.querySelectorAll('.module-card').forEach(card => {
      card.addEventListener('click', () => navigateTo(card.dataset.page));
    });

    page.querySelector('#btn-settings')?.addEventListener('click', () => navigateTo('settings'));
    page.querySelector('#btn-quick-scan')?.addEventListener('click', () => runQuickScan(page));
  });

  return page;
}

async function runQuickScan(page) {
  const btnArea = page.querySelector('#qs-btn-area');
  const progress = page.querySelector('#quick-scan-progress');
  const progressFill = page.querySelector('#qs-progress');
  const statusEl = page.querySelector('#qs-status');
  const appEl = page.querySelector('#qs-app');
  const resultCard = page.querySelector('#quick-scan-result');

  btnArea.style.display = 'none';
  progress.style.display = 'block';
  resultCard.style.display = 'none';

  try {
    const result = await ScannerService.runQuickScan((percent, appName) => {
      progressFill.style.width = `${percent}%`;
      statusEl.textContent = `Escaneando... ${percent}%`;
      appEl.textContent = appName;
    });

    progress.style.display = 'none';
    resultCard.style.display = 'block';

    const icon = page.querySelector('#qs-result-icon');
    const text = page.querySelector('#qs-result-text');
    const detail = page.querySelector('#qs-result-detail');

    if (result.threats === 0) {
      icon.textContent = '✅';
      text.textContent = 'Sin amenazas detectadas';
      text.style.color = 'var(--neon-green)';
    } else {
      icon.textContent = '⚠️';
      text.textContent = `${result.threats} amenaza(s) detectada(s)`;
      text.style.color = 'var(--neon-red)';
    }
    detail.textContent = `${result.total} apps analizadas`;

    // Show btn again after 4 seconds
    setTimeout(() => {
      resultCard.style.display = 'none';
      btnArea.style.display = 'block';
    }, 4000);

  } catch (e) {
    statusEl.textContent = 'Error en el escaneo';
    appEl.textContent = e.message;
    setTimeout(() => {
      progress.style.display = 'none';
      btnArea.style.display = 'block';
    }, 2000);
  }
}

function renderScanHistory() {
  const history = StorageService.getScanHistory();
  if (history.length === 0) {
    return `
      <div class="empty-state">
        <div class="empty-state-icon">🔍</div>
        <p class="text-sm">Aún no has realizado ningún escaneo</p>
        <p class="text-sm text-muted" style="margin-top:4px;">Toca "Escaneo Rápido" para comenzar</p>
      </div>
    `;
  }

  return history.slice(-5).reverse().map(item => {
    const date = new Date(item.timestamp).toLocaleDateString('es-ES', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    });
    const scoreColor = item.score >= 80 ? 'var(--neon-green)' : item.score >= 50 ? 'var(--neon-amber)' : 'var(--neon-red)';
    const icon = item.threats === 0 ? '🛡️' : '⚠️';
    const bg = item.threats === 0 ? 'var(--neon-green-dim)' : 'var(--neon-amber-dim)';

    return `
      <div class="history-item">
        <div class="history-item-icon" style="background:${bg};">${icon}</div>
        <div class="history-item-info">
          <div class="title">${item.threats === 0 ? 'Sin amenazas' : `${item.threats} amenaza(s)`} · ${item.apps} apps</div>
          <div class="date">${date}</div>
        </div>
        <div class="history-item-score" style="color:${scoreColor};">${item.score}</div>
      </div>
    `;
  }).join('');
}
