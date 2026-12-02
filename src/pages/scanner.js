/* ═══════════════════════════════════════════════════════════════
   ShieldX — App Analyzer Page
   Reviews installed apps: origin, permissions, and management.
   ═══════════════════════════════════════════════════════════════ */

import { icons, permissionIcon } from '../components/icons.js';
import { ScannerService } from '../services/scanner-service.js';
import { EngineService, esc, signalLabel } from '../services/engine-service.js';

export function renderScanner() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-scanner';

  page.innerHTML = `
    <div class="scanner-header">
      <h1 style="display:flex;align-items:center;justify-content:flex-start;gap:10px;"><span style="display:inline-flex;width:28px;height:28px;color:var(--brand)">${icons.scan}</span> Analizador de apps</h1>
      <p>Revisa las apps instaladas en tu dispositivo</p>
    </div>

    <div class="scan-visual" id="scan-visual">
      <div class="scan-shield">
        <div class="scan-shield-rings"></div>
        ${icons.scan}
      </div>
    </div>

    <div id="scan-btn-area">
      <button class="btn btn-primary btn-full" id="btn-full-scan" style="height:56px;font-size:15px;">
        <span style="display:inline-flex;width:22px;height:22px;">${icons.scan}</span>
        Analizar Apps
      </button>
    </div>

    <div class="scan-progress-area" id="scan-progress-area">
      <div class="scan-status-text text-cyan" id="scan-status" role="status">Iniciando análisis...</div>
      <div class="scan-app-name" id="scan-app-name">Preparando...</div>
      <div style="margin-top:16px;">
        <div class="progress-bar progress-cyan">
          <div class="progress-fill" id="scan-progress-bar" style="width:0%"></div>
        </div>
      </div>
      <div class="scan-stats" id="scan-stats">
        <div class="scan-stat">
          <div class="scan-stat-value text-green" id="stat-verified">0</div>
          <div class="scan-stat-label">Verificadas</div>
        </div>
        <div class="scan-stat">
          <div class="scan-stat-value text-cyan" id="stat-sideloaded">0</div>
          <div class="scan-stat-label">Externas</div>
        </div>
        <div class="scan-stat">
          <div class="scan-stat-value text-red" id="stat-review">0</div>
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
  const statVerified = page.querySelector('#stat-verified');
  const statSideloaded = page.querySelector('#stat-sideloaded');
  const statReview = page.querySelector('#stat-review');
  const resultsSection = page.querySelector('#results-section');

  visual.classList.add('scanning');
  btnArea.style.display = 'none';
  progressArea.classList.add('visible');

  try {
    const result = await ScannerService.runFullScan((percent, appName) => {
      progressBar.style.width = `${percent}%`;
      statusEl.textContent = `Analizando... ${percent}%`;
      appNameEl.textContent = appName;
    });

    visual.classList.remove('scanning');

    // Final stats
    statVerified.textContent = result.verified;
    statSideloaded.textContent = result.sideloaded;
    statReview.textContent = result.threatList.length + result.review;

    progressBar.style.width = '100%';

    if (result.noNative) {
      statusEl.textContent = 'Ejecuta en tu Android';
      statusEl.className = 'scan-status-text text-amber';
      appNameEl.textContent = 'El análisis requiere la app instalada en el dispositivo';
    } else {
      statusEl.textContent = 'Análisis Completado';
      statusEl.className = 'scan-status-text text-green';
      const found = result.threatList.length + result.review;
      if (found > 0) {
        statusEl.textContent = result.threatList.length ? 'Amenazas encontradas' : 'Revisa estas apps';
        statusEl.className = `scan-status-text ${result.threatList.length ? 'text-red' : 'text-amber'}`;
      }
      appNameEl.textContent = `${result.totalApps} apps analizadas`;
    }

    // Show results
    resultsSection.classList.add('visible');
    resultsSection.innerHTML = renderResults(result);

    wireThreatActions(resultsSection, result);

    // Wire up "Revisar" buttons for review items (opens app settings)
    resultsSection.querySelectorAll('.btn-review-app').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const pkg = btn.dataset.pkg;
        await ScannerService.openAppSettings(pkg);
      });
    });

    // Wire up "Desinstalar" buttons — triggers REAL Android uninstall dialog
    resultsSection.querySelectorAll('.btn-uninstall-app').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const pkg = btn.dataset.pkg;
        btn.textContent = 'Abriendo...';
        btn.disabled = true;

        const success = await ScannerService.uninstallApp(pkg);
        if (success) {
          const item = btn.closest('.app-item, .threat-card');
          item.style.transition = 'all 0.3s ease';
          item.style.opacity = '0.4';
          btn.textContent = 'Desinstalando...';
          // Note: Android shows its own uninstall dialog — user must confirm
        } else {
          btn.textContent = 'Error';
          setTimeout(() => { btn.textContent = 'Desinstalar'; btn.disabled = false; }, 2000);
        }
      });
    });

    // Wire up export buttons
    const btnTxt = resultsSection.querySelector('#btn-export-txt');
    const btnCsv = resultsSection.querySelector('#btn-export-csv');
    if (btnTxt) {
      btnTxt.addEventListener('click', async () => {
        btnTxt.textContent = 'Generando...';
        const data = await ScannerService.exportAppList('txt');
        if (data) {
          await ScannerService.shareText(data.text, 'Exportar apps - ShieldX');
          btnTxt.textContent = 'Compartido';
        } else {
          btnTxt.textContent = 'Error';
        }
        setTimeout(() => { btnTxt.textContent = 'Exportar TXT'; }, 3000);
      });
    }
    if (btnCsv) {
      btnCsv.addEventListener('click', async () => {
        btnCsv.textContent = 'Generando...';
        const data = await ScannerService.exportAppList('csv');
        if (data) {
          await ScannerService.shareText(data.text, 'Exportar apps CSV - ShieldX');
          btnCsv.textContent = 'Compartido';
        } else {
          btnCsv.textContent = 'Error';
        }
        setTimeout(() => { btnCsv.textContent = 'Exportar CSV'; }, 3000);
      });
    }

  } catch (e) {
    visual.classList.remove('scanning');
    statusEl.textContent = 'Error en el análisis';
    statusEl.className = 'scan-status-text text-red';
    statusEl.setAttribute('role', 'alert');
    appNameEl.textContent = e.message;
  }
}

function renderResults(result) {
  let html = '';

  // Permission changes (NEW FEATURE)
  if (result.permissionChanges && result.permissionChanges.length > 0) {
    html += `<div class="section-header"><h2 class="section-title text-amber" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.warning}</span> Cambios de Permisos</h2></div>`;
    html += `<p style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;">Estas apps solicitaron permisos <strong>nuevos</strong> desde el último análisis.</p>`;
    result.permissionChanges.forEach(change => {
      html += `
        <div class="app-item needs-review">
          <div class="app-icon" style="background:var(--neon-amber-dim);"><span style="display:inline-flex;width:18px;height:18px;color:var(--neon-amber);">${icons.warning}</span></div>
          <div class="app-info">
            <div class="app-name">${esc(change.appName)}</div>
            <div class="app-pkg">${esc(change.pkg)}</div>
            <div style="margin-top:6px;">
              ${change.newPerms.map(p => `
                <span class="permission-chip" style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;background:var(--neon-amber-dim);border-radius:var(--radius-full);font-size:12px;font-weight:600;color:var(--neon-amber);margin:2px;">
                  ${permissionIcon(p.icon, 14)} ${p.name} <span>Nuevo</span>
                </span>
              `).join('')}
            </div>
          </div>
          <div>
            <button class="btn btn-outline btn-sm btn-review-app" data-pkg="${esc(change.pkg)}" style="padding:6px 12px;font-size:12px;">Revisar</button>
          </div>
        </div>
      `;
    });
  }

  // Amenazas (malware conocido o riesgo alto)
  if (result.threatList.length > 0) {
    html += `<div class="section-header" style="margin-top:24px;"><h2 class="section-title text-red" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.warning}</span> Amenazas</h2></div>`;
    html += `<p style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;">Elimínalas cuanto antes. Si tienen permisos de administrador o accesibilidad, quítalos primero o no podrás desinstalarlas.</p>`;
    html += result.threatList.map(renderThreatCard).join('');
  }

  // Apps sospechosas
  if (result.reviewList.length > 0) {
    html += `<div class="section-header" style="margin-top:24px;"><h2 class="section-title text-amber" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.warning}</span> Apps por Revisar</h2></div>`;
    html += `<p style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;">Tienen rasgos de riesgo. Si no las reconoces o no las usas, desinstálalas.</p>`;
    html += result.reviewList.map(renderThreatCard).join('');
  }

  if (result.threatList.length === 0 && result.reviewList.length === 0 && result.totalApps > 0) {
    html += `<div class="card" style="margin-top:24px;text-align:center;padding:24px;">
      <div style="width:44px;height:44px;margin:0 auto 10px;color:var(--neon-green);">${icons.check}</div>
      <div class="font-bold">No se han encontrado amenazas</div>
      <div class="text-sm text-muted" style="margin-top:4px;">Firmas, IA local y accesos especiales revisados</div>
    </div>`;
  }

  // Sideloaded apps (informational)
  if (result.sideloadedList.length > 0) {
    html += `<div class="section-header" style="margin-top:24px;"><h2 class="section-title text-cyan" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.download}</span> Apps Externas</h2></div>`;
    html += `<p style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;">Estas apps no fueron instaladas desde Google Play Store.</p>`;
    result.sideloadedList.forEach(app => {
      html += `
        <div class="app-item sideloaded">
          <div class="app-icon" style="background:var(--neon-cyan-dim);"><span style="display:inline-flex;width:18px;height:18px;color:var(--neon-cyan);">${icons.app}</span></div>
          <div class="app-info">
            <div class="app-name">${esc(app.name)}</div>
            <div class="app-pkg">${esc(app.pkg)}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <button class="btn btn-outline btn-sm btn-review-app" data-pkg="${esc(app.pkg)}" style="padding:6px 12px;font-size:12px;">Ver info</button>
          </div>
        </div>
      `;
    });
  }

  // Permission report
  if (result.permissionReport.length > 0) {
    html += `<div style="margin-top:24px;"><div class="section-header"><h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.lock}</span> Permisos</h2></div>`;
    result.permissionReport
      .sort((a, b) => b.apps.length - a.apps.length)
      .forEach(perm => {
        const riskColor = perm.risk === 'critical' ? 'var(--neon-red)'
          : perm.risk === 'high' ? 'var(--neon-amber)'
          : 'var(--text-secondary)';
        html += `
          <div class="perm-item">
            <div class="perm-icon">${permissionIcon(perm.icon, 22)}</div>
            <div class="perm-info">
              <div class="perm-name">${perm.name}</div>
              <div class="perm-apps">${esc(perm.apps.slice(0, 3).join(', '))}${perm.apps.length > 3 ? ` +${perm.apps.length - 3} más` : ''}</div>
            </div>
            <div class="perm-count" style="color:${riskColor};">${perm.apps.length}</div>
          </div>
        `;
      });
    html += `</div>`;
  }

  // Export button (NEW FEATURE)
  html += `
    <div style="margin-top:24px;display:flex;gap:10px;">
      <button class="btn btn-outline btn-full" id="btn-export-txt" style="height:48px;font-size:13px;flex:1;">
        Exportar TXT
      </button>
      <button class="btn btn-outline btn-full" id="btn-export-csv" style="height:48px;font-size:13px;flex:1;">
        Exportar CSV
      </button>
    </div>
  `;

  // Disclaimer
  html += `
    <div class="info-disclaimer">
      Análisis local: firmas de malware y stalkerware conocidos, clasificador de IA sobre el código de cada app,
      accesos especiales activos (accesibilidad, administrador, notificaciones) y heurísticas de suplantación.
      Nada sale de tu dispositivo.
      ${result.engine ? `<br><span>Modelo ${esc(result.engine.modelVersion)} · Base ${esc(result.engine.dbVersion)}</span>` : ''}
    </div>
  `;

  html += `<div class="scan-duration">Duración: ${(result.scanDuration / 1000).toFixed(1)}s · ${new Date().toLocaleString('es-ES')}</div>`;
  return html;
}

const VERDICT_LABEL = {
  malware: { text: 'Malware', color: 'var(--neon-red)', bg: 'var(--neon-red-dim)' },
  dangerous: { text: 'Peligrosa', color: 'var(--neon-red)', bg: 'var(--neon-red-dim)' },
  suspicious: { text: 'Sospechosa', color: 'var(--neon-amber)', bg: 'var(--neon-amber-dim)' },
};

function renderThreatCard(app) {
  const v = VERDICT_LABEL[app.verdict] || VERDICT_LABEL.suspicious;
  const label = app.threat ? `${v.text}: ${app.threat.family}` : `${v.text} · riesgo ${app.riskScore}`;
  const reasons = (app.reasons || []).filter(r => r.points > 0 || r.code.startsWith('threat'));
  const signals = app.ml?.malicious ? (app.ml.signals || []).slice(0, 5) : [];
  const pkg = esc(app.pkg);
  const needsUnlock = app.access?.deviceAdmin || app.access?.accessibility;
  return `
    <div class="threat-card verdict-${esc(app.verdict)}" data-pkg="${pkg}">
      <div class="threat-head">
        <div class="app-icon" style="background:${v.bg};"><span style="display:inline-flex;width:20px;height:20px;color:${v.color};">${icons.warning}</span></div>
        <div class="app-info">
          <div class="app-name">${esc(app.name)}</div>
          <div class="app-pkg">${pkg}</div>
          <span class="threat-badge" style="background:${v.bg};color:${v.color};">${esc(label)}</span>
        </div>
      </div>
      ${reasons.length ? `<ul class="threat-reasons">${reasons.map(r => `<li>${esc(r.text)}</li>`).join('')}</ul>` : ''}
      ${signals.length ? `<div class="threat-chips">${signals.map(s => `<span class="threat-chip">${esc(signalLabel(s))}</span>`).join('')}</div>` : ''}
      <div class="threat-actions">
        ${app.access?.deviceAdmin ? `<button class="btn btn-outline btn-access" data-screen="deviceAdmin" data-pkg="${pkg}">1 · Quitar administrador</button>` : ''}
        ${app.access?.accessibility ? `<button class="btn btn-outline btn-access" data-screen="accessibility" data-pkg="${pkg}">${app.access?.deviceAdmin ? '2' : '1'} · Quitar accesibilidad</button>` : ''}
        <button class="btn btn-danger btn-uninstall-app" data-pkg="${pkg}">${needsUnlock ? 'Después · ' : ''}Desinstalar</button>
        <button class="btn btn-outline btn-ai-explain" data-pkg="${pkg}">Explicar con IA</button>
        <button class="btn btn-outline btn-review-app" data-pkg="${pkg}">Ajustes</button>
      </div>
      ${app.verdict === 'malware' ? `<div class="threat-hint">¿No se deja desinstalar? Reinicia en modo seguro (mantén pulsado «Apagar» → «Reiniciar en modo seguro»), desinstálala y reinicia normal.</div>` : ''}
      <div class="ai-box" data-ai="${pkg}"></div>
    </div>`;
}

function wireThreatActions(section, result) {
  const byPkg = new Map([...result.threatList, ...result.reviewList].map(a => [a.pkg, a]));

  section.querySelectorAll('.btn-access').forEach(btn => {
    btn.addEventListener('click', () => EngineService.openSystemScreen(btn.dataset.screen, btn.dataset.pkg));
  });

  section.querySelectorAll('.btn-ai-explain').forEach(btn => {
    btn.addEventListener('click', async () => {
      const app = byPkg.get(btn.dataset.pkg);
      const box = section.querySelector(`.ai-box[data-ai="${CSS.escape(btn.dataset.pkg)}"]`);
      box.classList.add('visible');
      const status = await EngineService.getProtectionStatus().catch(() => ({}));
      if (!status.llmReady) {
        box.innerHTML = `Para explicaciones con IA descarga un modelo en <strong>Protección → Asistente IA</strong>. Todo se ejecuta en tu móvil.`;
        return;
      }
      btn.disabled = true;
      box.textContent = 'Pensando…';
      try {
        await EngineService.llmGenerate({ kind: 'app', app }, text => { box.textContent = text || 'Pensando…'; });
      } catch (e) {
        box.textContent = `No se pudo generar la explicación: ${e.message}`;
      } finally {
        btn.disabled = false;
      }
    });
  });
}
