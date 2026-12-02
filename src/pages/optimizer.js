/* ═══════════════════════════════════════════════════════════════
   ShieldX — Optimizer Page (uses REAL data from native plugin)
   ═══════════════════════════════════════════════════════════════ */

import { icons } from '../components/icons.js';
import { esc } from '../services/engine-service.js';
import { OptimizerService } from '../services/optimizer-service.js';
import { registerPlugin } from '@capacitor/core';

const ShieldXNative = registerPlugin('ShieldXNative');

export function renderOptimizer() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-optimizer';

  page.innerHTML = `
    <div class="optimizer-header">
      <h1 style="display:flex;align-items:center;justify-content:flex-start;gap:10px;"><span style="display:inline-flex;width:28px;height:28px;color:var(--brand)">${icons.rocket}</span> Optimización</h1>
      <p>Rendimiento, batería y velocidad de tu dispositivo</p>
    </div>

    <div id="optimizer-loading" class="loading-placeholder" role="status">
      <div class="loading-spinner"></div>
      <p>Obteniendo información del dispositivo...</p>
    </div>

    <div class="battery-visual" id="battery-visual" style="display:none;">
      <div class="battery-icon-container">
        <div class="battery-tip"></div>
        <div class="battery-body">
          <div class="battery-fill" id="battery-fill" style="height:0%;"></div>
        </div>
      </div>
      <div class="battery-percent" id="battery-percent">--%</div>
      <div class="battery-status" id="battery-status">Cargando...</div>
      <div class="device-info" id="device-info"></div>
    </div>

    <div id="stats-section" style="display:none;"></div>
    <div id="actions-section" style="display:none;"></div>
    <div id="bloatware-section" style="display:none;"></div>
    <div id="battery-details" style="display:none;"></div>
    <div id="speed-section" style="display:none;"></div>
    <div id="tips-section" style="display:none;"></div>
  `;

  requestAnimationFrame(() => loadOptimizerData(page));
  return page;
}

async function loadOptimizerData(page) {
  const loading = page.querySelector('#optimizer-loading');

  try {
    // Load ALL real data in parallel
    const [battery, ram, storage, sysInfo] = await Promise.all([
      OptimizerService.getBatteryInfo(),
      OptimizerService.getRAMInfo(),
      OptimizerService.getStorageInfo(),
      OptimizerService.getSystemInfo(),
    ]);

    loading.style.display = 'none';

    // ── Battery Visual ──
    const batteryVisual = page.querySelector('#battery-visual');
    batteryVisual.style.display = 'flex';
    const fill = page.querySelector('#battery-fill');
    const percentEl = page.querySelector('#battery-percent');
    const statusEl = page.querySelector('#battery-status');
    const deviceInfoEl = page.querySelector('#device-info');

    const batteryColor = battery.level > 50 ? 'var(--neon-green)' : battery.level > 20 ? 'var(--neon-amber)' : 'var(--neon-red)';
    requestAnimationFrame(() => {
      fill.style.height = `${battery.level}%`;
      fill.style.background = batteryColor;
    });
    percentEl.textContent = `${battery.level}%`;
    percentEl.style.color = batteryColor;
    statusEl.textContent = battery.isCharging ? 'Cargando' : 'En uso';
    deviceInfoEl.textContent = `${sysInfo.manufacturer} ${sysInfo.model} · Android ${sysInfo.osVersion}`;

    // ── System Stats ──
    const statsSection = page.querySelector('#stats-section');
    statsSection.style.display = 'block';

    const ramColor = ram.percent > 80 ? 'var(--neon-red)' : ram.percent > 60 ? 'var(--neon-amber)' : 'var(--neon-green)';
    const storageColor = storage.percent > 80 ? 'var(--neon-red)' : storage.percent > 60 ? 'var(--neon-amber)' : 'var(--neon-green)';

    statsSection.innerHTML = `
      <div class="section-header"><h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.barChart}</span> Estado del Sistema</h2></div>

      <div class="gauge-row">
        <div class="gauge-icon" style="background:var(--bg-surface-2);color:${ramColor};display:flex;align-items:center;justify-content:center;">
          <span style="display:inline-flex;width:22px;height:22px">${icons.cpu}</span>
        </div>
        <div class="gauge-info">
          <div class="gauge-label">Memoria RAM</div>
          <div class="gauge-detail">${ram.formatted.used} / ${ram.formatted.total}</div>
          <div class="gauge-bar">
            <div class="progress-bar" style="height:4px;">
              <div class="progress-fill" style="width:${ram.percent}%;background:${ramColor};"></div>
            </div>
          </div>
        </div>
        <div class="gauge-value" style="color:${ramColor};">${ram.percent}%</div>
      </div>

      <div class="gauge-row">
        <div class="gauge-icon" style="background:var(--bg-surface-2);color:${storageColor};display:flex;align-items:center;justify-content:center;">
          <span style="display:inline-flex;width:22px;height:22px">${icons.storage}</span>
        </div>
        <div class="gauge-info">
          <div class="gauge-label">Almacenamiento</div>
          <div class="gauge-detail">${storage.formatted.used} / ${storage.formatted.total}</div>
          <div class="gauge-bar">
            <div class="progress-bar" style="height:4px;">
              <div class="progress-fill" style="width:${storage.percent}%;background:${storageColor};"></div>
            </div>
          </div>
        </div>
        <div class="gauge-value" style="color:${storageColor};">${storage.percent}%</div>
      </div>

      <div class="gauge-row">
        <div class="gauge-icon" style="background:var(--neon-cyan-dim);color:var(--neon-cyan);display:flex;align-items:center;justify-content:center;">
          <span style="display:inline-flex;width:22px;height:22px">${icons.phone}</span>
        </div>
        <div class="gauge-info">
          <div class="gauge-label">Dispositivo</div>
          <div class="gauge-detail">${esc(sysInfo.manufacturer)} ${esc(sysInfo.model)} · ${esc(sysInfo.os)} ${esc(sysInfo.osVersion)}</div>
        </div>
        <div class="gauge-value" style="color:var(--neon-cyan);">${sysInfo.platform === 'android' ? 'Nativo' : 'Web'}</div>
      </div>
    `;

    // ── Real Optimization Actions ──
    const actionsSection = page.querySelector('#actions-section');
    actionsSection.style.display = 'block';
    actionsSection.innerHTML = `
      <div class="section-header" style="margin-bottom:12px;">
        <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.rocket}</span> Optimizar</h2>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn btn-primary" id="btn-kill-bg" style="flex:1;min-width:140px;height:52px;font-size:13px;display:flex;align-items:center;justify-content:center;gap:8px;">
          <span style="display:inline-flex;width:18px;height:18px">${icons.cpu}</span> Liberar RAM
        </button>
        <button class="btn btn-outline" id="btn-battery-saver" style="flex:1;min-width:140px;height:52px;font-size:13px;display:flex;align-items:center;justify-content:center;gap:8px;">
          <span style="display:inline-flex;width:18px;height:18px">${icons.battery}</span> Ahorro Batería
        </button>
      </div>
      <div id="optimize-result" style="display:none;margin-top:12px;padding:16px;background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:var(--radius-md);text-align:center;"></div>
    `;

    page.querySelector('#btn-kill-bg').addEventListener('click', async () => {
      const btn = page.querySelector('#btn-kill-bg');
      const resultEl = page.querySelector('#optimize-result');
      btn.disabled = true;
      btn.textContent = 'Optimizando...';

      try {
        // Get RAM before
        const ramBefore = await OptimizerService.getRAMInfo();
        // Kill background processes
        const killResult = await ShieldXNative.killBackgroundProcesses();
        // Get RAM after
        const ramAfter = await OptimizerService.getRAMInfo();
        const freedMB = Math.max(0, ramAfter.free - ramBefore.free);

        resultEl.style.display = 'block';
        resultEl.innerHTML = `
          <div style="font-size:20px;margin-bottom:8px;color:var(--neon-green);display:inline-flex;width:28px;height:28px;">${icons.checkCircle}</div>
          <div style="font-family:var(--font-display);font-size:20px;font-weight:800;color:var(--neon-green);">
            ${freedMB > 0 ? `${freedMB} MB liberados` : 'RAM ya optimizada'}
          </div>
          <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">
            ${killResult.killed} procesos detenidos · RAM libre: ${ramAfter.formatted.free}
          </div>
        `;

        // Update the RAM gauge
        const ramRow = statsSection.querySelector('.gauge-row');
        if (ramRow) {
          const detail = ramRow.querySelector('.gauge-detail');
          const bar = ramRow.querySelector('.progress-fill');
          const val = ramRow.querySelector('.gauge-value');
          if (detail) detail.textContent = `${ramAfter.formatted.used} / ${ramAfter.formatted.total}`;
          if (bar) bar.style.width = `${ramAfter.percent}%`;
          if (val) val.textContent = `${ramAfter.percent}%`;
        }
      } catch (e) {
        resultEl.style.display = 'block';
        resultEl.innerHTML = `<div style="color:var(--text-muted);">Ejecuta en Android para optimizar RAM</div>`;
      }

      btn.textContent = 'Liberar RAM';
      btn.disabled = false;
    });

    page.querySelector('#btn-battery-saver').addEventListener('click', async () => {
      try {
        await ShieldXNative.openBatterySaver();
      } catch {
        alert('Abre Ajustes > Batería > Ahorro de batería manualmente');
      }
    });

    // ── Bloatware Detection ──
    const bloatSection = page.querySelector('#bloatware-section');
    try {
      const bloatResult = await ShieldXNative.getBloatwareApps();
      if (bloatResult.count > 0) {
        bloatSection.style.display = 'block';
        bloatSection.innerHTML = `
          <div class="section-header" style="margin-bottom:12px;">
            <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.trash}</span> Apps preinstaladas (${bloatResult.count})</h2>
          </div>
          <p style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;">
            Apps preinstaladas que consumen batería y RAM. Pulsa "Desactivar" para abrirlas en Ajustes.
          </p>
          ${bloatResult.apps.map(app => `
            <div class="gauge-row" style="padding:12px 14px;">
              <div class="gauge-icon" style="background:var(--neon-amber-dim);color:var(--neon-amber);display:flex;align-items:center;justify-content:center;">
                <span style="display:inline-flex;width:20px;height:20px">${icons.app}</span>
              </div>
              <div class="gauge-info">
                <div class="gauge-label">${esc(app.appName)}</div>
                <div class="gauge-detail">${esc(app.packageName)}</div>
              </div>
              <button class="btn btn-outline btn-sm bloat-disable-btn" data-pkg="${esc(app.packageName)}"
                style="padding:6px 12px;font-size:12px;${!app.enabled ? 'opacity:0.5;' : ''}">
                ${app.enabled ? 'Desactivar' : 'Ya desactivada'}
              </button>
            </div>
          `).join('')}
        `;

        bloatSection.querySelectorAll('.bloat-disable-btn').forEach(btn => {
          btn.addEventListener('click', async () => {
            const pkg = btn.dataset.pkg;
            try {
              await ShieldXNative.openAppSettings({ packageName: pkg });
            } catch {}
          });
        });
      }
    } catch {}

    // ── Battery Details ──
    const batteryDetails = page.querySelector('#battery-details');
    batteryDetails.style.display = 'block';
    batteryDetails.innerHTML = `
      <div class="section-header" style="margin-bottom:12px;">
        <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.battery}</span> Detalles de Batería</h2>
      </div>
      <div class="battery-detail-grid">
        <div class="bd-item">
          <div class="bd-label">Temperatura</div>
          <div class="bd-value" style="color:${battery.temperature > 35 ? 'var(--neon-red)' : 'var(--neon-green)'};">${battery.temperature}°C</div>
        </div>
        <div class="bd-item">
          <div class="bd-label">Voltaje</div>
          <div class="bd-value">${battery.voltage}V</div>
        </div>
        <div class="bd-item">
          <div class="bd-label">Salud</div>
          <div class="bd-value text-green">${battery.health}</div>
        </div>
        <div class="bd-item">
          <div class="bd-label">Ciclos</div>
          <div class="bd-value">${battery.cycles}</div>
        </div>
        <div class="bd-item">
          <div class="bd-label">RAM Libre</div>
          <div class="bd-value" style="font-size:16px;">${ram.formatted.free}</div>
        </div>
        <div class="bd-item">
          <div class="bd-label">Espacio Libre</div>
          <div class="bd-value" style="font-size:16px;">${storage.formatted.free}</div>
        </div>
      </div>
    `;

    // ── Speed Test ──
    const speedSection = page.querySelector('#speed-section');
    speedSection.style.display = 'block';
    speedSection.innerHTML = `
      <div class="section-header" style="margin-bottom:12px;">
        <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.speedometer}</span> Test de Velocidad</h2>
      </div>
      <div class="speed-card">
        <button class="btn btn-primary" id="btn-speed-test" style="min-width:200px;">
          <span style="display:inline-flex;width:20px;height:20px;">${icons.activity}</span>
          Iniciar Test
        </button>
        <div class="speed-progress-area" id="speed-progress">
          <div class="speed-status text-cyan" id="speed-status">Midiendo...</div>
          <div class="progress-bar progress-cyan" style="margin-top:8px;">
            <div class="progress-fill" id="speed-bar" style="width:0%;"></div>
          </div>
        </div>
        <div class="speed-result" id="speed-result"></div>
      </div>
    `;
    page.querySelector('#btn-speed-test').addEventListener('click', () => runSpeedTest(page));

    // ── Optimization Tips ──
    const tips = await OptimizerService.getOptimizationTips();
    const tipsSection = page.querySelector('#tips-section');
    tipsSection.style.display = 'block';
    const priorityColors = { critical: 'var(--neon-red)', warning: 'var(--neon-amber)', info: 'var(--neon-cyan)' };
    const priorityLabels = { critical: 'Urgente', warning: 'Media', info: 'Info' };
    const tipIconMap = {
      critical: `<span style="display:inline-flex;width:22px;height:22px;color:var(--neon-red)">${icons.warning}</span>`,
      warning:  `<span style="display:inline-flex;width:22px;height:22px;color:var(--neon-amber)">${icons.warning}</span>`,
      info:     `<span style="display:inline-flex;width:22px;height:22px;color:var(--neon-cyan)">${icons.info}</span>`,
    };
    tipsSection.innerHTML = `
      <div class="section-header" style="margin-bottom:12px;">
        <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.info}</span> Consejos</h2>
      </div>
      ${tips.map(tip => `
        <div class="tip-item">
          <div class="tip-icon" style="display:flex;align-items:center;justify-content:center;">${tipIconMap[tip.priority] || tipIconMap.info}</div>
          <div class="tip-content">
            <div class="tip-title">${tip.title}</div>
            <div class="tip-desc">${tip.desc}</div>
          </div>
          <span class="badge" style="background:var(--bg-surface-2);color:${priorityColors[tip.priority] || 'var(--neon-cyan)'};">
            ${priorityLabels[tip.priority] || 'Info'}
          </span>
        </div>
      `).join('')}
    `;

  } catch (e) {
    loading.innerHTML = `
      <div style="color:var(--neon-red);display:inline-flex;width:40px;height:40px;">${icons.warning}</div>
      <p style="margin-top:12px;">Error al obtener datos</p>
      <p style="font-size:12px;color:var(--text-muted);margin-top:4px;">${esc(e.message)}</p>
    `;
  }
}

async function runSpeedTest(page) {
  const btn = page.querySelector('#btn-speed-test');
  const progress = page.querySelector('#speed-progress');
  const bar = page.querySelector('#speed-bar');
  const statusEl = page.querySelector('#speed-status');
  const resultEl = page.querySelector('#speed-result');

  btn.style.display = 'none';
  progress.classList.add('visible');

  const result = await OptimizerService.runSpeedTest((percent, label) => {
    bar.style.width = `${percent}%`;
    statusEl.textContent = label;
  });

  progress.classList.remove('visible');
  resultEl.classList.add('visible');

  const qualityColor = result.quality === 'Excelente' ? 'var(--neon-green)'
    : result.quality === 'Buena' ? 'var(--neon-cyan)'
    : result.quality === 'Regular' ? 'var(--neon-amber)' : 'var(--neon-red)';

  resultEl.innerHTML = `
    <div style="font-size:14px;font-weight:700;color:${qualityColor};margin-bottom:12px;">${result.quality}</div>
    <div class="speed-grid">
      <div class="speed-stat">
        <div class="speed-stat-value text-cyan">${result.download}</div>
        <div class="speed-stat-unit">Mbps</div>
        <div class="speed-stat-label">↓ Descarga</div>
      </div>
      <div class="speed-stat">
        <div class="speed-stat-value text-violet">${result.upload}</div>
        <div class="speed-stat-unit">Mbps</div>
        <div class="speed-stat-label">↑ Subida</div>
      </div>
      <div class="speed-stat">
        <div class="speed-stat-value text-green">${result.ping}</div>
        <div class="speed-stat-unit">ms</div>
        <div class="speed-stat-label">Ping</div>
      </div>
    </div>
    <button class="btn btn-outline btn-sm" id="btn-retest" style="margin-top:16px;">Repetir Test</button>
  `;

  page.querySelector('#btn-retest').addEventListener('click', () => {
    resultEl.classList.remove('visible');
    btn.style.display = 'inline-flex';
  });
}
