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

  const score = StorageService.getAppScore();
  const lastScan = StorageService.getLastScan();
  const lastScanDate = lastScan
    ? new Date(lastScan.timestamp).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'Nunca';

  page.innerHTML = `
    <!-- Header -->
    <div class="dashboard-header-top">
      <div>
        <h1><img class="brand-logo" src="/logo.svg" width="162" height="40" alt="ShieldX" /></h1>
        <p class="text-muted text-sm" style="margin-top:2px;">Seguridad en tu dispositivo</p>
      </div>
      <button class="settings-btn" id="btn-settings" aria-label="Configuración">
        ${icons.settings}
      </button>
    </div>

    <!-- App Score -->
    <div class="score-section" id="score-section">
      <h2 class="score-heading">Estado de tus apps</h2>
      <div class="score-ring-container">
        ${createScoreRing(score, 164)}
      </div>
      <p class="text-muted text-sm text-center" style="margin-top:12px;">
        Último escaneo: ${lastScanDate}
      </p>
    </div>

    <!-- Quick Scan Button -->
    <div style="margin-top:16px;" id="qs-btn-area">
      <button class="btn btn-primary btn-full" id="btn-quick-scan" style="height:56px;font-size:15px;">
        <span style="display:inline-flex;width:22px;height:22px;">${icons.scan}</span>
        Escaneo rápido
      </button>
    </div>

    <!-- Quick Scan Progress (hidden by default) -->
    <div class="card" id="quick-scan-progress" style="display:none;margin-top:16px;">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
        <div class="scan-spinner"></div>
        <div>
          <div class="font-bold" id="qs-status" role="status">Escaneando...</div>
          <div class="text-sm text-muted" id="qs-app">Preparando...</div>
        </div>
      </div>
      <div class="progress-bar progress-cyan">
        <div class="progress-fill" id="qs-progress" style="width:0%"></div>
      </div>
    </div>

    <!-- Quick Scan Result (hidden by default) -->
    <div class="card" id="quick-scan-result" role="status" style="display:none;margin-top:16px;text-align:center;">
      <div id="qs-result-icon" style="width:52px;height:52px;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;"></div>
      <div id="qs-result-text" class="font-bold" style="font-size:16px;">Apps revisadas</div>
      <div id="qs-result-detail" class="text-sm text-muted" style="margin-top:4px;">18 apps analizadas</div>
    </div>

    <!-- Module Cards -->
    <div class="module-grid stagger" style="margin-top:24px;">
      <button type="button" class="module-card card" data-page="protection" id="card-protection">
        <div class="module-card-icon" style="background:var(--brand-soft);color:var(--brand);">
          ${icons.shield}
        </div>
        <div class="module-card-info">
          <h3>Protección</h3>
          <p>Tiempo real, red, estafas e IA</p>
        </div>
        <div class="module-card-status">
          <span class="badge badge-info">Abrir</span>
        </div>
      </button>

      <button type="button" class="module-card card" data-page="scanner" id="card-scanner">
        <div class="module-card-icon" style="background:var(--brand-soft);color:var(--brand);">
          ${icons.scan}
        </div>
        <div class="module-card-info">
          <h3>Analizador de apps</h3>
          <p>${lastScan ? `${lastScan.apps || lastScan.totalApps || 0} apps revisadas` : 'Sin analizar'}</p>
        </div>
        <div class="module-card-status">
          ${lastScan?.threatList?.length
            ? `<span class="badge badge-danger">${lastScan.threatList.length} amenaza${lastScan.threatList.length > 1 ? 's' : ''}</span>`
            : `<span class="badge ${lastScan ? 'badge-safe' : 'badge-info'}">
            ${lastScan ? `${icons.check} Revisado` : 'Pendiente'}
          </span>`}
        </div>
      </button>

      <button type="button" class="module-card card" data-page="cleaner" id="card-cleaner">
        <div class="module-card-icon" style="background:var(--brand-soft);color:var(--brand);">
          ${icons.trash}
        </div>
        <div class="module-card-info">
          <h3>Limpieza</h3>
          <p>Liberar espacio</p>
        </div>
        <div class="module-card-status">
          <span class="badge badge-info">Analizar</span>
        </div>
      </button>

      <button type="button" class="module-card card" data-page="shield" id="card-shield">
        <div class="module-card-icon" style="background:var(--brand-soft);color:var(--brand);">
          ${icons.settings}
        </div>
        <div class="module-card-info">
          <h3>Verificación</h3>
          <p>Ajustes del dispositivo</p>
        </div>
        <div class="module-card-status">
          <span class="badge badge-info">Verificar</span>
        </div>
      </button>

      <button type="button" class="module-card card" data-page="optimizer" id="card-optimizer">
        <div class="module-card-icon" style="background:var(--brand-soft);color:var(--brand);">
          ${icons.bolt}
        </div>
        <div class="module-card-info">
          <h3>Optimización</h3>
          <p>Rendimiento y batería</p>
        </div>
        <div class="module-card-status">
          <span class="badge badge-info">Ver</span>
        </div>
      </button>

      <button type="button" class="module-card card" data-page="unused" id="card-unused">
        <div class="module-card-icon" style="background:var(--brand-soft);color:var(--brand);">
          ${icons.trash}
        </div>
        <div class="module-card-info">
          <h3>Apps sin usar</h3>
          <p>Detecta apps olvidadas</p>
        </div>
        <div class="module-card-status">
          <span class="badge badge-info">Revisar</span>
        </div>
      </button>
    </div>

    <!-- Scan History -->
    <div style="margin-top:28px;">
      <div class="section-header">
        <h2 class="section-title">Historial reciente</h2>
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

    if (result.sideloaded === 0) {
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="var(--neon-green)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:100%;height:100%"><circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-5"/></svg>`;
      text.textContent = 'Todas las apps verificadas';
      text.style.color = 'var(--neon-green)';
    } else {
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="var(--neon-amber)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:100%;height:100%"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
      text.textContent = `${result.sideloaded} app(s) externa(s)`;
      text.style.color = 'var(--neon-amber)';
    }
    detail.textContent = `${result.total} apps revisadas`;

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
        <div class="empty-state-icon" style="display:flex;justify-content:center;"><span style="display:inline-flex;width:40px;height:40px;color:var(--text-muted);">${icons.scan}</span></div>
        <p class="text-sm">Aún no has realizado ningún escaneo</p>
        <p class="text-sm text-muted" style="margin-top:4px;">Toca "Escaneo rápido" para comenzar</p>
      </div>
    `;
  }

  return history.slice(-5).reverse().map(item => {
    const date = new Date(item.timestamp).toLocaleDateString('es-ES', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    });
    const scoreColor = item.score >= 80 ? 'var(--neon-green)' : item.score >= 50 ? 'var(--neon-amber)' : 'var(--neon-red)';
    const hasIssues = (item.review || 0) + (item.sideloaded || 0);
    const svgIcon = hasIssues === 0
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="var(--neon-green)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><circle cx="12" cy="12" r="10"/><polyline points="9 12 11 14 15 10"/></svg>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="var(--neon-amber)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
    const bg = hasIssues === 0 ? 'var(--neon-green-dim)' : 'var(--neon-amber-dim)';

    return `
      <div class="history-item">
        <div class="history-item-icon" style="background:${bg};display:flex;align-items:center;justify-content:center;">${svgIcon}</div>
        <div class="history-item-info">
          <div class="title">${hasIssues === 0 ? 'Todo verificado' : `${hasIssues} app(s) externa(s)`} · ${item.apps} apps</div>
          <div class="date">${date}</div>
        </div>
        <div class="history-item-score" style="color:${scoreColor};">${item.score}</div>
      </div>
    `;
  }).join('');
}
