/* ═══════════════════════════════════════════════════════════════
   ShieldX — Optimizer Page (uses REAL data from native plugin)
   ═══════════════════════════════════════════════════════════════ */

import { icons } from '../components/icons.js';
import { OptimizerService } from '../services/optimizer-service.js';
import { registerPlugin } from '@capacitor/core';

const ShieldXNative = registerPlugin('ShieldXNative');

export function renderOptimizer() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-optimizer';

  page.innerHTML = `
    <style>
      .optimizer-header { text-align: center; margin-bottom: 24px; }
      .optimizer-header h1 { font-family: var(--font-display); font-size: 24px; font-weight: 800; }
      .optimizer-header p { color: var(--text-secondary); font-size: 13px; margin-top: 4px; }
      .battery-visual { display: flex; flex-direction: column; align-items: center; margin: 24px 0; }
      .battery-icon-container { width: 80px; height: 120px; position: relative; display: flex; flex-direction: column; align-items: center; }
      .battery-tip { width: 24px; height: 6px; background: var(--bg-surface-2); border-radius: 3px 3px 0 0; }
      .battery-body { width: 60px; height: 100px; border: 3px solid var(--bg-surface-2); border-radius: 8px; position: relative; overflow: hidden; display: flex; align-items: flex-end; }
      .battery-fill { width: 100%; transition: height 1.5s ease, background 1s ease; border-radius: 0 0 5px 5px; }
      .battery-percent { font-family: var(--font-display); font-size: 32px; font-weight: 800; margin-top: 12px; }
      .battery-status { font-size: 13px; color: var(--text-secondary); margin-top: 4px; }
      .gauge-row { display: flex; align-items: center; gap: 14px; padding: 16px; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); margin-bottom: 10px; }
      .gauge-icon { width: 44px; height: 44px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 22px; }
      .gauge-info { flex: 1; min-width: 0; }
      .gauge-label { font-size: 13px; font-weight: 600; }
      .gauge-detail { font-size: 11px; color: var(--text-secondary); margin-top: 2px; }
      .gauge-bar { margin-top: 8px; }
      .gauge-value { font-family: var(--font-display); font-weight: 700; font-size: 16px; flex-shrink: 0; }
      .battery-detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .bd-item { padding: 14px; background: var(--bg-glass); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); }
      .bd-label { font-size: 10px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; }
      .bd-value { font-family: var(--font-display); font-size: 18px; font-weight: 700; margin-top: 4px; }
      .speed-card { padding: 24px; background: linear-gradient(135deg, #0d1117, #161b22); border: 1px solid var(--border-subtle); border-radius: var(--radius-lg); text-align: center; }
      .speed-result { display: none; margin-top: 20px; }
      .speed-result.visible { display: block; }
      .speed-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-top: 16px; }
      .speed-stat { text-align: center; }
      .speed-stat-value { font-family: var(--font-display); font-size: 28px; font-weight: 800; }
      .speed-stat-unit { font-size: 12px; color: var(--text-secondary); }
      .speed-stat-label { font-size: 11px; color: var(--text-muted); text-transform: uppercase; margin-top: 4px; }
      .speed-progress-area { display: none; margin-top: 16px; }
      .speed-progress-area.visible { display: block; }
      .speed-status { font-size: 14px; font-weight: 600; text-align: center; margin-bottom: 8px; }
      .tip-item { display: flex; align-items: flex-start; gap: 12px; padding: 16px; background: var(--bg-glass); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); margin-bottom: 10px; }
      .tip-icon { font-size: 24px; flex-shrink: 0; margin-top: 2px; }
      .tip-content { flex: 1; }
      .tip-title { font-weight: 700; font-size: 14px; }
      .tip-desc { font-size: 12px; color: var(--text-secondary); margin-top: 4px; line-height: 1.4; }
      .loading-placeholder { text-align: center; padding: 32px; color: var(--text-muted); }
      .loading-spinner { width: 32px; height: 32px; border: 3px solid var(--bg-surface-2); border-top-color: var(--neon-cyan); border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 12px; }
      @keyframes spin { to { transform: rotate(360deg); } }
      .device-info { font-size: 12px; color: var(--text-muted); text-align: center; margin-top: 4px; }
    </style>

    <div class="optimizer-header">
      <h1>⚡ Optimización</h1>
      <p>Rendimiento, batería y velocidad de tu dispositivo</p>
    </div>

    <div id="optimizer-loading" class="loading-placeholder">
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
      fill.style.background = `linear-gradient(0deg, ${batteryColor}, ${batteryColor}88)`;
    });
    percentEl.textContent = `${battery.level}%`;
    percentEl.style.color = batteryColor;
    statusEl.textContent = battery.isCharging ? '⚡ Cargando' : '🔋 En uso';
    deviceInfoEl.textContent = `${sysInfo.manufacturer} ${sysInfo.model} · Android ${sysInfo.osVersion}`;

    // ── System Stats ──
    const statsSection = page.querySelector('#stats-section');
    statsSection.style.display = 'block';

    const ramColor = ram.percent > 80 ? 'var(--neon-red)' : ram.percent > 60 ? 'var(--neon-amber)' : 'var(--neon-green)';
    const storageColor = storage.percent > 80 ? 'var(--neon-red)' : storage.percent > 60 ? 'var(--neon-amber)' : 'var(--neon-green)';

    statsSection.innerHTML = `
      <div class="section-header"><h2 class="section-title">📊 Estado del Sistema</h2></div>

      <div class="gauge-row">
        <div class="gauge-icon" style="background:${ramColor}15;">🧠</div>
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
        <div class="gauge-icon" style="background:${storageColor}15;">💾</div>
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
        <div class="gauge-icon" style="background:var(--neon-cyan-dim);">📱</div>
        <div class="gauge-info">
          <div class="gauge-label">Dispositivo</div>
          <div class="gauge-detail">${sysInfo.manufacturer} ${sysInfo.model} · ${sysInfo.os} ${sysInfo.osVersion}</div>
        </div>
        <div class="gauge-value" style="color:var(--neon-cyan);">${sysInfo.platform === 'android' ? '✓' : 'Web'}</div>
      </div>
    `;

    // ── Real Optimization Actions ──
    const actionsSection = page.querySelector('#actions-section');
    actionsSection.style.display = 'block';
    actionsSection.innerHTML = `
      <div class="section-header" style="margin-bottom:12px;">
        <h2 class="section-title">🚀 Optimizar</h2>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn btn-primary" id="btn-kill-bg" style="flex:1;min-width:140px;height:52px;font-size:13px;">
          🧠 Liberar RAM
        </button>
        <button class="btn btn-outline" id="btn-battery-saver" style="flex:1;min-width:140px;height:52px;font-size:13px;">
          🔋 Ahorro Batería
        </button>
      </div>
      <div id="optimize-result" style="display:none;margin-top:12px;padding:16px;background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:var(--radius-md);text-align:center;"></div>
    `;

    page.querySelector('#btn-kill-bg').addEventListener('click', async () => {
      const btn = page.querySelector('#btn-kill-bg');
      const resultEl = page.querySelector('#optimize-result');
      btn.disabled = true;
      btn.textContent = '⏳ Optimizando...';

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
          <div style="font-size:28px;margin-bottom:8px;">✅</div>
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

      btn.textContent = '🧠 Liberar RAM';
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
            <h2 class="section-title">🗑️ Bloatware Detectado (${bloatResult.count})</h2>
          </div>
          <p style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;">
            Apps preinstaladas que consumen batería y RAM. Pulsa "Desactivar" para abrirlas en Ajustes.
          </p>
          ${bloatResult.apps.map(app => `
            <div class="gauge-row" style="padding:12px 14px;">
              <div class="gauge-icon" style="background:var(--neon-amber-dim);font-size:18px;">📦</div>
              <div class="gauge-info">
                <div class="gauge-label">${app.appName}</div>
                <div class="gauge-detail">${app.packageName}</div>
              </div>
              <button class="btn btn-outline btn-sm bloat-disable-btn" data-pkg="${app.packageName}" 
                style="padding:6px 12px;font-size:10px;${!app.enabled ? 'opacity:0.5;' : ''}">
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
        <h2 class="section-title">🔋 Detalles de Batería</h2>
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
        <h2 class="section-title">🌐 Test de Velocidad</h2>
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
    const priorityColors = { critical: 'var(--neon-red)', warning: 'var(--neon-amber)', info: 'var(--text-muted)' };
    const priorityLabels = { critical: 'Urgente', warning: 'Media', info: 'Info' };
    tipsSection.innerHTML = `
      <div class="section-header" style="margin-bottom:12px;">
        <h2 class="section-title">💡 Consejos</h2>
      </div>
      ${tips.map(tip => `
        <div class="tip-item">
          <div class="tip-icon">${tip.icon}</div>
          <div class="tip-content">
            <div class="tip-title">${tip.title}</div>
            <div class="tip-desc">${tip.desc}</div>
          </div>
          <span class="badge" style="background:${(priorityColors[tip.priority] || 'var(--text-muted)')}22;color:${priorityColors[tip.priority] || 'var(--text-muted)'};">
            ${priorityLabels[tip.priority] || 'Info'}
          </span>
        </div>
      `).join('')}
    `;

  } catch (e) {
    loading.innerHTML = `
      <div style="color:var(--neon-red);font-size:40px;">⚠️</div>
      <p style="margin-top:12px;">Error al obtener datos</p>
      <p style="font-size:12px;color:var(--text-muted);margin-top:4px;">${e.message}</p>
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
