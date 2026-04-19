/* ═══════════════════════════════════════════════════════════════
   ShieldX — File Cleaner Page (HONEST version)
   Shows real storage, only cleans what it actually can
   ═══════════════════════════════════════════════════════════════ */

import { icons } from '../components/icons.js';
import { CleanerService } from '../services/cleaner-service.js';

export function renderCleaner() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-cleaner';

  page.innerHTML = `
    <style>
      .cleaner-header { text-align: center; margin-bottom: 24px; }
      .cleaner-header h1 { font-family: var(--font-display); font-size: 24px; font-weight: 800; }
      .cleaner-header p { color: var(--text-secondary); font-size: 13px; margin-top: 4px; }
      .storage-overview { display: flex; flex-direction: column; align-items: center; margin: 24px 0; }
      .storage-donut { position: relative; width: 180px; height: 180px; }
      .storage-donut-center { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; }
      .storage-donut-center .value { font-family: var(--font-display); font-size: 28px; font-weight: 800; }
      .storage-donut-center .label { font-size: 11px; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.5px; }
      .storage-bar-section { margin-top: 16px; width: 100%; }
      .storage-bar-label { display: flex; justify-content: space-between; font-size: 12px; color: var(--text-secondary); margin-bottom: 6px; }
      .analyze-progress { display: none; margin-top: 20px; }
      .analyze-progress.visible { display: block; }
      .analyze-status { font-family: var(--font-display); font-size: 16px; font-weight: 700; text-align: center; }
      .analyze-detail { font-size: 13px; color: var(--text-secondary); text-align: center; margin-top: 4px; }
      .category-list { margin-top: 24px; display: none; }
      .category-list.visible { display: block; }
      .category-item { display: flex; align-items: center; gap: 14px; padding: 16px; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); margin-bottom: 10px; }
      .category-icon { font-size: 24px; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; border-radius: var(--radius-md); flex-shrink: 0; }
      .category-info { flex: 1; min-width: 0; }
      .category-name { font-weight: 700; font-size: 14px; }
      .category-detail { font-size: 12px; color: var(--text-secondary); margin-top: 2px; }
      .category-bar { width: 100%; height: 4px; background: var(--bg-surface-2); border-radius: 2px; margin-top: 8px; overflow: hidden; }
      .category-bar-fill { height: 100%; border-radius: 2px; transition: width 0.8s ease; }
      .category-size { text-align: right; flex-shrink: 0; }
      .category-size .total { font-family: var(--font-display); font-weight: 700; font-size: 14px; }
      .clean-summary { display: none; margin-top: 24px; padding: 24px; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-lg); text-align: center; }
      .clean-summary.visible { display: block; }
      .clean-summary .freed { font-family: var(--font-display); font-size: 28px; font-weight: 800; }
      .clean-summary .freed-label { font-size: 13px; color: var(--text-secondary); margin-top: 4px; }
      .info-note { margin-top: 16px; padding: 14px 16px; background: var(--neon-cyan-dim); border-radius: var(--radius-md); font-size: 12px; color: var(--neon-cyan); line-height: 1.5; display: none; }
      .info-note.visible { display: block; }
    </style>

    <div class="cleaner-header">
      <h1>🧹 Limpieza</h1>
      <p>Analiza el almacenamiento de tu dispositivo</p>
    </div>

    <!-- Storage Overview -->
    <div class="storage-overview" id="storage-overview">
      <div class="storage-donut" id="storage-donut">
        <svg viewBox="0 0 180 180" id="donut-svg"></svg>
        <div class="storage-donut-center">
          <div class="value" id="donut-value">--</div>
          <div class="label" id="donut-label">Analizando</div>
        </div>
      </div>
    </div>

    <div id="analyze-btn-area">
      <button class="btn btn-success btn-full" id="btn-analyze" style="height:56px;font-size:15px;">
        <span style="display:inline-flex;width:22px;height:22px;">${icons.scan}</span>
        Analizar Almacenamiento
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

    <div id="clean-btn-area" style="display:none;margin-top:16px;"></div>

    <div class="clean-summary" id="clean-summary">
      <div style="font-size:40px;margin-bottom:12px;">✨</div>
      <div class="freed" id="freed-amount">0 MB</div>
      <div class="freed-label" id="freed-label">Caché de ShieldX eliminado</div>
    </div>

    <div class="info-note" id="info-note">
      ℹ️ ShieldX solo puede limpiar su propio caché. Para liberar más espacio, 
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

  statusEl.textContent = '✅ Análisis Completado';
  detailEl.textContent = `${CleanerService.formatSize(analysis.usedStorage)} de ${CleanerService.formatSize(analysis.totalStorage)} usados (${analysis.usedPercent}%)`;

  drawStorageDonut(page, analysis);

  // Show categories
  categoryList.classList.add('visible');
  const maxSize = Math.max(...analysis.categories.map(c => c.size), 1);
  categoryList.innerHTML = `
    <div class="section-header" style="margin-bottom:16px;">
      <h2 class="section-title">📊 Distribución</h2>
      <span class="text-sm text-muted">${analysis.isReal ? 'Datos reales' : 'Estimación'}</span>
    </div>
    ${analysis.categories.filter(c => c.size > 0).map(cat => {
      const barPercent = (cat.size / maxSize) * 100;
      return `
        <div class="category-item">
          <div class="category-icon" style="background:${cat.color}15;">${cat.icon}</div>
          <div class="category-info">
            <div class="category-name">${cat.name}</div>
            <div class="category-detail">${cat.cleanable > 0 ? `${CleanerService.formatSize(cat.cleanable)} limpiable` : 'No limpiable desde aquí'}</div>
            <div class="category-bar">
              <div class="category-bar-fill" style="width:${barPercent}%;background:${cat.color};"></div>
            </div>
          </div>
          <div class="category-size">
            <div class="total">${CleanerService.formatSize(cat.size)}</div>
          </div>
        </div>
      `;
    }).join('')}
  `;

  // Show clean button ONLY if there's actually something to clean
  if (analysis.cleanableSize > 0) {
    cleanBtnArea.style.display = 'block';
    cleanBtnArea.innerHTML = `
      <button class="btn btn-danger btn-full" id="btn-clean" style="height:56px;font-size:15px;">
        <span style="display:inline-flex;width:22px;height:22px;">${icons.trash}</span>
        Limpiar Caché (${CleanerService.formatSize(analysis.cleanableSize)})
      </button>
    `;
    page.querySelector('#btn-clean').addEventListener('click', () => runClean(page, analysis));
  } else {
    cleanBtnArea.style.display = 'block';
    cleanBtnArea.innerHTML = `
      <div style="text-align:center;padding:16px;color:var(--neon-green);font-weight:600;">
        ✅ No hay caché que limpiar
      </div>
    `;
  }

  // Always show the info note
  infoNote.classList.add('visible');
}

async function runClean(page, analysis) {
  const cleanBtnArea = page.querySelector('#clean-btn-area');
  const summary = page.querySelector('#clean-summary');
  const freedEl = page.querySelector('#freed-amount');
  const freedLabel = page.querySelector('#freed-label');
  const statusEl = page.querySelector('#analyze-status');
  const detailEl = page.querySelector('#analyze-detail');

  cleanBtnArea.style.display = 'none';
  statusEl.textContent = '🧹 Limpiando...';
  detailEl.textContent = 'Borrando caché de ShieldX...';

  const result = await CleanerService.cleanFiles(['cache'], (percent) => {
    detailEl.textContent = `Limpiando... ${percent}%`;
  });

  statusEl.textContent = '✨ Limpieza Completada';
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
