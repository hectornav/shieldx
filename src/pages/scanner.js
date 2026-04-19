/* ═══════════════════════════════════════════════════════════════
   ShieldX — Virus Scanner Page
   ═══════════════════════════════════════════════════════════════ */

import { icons } from '../components/icons.js';
import { ScannerService } from '../services/scanner-service.js';
import { threatTypes } from '../data/threat-db.js';

export function renderScanner() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-scanner';

  page.innerHTML = `
    <style>
      .scanner-header { text-align: center; margin-bottom: 24px; }
      .scanner-header h1 { font-family: var(--font-display); font-size: 24px; font-weight: 800; }
      .scanner-header p { color: var(--text-secondary); font-size: 13px; margin-top: 4px; }
      .scan-visual { display: flex; flex-direction: column; align-items: center; gap: 20px; padding: 32px 0; }
      .scan-shield { width: 120px; height: 120px; display: flex; align-items: center; justify-content: center; position: relative; }
      .scan-shield svg { width: 80px; height: 80px; color: var(--neon-cyan); filter: drop-shadow(0 0 20px var(--neon-cyan-glow)); }
      .scan-shield-rings { position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--neon-cyan-dim); }
      .scan-shield-rings::before { content: ''; position: absolute; inset: -8px; border-radius: 50%; border: 1px solid var(--neon-cyan-dim); opacity: 0.5; }
      .scanning .scan-shield-rings { animation: scanPulse 2s ease-out infinite; }
      .scanning .scan-shield-rings::before { animation: scanPulse 2s ease-out 0.5s infinite; }
      .scan-progress-area { width: 100%; display: none; }
      .scan-progress-area.visible { display: block; }
      .scan-status-text { font-family: var(--font-display); font-size: 18px; font-weight: 700; text-align: center; }
      .scan-app-name { font-size: 13px; color: var(--text-secondary); text-align: center; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 280px; margin-left: auto; margin-right: auto; }
      .scan-stats { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; margin-top: 20px; }
      .scan-stat { text-align: center; padding: 16px 8px; background: var(--bg-glass); border-radius: var(--radius-md); border: 1px solid var(--border-subtle); }
      .scan-stat-value { font-family: var(--font-display); font-size: 24px; font-weight: 800; }
      .scan-stat-label { font-size: 10px; font-weight: 600; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.5px; margin-top: 4px; }
      .results-section { display: none; margin-top: 24px; }
      .results-section.visible { display: block; }
      .threat-item { display: flex; align-items: center; gap: 14px; padding: 16px; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); margin-bottom: 10px; }
      .threat-item.critical { border-color: var(--neon-red-dim); background: rgba(255, 23, 68, 0.05); }
      .threat-item.high { border-color: var(--neon-amber-dim); background: rgba(255, 214, 0, 0.03); }
      .threat-icon { width: 44px; height: 44px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; font-size: 22px; flex-shrink: 0; }
      .threat-info { flex: 1; min-width: 0; }
      .threat-name { font-weight: 700; font-size: 14px; }
      .threat-pkg { font-size: 11px; color: var(--text-muted); font-family: var(--font-mono); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .threat-type-badge { font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: var(--radius-full); text-transform: uppercase; letter-spacing: 0.5px; margin-top: 4px; display: inline-block; }
      .perm-item { display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: var(--bg-glass); border-radius: var(--radius-md); margin-bottom: 8px; border: 1px solid var(--border-subtle); }
      .perm-icon { font-size: 20px; width: 32px; text-align: center; flex-shrink: 0; }
      .perm-info { flex: 1; }
      .perm-name { font-size: 13px; font-weight: 600; }
      .perm-apps { font-size: 11px; color: var(--text-muted); margin-top: 2px; }
      .perm-count { font-family: var(--font-display); font-weight: 700; font-size: 16px; flex-shrink: 0; }
      .scan-duration { text-align: center; font-size: 12px; color: var(--text-muted); margin-top: 16px; }
    </style>

    <div class="scanner-header">
      <h1>🛡️ Antivirus</h1>
      <p>Escanea tu dispositivo en busca de amenazas</p>
    </div>

    <div class="scan-visual" id="scan-visual">
      <div class="scan-shield">
        <div class="scan-shield-rings"></div>
        ${icons.shield}
      </div>
    </div>

    <div id="scan-btn-area">
      <button class="btn btn-primary btn-full" id="btn-full-scan" style="height:56px;font-size:15px;">
        <span style="display:inline-flex;width:22px;height:22px;">${icons.scan}</span>
        Escaneo Completo
      </button>
    </div>

    <div class="scan-progress-area" id="scan-progress-area">
      <div class="scan-status-text text-cyan" id="scan-status">Iniciando escaneo...</div>
      <div class="scan-app-name" id="scan-app-name">Preparando...</div>
      <div style="margin-top:16px;">
        <div class="progress-bar progress-cyan">
          <div class="progress-fill" id="scan-progress-bar" style="width:0%"></div>
        </div>
      </div>
      <div class="scan-stats" id="scan-stats">
        <div class="scan-stat">
          <div class="scan-stat-value text-green" id="stat-safe">0</div>
          <div class="scan-stat-label">Seguras</div>
        </div>
        <div class="scan-stat">
          <div class="scan-stat-value text-amber" id="stat-warnings">0</div>
          <div class="scan-stat-label">Avisos</div>
        </div>
        <div class="scan-stat">
          <div class="scan-stat-value text-red" id="stat-threats">0</div>
          <div class="scan-stat-label">Amenazas</div>
        </div>
      </div>
    </div>

    <div class="results-section" id="results-section"></div>
  `;

  requestAnimationFrame(() => {
    page.querySelector('#btn-full-scan').addEventListener('click', () => runFullScan(page));
  });

  return page;
}

async function runFullScan(page) {
  const visual = page.querySelector('#scan-visual');
  const btnArea = page.querySelector('#scan-btn-area');
  const progressArea = page.querySelector('#scan-progress-area');
  const progressBar = page.querySelector('#scan-progress-bar');
  const statusEl = page.querySelector('#scan-status');
  const appNameEl = page.querySelector('#scan-app-name');
  const statSafe = page.querySelector('#stat-safe');
  const statWarnings = page.querySelector('#stat-warnings');
  const statThreats = page.querySelector('#stat-threats');
  const resultsSection = page.querySelector('#results-section');

  visual.classList.add('scanning');
  btnArea.style.display = 'none';
  progressArea.classList.add('visible');

  try {
    const result = await ScannerService.runFullScan((percent, appName) => {
      progressBar.style.width = `${percent}%`;
      statusEl.textContent = `Escaneando... ${percent}%`;
      appNameEl.textContent = appName;
    });

    visual.classList.remove('scanning');
    
    // Final stats
    statSafe.textContent = result.safeApps;
    statWarnings.textContent = result.warnings;
    statThreats.textContent = result.threats;

    progressBar.style.width = '100%';

    if (result.noNative) {
      statusEl.textContent = '📱 Ejecuta en tu Android';
      statusEl.className = 'scan-status-text text-amber';
      appNameEl.textContent = 'El escaneo real requiere la app instalada en el dispositivo';
    } else {
      statusEl.textContent = result.threats === 0 
        ? '✅ Dispositivo Seguro' 
        : `⚠️ ${result.threats} Amenaza(s) Detectada(s)`;
      statusEl.className = `scan-status-text ${result.threats === 0 ? 'text-green' : 'text-red'}`;
      appNameEl.textContent = `${result.totalApps} apps analizadas`;
    }

    // Show results
    resultsSection.classList.add('visible');
    resultsSection.innerHTML = renderResults(result);

    // Wire up "Eliminar" buttons — triggers REAL Android uninstall dialog
    resultsSection.querySelectorAll('.btn-remove-threat').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const pkg = btn.dataset.pkg;
        btn.textContent = 'Abriendo...';
        btn.disabled = true;

        const success = await ScannerService.uninstallApp(pkg);
        if (success) {
          const item = btn.closest('.threat-item');
          item.style.transition = 'all 0.3s ease';
          item.style.opacity = '0.4';
          btn.textContent = 'Desinstalando...';
          // Note: Android shows its own uninstall dialog — user must confirm
        } else {
          btn.textContent = 'Error';
          setTimeout(() => { btn.textContent = 'Eliminar'; btn.disabled = false; }, 2000);
        }
      });
    });

    // Wire up "Revisar" buttons for warnings (opens app settings)
    resultsSection.querySelectorAll('.btn-review-app').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const pkg = btn.dataset.pkg;
        await ScannerService.openAppSettings(pkg);
      });
    });

  } catch (e) {
    visual.classList.remove('scanning');
    statusEl.textContent = '❌ Error en el escaneo';
    appNameEl.textContent = e.message;
  }
}

function renderResults(result) {
  let html = '';

  if (result.threatsList.length > 0) {
    html += `<div class="section-header"><h2 class="section-title text-red">🚨 Amenazas Detectadas</h2></div>`;
    result.threatsList.forEach(threat => {
      const type = threatTypes[threat.type] || threatTypes.suspicious;
      html += `
        <div class="threat-item ${threat.risk}">
          <div class="threat-icon" style="background:${type.color}22;">${type.icon}</div>
          <div class="threat-info">
            <div class="threat-name">${threat.name}</div>
            <div class="threat-pkg">${threat.pkg}</div>
            <span class="threat-type-badge" style="background:${type.color}22;color:${type.color};">${type.label}</span>
          </div>
          <button class="btn btn-danger btn-sm btn-remove-threat" data-pkg="${threat.pkg}" style="padding:8px 14px;font-size:10px;">Eliminar</button>
        </div>
      `;
    });
  }

  if (result.warningsList.length > 0) {
    html += `<div class="section-header" style="margin-top:24px;"><h2 class="section-title text-amber">⚠️ Avisos</h2></div>`;
    result.warningsList.forEach(warn => {
      html += `
        <div class="threat-item high">
          <div class="threat-icon" style="background:var(--neon-amber-dim);">⚠️</div>
          <div class="threat-info">
            <div class="threat-name">${warn.name}</div>
            <div class="threat-pkg">${warn.pkg}</div>
            <div style="font-size:11px;color:var(--neon-amber);margin-top:4px;">${warn.reason}</div>
          </div>
          <button class="btn btn-outline btn-sm btn-review-app" data-pkg="${warn.pkg}" style="padding:8px 14px;font-size:10px;">Revisar</button>
        </div>
      `;
    });
  }

  if (result.permissionReport.length > 0) {
    html += `<div style="margin-top:24px;"><div class="section-header"><h2 class="section-title">🔐 Permisos</h2></div>`;
    result.permissionReport
      .sort((a, b) => b.apps.length - a.apps.length)
      .forEach(perm => {
        const riskColor = perm.risk === 'critical' ? 'var(--neon-red)' 
          : perm.risk === 'high' ? 'var(--neon-amber)' 
          : 'var(--text-secondary)';
        html += `
          <div class="perm-item">
            <div class="perm-icon">${perm.icon}</div>
            <div class="perm-info">
              <div class="perm-name">${perm.name}</div>
              <div class="perm-apps">${perm.apps.slice(0, 3).join(', ')}${perm.apps.length > 3 ? ` +${perm.apps.length - 3} más` : ''}</div>
            </div>
            <div class="perm-count" style="color:${riskColor};">${perm.apps.length}</div>
          </div>
        `;
      });
    html += `</div>`;
  }

  html += `<div class="scan-duration">Duración: ${(result.scanDuration / 1000).toFixed(1)}s · ${new Date().toLocaleString('es-ES')}</div>`;
  return html;
}
