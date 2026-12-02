/* ═══════════════════════════════════════════════════════════════
   ShieldX — File Cleaner Page (HONEST version)
   Shows real storage, only cleans what it actually can
   ═══════════════════════════════════════════════════════════════ */

import { icons } from '../components/icons.js';
import { esc } from '../services/engine-service.js';
import { CleanerService } from '../services/cleaner-service.js';
import { StorageService } from '../services/storage-service.js';

export function renderCleaner() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-cleaner';

  page.innerHTML = `
    <div class="cleaner-header">
      <h1 style="display:flex;align-items:center;justify-content:flex-start;gap:10px;"><span style="display:inline-flex;width:28px;height:28px;color:var(--brand)">${icons.broom}</span> Limpieza</h1>
      <p>Analiza el almacenamiento de tu dispositivo</p>
    </div>

    <!-- Storage Overview -->
    <div class="storage-overview" id="storage-overview">
      <div class="storage-donut" id="storage-donut">
        <svg viewBox="0 0 180 180" id="donut-svg"></svg>
        <div class="storage-donut-center">
          <div class="value" id="donut-value">--</div>
          <div class="label" id="donut-label">Sin analizar</div>
        </div>
      </div>
    </div>

    <div id="analyze-btn-area">
      <button class="btn btn-success btn-full" id="btn-analyze" style="height:56px;font-size:15px;">
        <span style="display:inline-flex;width:22px;height:22px;">${icons.scan}</span>
        Analizar almacenamiento
      </button>
    </div>

    <div class="analyze-progress" id="analyze-progress">
      <div class="analyze-status" id="analyze-status" style="color:var(--neon-green);">Analizando...</div>
      <div class="analyze-detail" id="analyze-detail">Preparando...</div>
      <div style="margin-top:12px;">
        <div class="progress-bar progress-green">
          <div class="progress-fill" id="analyze-bar" style="width:0%"></div>
        </div>
      </div>
    </div>

    <div class="category-list" id="category-list"></div>

    <!-- Storage History Chart (NEW FEATURE) -->
    <div id="storage-history-section" style="display:none;margin-top:28px;"></div>

    <div id="clean-btn-area" style="display:none;margin-top:16px;"></div>

    <div class="clean-summary" id="clean-summary">
      <div style="width:52px;height:52px;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;color:var(--neon-green)">${icons.sparkles}</div>
      <div class="freed" id="freed-amount">0 MB</div>
      <div class="freed-label" id="freed-label">Caché de ShieldX eliminado</div>
    </div>

    <div class="info-note" id="info-note">
      ShieldX solo puede limpiar su propio caché. Para liberar más espacio,
      ve a <strong>Ajustes → Almacenamiento → Apps</strong> en tu teléfono y
      borra el caché de otras aplicaciones manualmente.
    </div>
  `;

  requestAnimationFrame(() => {
    drawInitialDonut(page);
    page.querySelector('#btn-analyze').addEventListener('click', () => runAnalysis(page));
  });

  return page;
}

function drawInitialDonut(page) {
  const svg = page.querySelector('#donut-svg');
  const r = 70, cx = 90, cy = 90;
  const c = 2 * Math.PI * r;
  svg.innerHTML = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-surface-2)" stroke-width="16"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--neon-cyan)" stroke-width="16"
      stroke-dasharray="${c}" stroke-dashoffset="${c * 0.35}" opacity="0.2"
      transform="rotate(-90 ${cx} ${cy})" stroke-linecap="round"/>
  `;
}

function drawStorageDonut(page, analysis) {
  const svg = page.querySelector('#donut-svg');
  const valueEl = page.querySelector('#donut-value');
  const labelEl = page.querySelector('#donut-label');

  const r = 70, cx = 90, cy = 90;
  const c = 2 * Math.PI * r;
  const total = analysis.totalStorage;
  const usedFrac = analysis.usedStorage / total;
  const freeFrac = 1 - usedFrac;

  const usedColor = analysis.usedPercent > 85 ? 'var(--neon-red)' : analysis.usedPercent > 70 ? 'var(--neon-amber)' : 'var(--neon-cyan)';
  const freeColor = 'var(--neon-green)';

  svg.innerHTML = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-surface-2)" stroke-width="16"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${usedColor}" stroke-width="16"
      stroke-dasharray="${c * usedFrac} ${c * freeFrac}"
      transform="rotate(-90 ${cx} ${cy})" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${freeColor}" stroke-width="16"
      stroke-dasharray="${c * freeFrac} ${c * usedFrac}"
      stroke-dashoffset="${-c * usedFrac}"
      transform="rotate(-90 ${cx} ${cy})" stroke-linecap="round" opacity="0.6"/>
  `;

  valueEl.textContent = CleanerService.formatSize(analysis.freeStorage);
  valueEl.style.color = freeColor;
  labelEl.textContent = 'Libres';
}

async function runAnalysis(page) {
  const btnArea = page.querySelector('#analyze-btn-area');
  const progress = page.querySelector('#analyze-progress');
  const progressBar = page.querySelector('#analyze-bar');
  const statusEl = page.querySelector('#analyze-status');
  const detailEl = page.querySelector('#analyze-detail');
  const categoryList = page.querySelector('#category-list');
  const cleanBtnArea = page.querySelector('#clean-btn-area');
  const infoNote = page.querySelector('#info-note');

  btnArea.style.display = 'none';
  progress.classList.add('visible');

  const analysis = await CleanerService.analyzeStorage((percent, label) => {
    progressBar.style.width = `${percent}%`;
    statusEl.textContent = `Analizando... ${percent}%`;
    detailEl.textContent = label;
  });

  statusEl.textContent = 'Análisis Completado';
  detailEl.textContent = `${CleanerService.formatSize(analysis.usedStorage)} de ${CleanerService.formatSize(analysis.totalStorage)} usados (${analysis.usedPercent}%)`;

  drawStorageDonut(page, analysis);

  // Show categories
  categoryList.classList.add('visible');
  const maxSize = Math.max(...analysis.categories.map(c => c.size), 1);
  categoryList.innerHTML = `
    <div class="section-header" style="margin-bottom:16px;">
      <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.barChart}</span> Distribución</h2>
      <span class="text-sm text-muted">${analysis.isReal ? 'Datos reales' : 'Estimación'}</span>
    </div>
    ${analysis.categories.filter(c => c.size > 0).map(cat => {
      const barPercent = (cat.size / maxSize) * 100;
      const catIconMap = { apps: icons.app, media: icons.image, system: icons.settings, apks: icons.download, cache: icons.trash, docs: icons.file };
      const catSvg = catIconMap[cat.icon] || icons.file;
      const catColor = cat.icon === 'cache' ? 'var(--warning)' : 'var(--brand)';
      return `
        <div class="category-item">
          <div class="category-icon" style="background:var(--bg-surface-2);color:${catColor};display:flex;align-items:center;justify-content:center;"><span style="display:inline-flex;width:18px;height:18px;">${catSvg}</span></div>
          <div class="category-info">
            <div class="category-name">${cat.name}</div>
            <div class="category-detail">${cat.cleanable > 0 ? `${CleanerService.formatSize(cat.cleanable)} limpiable` : 'No limpiable desde aquí'}</div>
            <div class="category-bar">
              <div class="category-bar-fill" style="width:${barPercent}%;background:${catColor};"></div>
            </div>
          </div>
          <div class="category-size">
            <div class="total">${CleanerService.formatSize(cat.size)}</div>
          </div>
        </div>
      `;
    }).join('')}
  `;

  // Show clean button if there's anything to clean
  if (analysis.cleanableSize > 0) {
    // Build APK file list for deletion
    const apkFiles = analysis.apkFiles || [];
    const apkSection = apkFiles.length > 0 ? `
      <div style="margin-bottom:12px;padding:12px;background:var(--neon-red-dim);border-radius:var(--radius-md);border:1px solid var(--neon-red);">
        <div style="font-size:12px;font-weight:700;color:var(--neon-red);margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px;">APKs en Descargas</div>
        ${apkFiles.map(apk => `
          <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border-subtle);">
            <div style="flex:1;">
              <div style="font-size:13px;font-weight:600;color:var(--text-primary);">${esc(apk.name)}</div>
              <div style="font-size:12px;color:var(--text-secondary);">${apk.sizeMB} MB</div>
            </div>
            <button class="btn btn-danger btn-sm apk-del-btn" data-path="${esc(apk.path)}" style="padding:6px 12px;font-size:12px;">Borrar</button>
          </div>
        `).join('')}
      </div>` : '';

    cleanBtnArea.style.display = 'block';
    cleanBtnArea.innerHTML = `
      ${apkSection}
      <button class="btn btn-danger btn-full" id="btn-clean" style="height:56px;font-size:15px;">
        <span style="display:inline-flex;width:22px;height:22px;">${icons.trash}</span>
        Limpiar Todo (${CleanerService.formatSize(analysis.cleanableSize)})
      </button>
    `;

    // Individual APK delete buttons
    cleanBtnArea.querySelectorAll('.apk-del-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const path = btn.dataset.path;
        btn.textContent = '...';
        btn.disabled = true;
        await CleanerService.cleanFiles([], [path], () => {});
        btn.closest('div[style*="display:flex"]').style.opacity = '0.4';
        btn.textContent = 'Borrado';
      });
    });

    page.querySelector('#btn-clean').addEventListener('click', () => runClean(page, analysis));
  } else {
    cleanBtnArea.style.display = 'block';
    cleanBtnArea.innerHTML = `
      <div style="text-align:center;padding:16px;color:var(--neon-green);font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;">
        <span style="display:inline-flex;width:20px;height:20px">${icons.checkCircle}</span> No hay archivos que limpiar
      </div>
    `;
  }

  // Always show the info note
  infoNote.classList.add('visible');

  // Save storage snapshot for history chart
  const usedGB = (analysis.usedStorage / (1024 * 1024 * 1024)).toFixed(1);
  const totalGB = (analysis.totalStorage / (1024 * 1024 * 1024)).toFixed(1);
  const freeGB = (analysis.freeStorage / (1024 * 1024 * 1024)).toFixed(1);
  StorageService.addStorageSnapshot(usedGB, totalGB, freeGB);

  // Render storage history chart
  renderStorageHistory(page);
}

function renderStorageHistory(page) {
  const section = page.querySelector('#storage-history-section');
  const history = StorageService.getStorageHistory();

  if (history.length < 2) {
    section.style.display = 'block';
    section.innerHTML = `
      <div class="section-header" style="margin-bottom:12px;">
        <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.barChart}</span> Evolución</h2>
      </div>
      <div style="text-align:center;padding:24px;color:var(--text-muted);font-size:13px;">
        El gráfico aparecerá después de 2 o más análisis.<br>
        <span style="font-size:12px;">Registros: ${history.length}/90</span>
      </div>
    `;
    return;
  }

  const W = 320, H = 140, PAD = 30;
  const usedValues = history.map(h => h.usedGB);
  const minVal = Math.max(0, Math.min(...usedValues) - 1);
  const maxVal = Math.max(...usedValues) + 1;
  const range = maxVal - minVal || 1;

  // Build SVG path
  const points = history.map((h, i) => {
    const x = PAD + (i / (history.length - 1)) * (W - PAD * 2);
    const y = H - PAD - ((h.usedGB - minVal) / range) * (H - PAD * 2);
    return { x, y };
  });

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaD = pathD + ` L ${points[points.length - 1].x.toFixed(1)} ${H - PAD} L ${points[0].x.toFixed(1)} ${H - PAD} Z`;

  // Date labels
  const firstDate = new Date(history[0].timestamp).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  const lastDate = new Date(history[history.length - 1].timestamp).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

  // GB labels
  const yLabels = [minVal, ((minVal + maxVal) / 2), maxVal].map(v => v.toFixed(0));

  section.style.display = 'block';
  section.innerHTML = `
    <div class="section-header" style="margin-bottom:12px;">
      <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.barChart}</span> Evolución de Uso</h2>
      <span class="text-sm text-muted">${history.length} registros</span>
    </div>
    <div style="background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:var(--radius-md);padding:16px;overflow:hidden;">
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;">
        <!-- Grid lines -->
        <line x1="${PAD}" y1="${PAD}" x2="${PAD}" y2="${H - PAD}" stroke="var(--border-subtle)" stroke-width="0.5"/>
        <line x1="${PAD}" y1="${H - PAD}" x2="${W - PAD}" y2="${H - PAD}" stroke="var(--border-subtle)" stroke-width="0.5"/>
        ${[0, 0.5, 1].map((f, i) => {
          const y = H - PAD - f * (H - PAD * 2);
          return `<line x1="${PAD}" y1="${y}" x2="${W - PAD}" y2="${y}" stroke="var(--border-subtle)" stroke-width="0.3" stroke-dasharray="4 4"/>
                  <text x="${PAD - 4}" y="${y + 3}" text-anchor="end" fill="var(--text-muted)" font-size="8">${yLabels[i]} GB</text>`;
        }).join('')}
        <!-- Area fill -->
        <path d="${areaD}" fill="url(#storageGrad)" opacity="0.3"/>
        <!-- Line -->
        <path d="${pathD}" fill="none" stroke="var(--neon-cyan)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Dots -->
        ${points.length <= 15 ? points.map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3" fill="var(--neon-cyan)" stroke="var(--bg-base)" stroke-width="1.5"/>`).join('') : ''}
        <!-- Last value label -->
        <text x="${points[points.length - 1].x.toFixed(1)}" y="${Math.max(PAD, points[points.length - 1].y - 8).toFixed(1)}" text-anchor="middle" fill="var(--neon-cyan)" font-size="10" font-weight="bold">${usedValues[usedValues.length - 1].toFixed(1)} GB</text>
        <!-- Date labels -->
        <text x="${PAD}" y="${H - 5}" fill="var(--text-muted)" font-size="8">${firstDate}</text>
        <text x="${W - PAD}" y="${H - 5}" text-anchor="end" fill="var(--text-muted)" font-size="8">${lastDate}</text>
        <defs>
          <linearGradient id="storageGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--neon-cyan)" stop-opacity="0.4"/>
            <stop offset="100%" stop-color="var(--neon-cyan)" stop-opacity="0"/>
          </linearGradient>
        </defs>
      </svg>
    </div>
  `;
}

async function runClean(page, analysis) {
  const cleanBtnArea = page.querySelector('#clean-btn-area');
  const summary = page.querySelector('#clean-summary');
  const freedEl = page.querySelector('#freed-amount');
  const freedLabel = page.querySelector('#freed-label');
  const statusEl = page.querySelector('#analyze-status');
  const detailEl = page.querySelector('#analyze-detail');

  cleanBtnArea.style.display = 'none';
  statusEl.textContent = 'Limpiando...';
  detailEl.textContent = 'Borrando caché de ShieldX...';

  const apkPaths = (analysis.apkFiles || []).map(f => f.path);
  const result = await CleanerService.cleanFiles(['cache'], apkPaths, (percent) => {
    detailEl.textContent = `Limpiando... ${percent}%`;
  });

  statusEl.textContent = 'Limpieza Completada';
  detailEl.textContent = '';

  summary.classList.add('visible');
  if (result.freed > 0) {
    freedEl.textContent = CleanerService.formatSize(result.freed);
    freedEl.style.color = 'var(--neon-green)';
    freedLabel.textContent = 'Espacio liberado realmente';
  } else {
    freedEl.textContent = '0 MB';
    freedEl.style.color = 'var(--text-secondary)';
    freedLabel.textContent = 'El caché ya estaba limpio';
  }
}
