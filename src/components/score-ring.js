/* ═══════════════════════════════════════════════════════════════
   ShieldX — Animated Score Ring Component
   ═══════════════════════════════════════════════════════════════ */

/**
 * Creates an animated circular score indicator
 * @param {number} score - 0-100 score value
 * @param {number} size - SVG size in px
 * @param {string} color - CSS color variable
 * @returns {string} SVG HTML string
 */
export function createScoreRing(score, size = 180, color = 'auto') {
  const strokeWidth = 8;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  // Auto color based on score
  if (color === 'auto') {
    if (score >= 80) color = 'var(--neon-green)';
    else if (score >= 50) color = 'var(--neon-amber)';
    else color = 'var(--neon-red)';
  }

  const glowColor = score >= 80 
    ? 'var(--neon-green-glow)' 
    : score >= 50 
      ? 'var(--neon-amber-glow)' 
      : 'var(--neon-red-glow)';

  return `
    <div class="score-ring-wrapper" style="width:${size}px;height:${size}px;position:relative;">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="score-ring-svg">
        <defs>
          <filter id="glow-${score}">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>
        <!-- Background circle -->
        <circle
          cx="${size/2}" cy="${size/2}" r="${radius}"
          fill="none"
          stroke="var(--bg-surface-2)"
          stroke-width="${strokeWidth}"
        />
        <!-- Score arc -->
        <circle
          cx="${size/2}" cy="${size/2}" r="${radius}"
          fill="none"
          stroke="${color}"
          stroke-width="${strokeWidth}"
          stroke-linecap="round"
          stroke-dasharray="${circumference}"
          stroke-dashoffset="${circumference}"
          transform="rotate(-90 ${size/2} ${size/2})"
          filter="url(#glow-${score})"
          class="score-arc"
          data-target-offset="${offset}"
          data-circumference="${circumference}"
          style="transition: stroke-dashoffset 1.5s cubic-bezier(0.22, 1, 0.36, 1);"
        />
        <!-- Center dot glow -->
        <circle
          cx="${size/2}" cy="${size/2}" r="4"
          fill="${color}"
          opacity="0.3"
        />
      </svg>
      <div class="score-ring-value" style="
        position:absolute;
        top:50%;left:50%;
        transform:translate(-50%,-50%);
        text-align:center;
      ">
        <div class="score-number font-display font-black" style="font-size:${size * 0.22}px;color:${color};line-height:1;" data-target="${score}">0</div>
        <div style="font-size:11px;color:var(--text-secondary);font-weight:600;text-transform:uppercase;letter-spacing:1px;margin-top:4px;">
          ${score >= 80 ? 'Protegido' : score >= 50 ? 'En Riesgo' : 'Peligro'}
        </div>
      </div>
    </div>
  `;
}

/**
 * Animate the score ring after it's been added to DOM
 * @param {HTMLElement} container - Container with .score-ring-wrapper
 */
export function animateScoreRing(container) {
  const arc = container.querySelector('.score-arc');
  const numberEl = container.querySelector('.score-number');
  
  if (!arc || !numberEl) return;

  const targetOffset = parseFloat(arc.dataset.targetOffset);
  const target = parseInt(numberEl.dataset.target);

  // Trigger arc animation
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      arc.style.strokeDashoffset = targetOffset;
    });
  });

  // Count up animation
  let current = 0;
  const step = Math.ceil(target / 60);
  const interval = setInterval(() => {
    current += step;
    if (current >= target) {
      current = target;
      clearInterval(interval);
    }
    numberEl.textContent = current;
  }, 25);
}
