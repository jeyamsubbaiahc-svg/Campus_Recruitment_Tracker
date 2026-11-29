/**
 * Funnel View Renderer
 */

import { dashboardApi } from '../api.js';
import { showToast } from '../toast.js';
import { openModal, confirmDialog } from '../modal.js';
import { candidatesApi } from '../api.js';

const STAGE_ORDER = ['contacted', 'screened', 'shortlisted', 'test1_sent', 'test2_sent', 'hr_ready', 'offered', 'joined', 'dropped'];
const STAGE_LABELS = {
  contacted: 'Contacted',
  screened: 'Screened',
  shortlisted: 'Shortlisted',
  test1_sent: 'Test 1 Sent',
  test2_sent: 'Test 2 Sent',
  hr_ready: 'HR Ready',
  offered: 'Offered',
  joined: 'Joined',
  dropped: 'Dropped',
};
const STAGE_COLORS = {
  contacted: 'var(--color-stage-contacted)',
  screened: '#8b5cf6',
  shortlisted: 'var(--color-stage-shortlisted)',
  test1_sent: 'var(--color-stage-test1-sent)',
  test2_sent: 'var(--color-stage-test2-sent)',
  hr_ready: 'var(--color-stage-hr-ready)',
  offered: 'var(--color-stage-offered)',
  joined: 'var(--color-stage-joined)',
  dropped: 'var(--color-stage-dropped)',
};

/**
 * Render funnel view
 */
export function renderFunnel(container, state) {
  let destroyCallbacks = [];

  async function load() {
    container.innerHTML = `
      <div class="dashboard-header">
        <h1 class="dashboard-title">Pipeline Funnel</h1>
        <p class="dashboard-subtitle">Track candidates through each stage of the recruitment pipeline</p>
      </div>

      <div class="funnel-container" id="funnel-container">
        <!-- Funnel stages will be rendered here -->
      </div>
    `;

    await loadData();
  }

  async function loadData() {
    try {
      const funnel = await dashboardApi.funnel();
      renderFunnel(funnel);
    } catch (err) {
      console.error('Funnel load failed:', err);
      showToast('Failed to load funnel data', 'error');
    }
  }

  function renderFunnel(funnel) {
    const container = document.getElementById('funnel-container');
    if (!container) return;

    // Create a map for quick lookup
    const funnelMap = {};
    funnel.forEach(f => { funnelMap[f.stage] = f; });

    // Calculate max count for bar scaling
    const maxCount = Math.max(...funnel.map(f => f.count), 1);

    container.innerHTML = STAGE_ORDER.map(stage => {
      const data = funnelMap[stage] || { stage, stage_label: STAGE_LABELS[stage], count: 0, conversion: null };
      const percentage = maxCount > 0 ? (data.count / maxCount * 100) : 0;
      const color = STAGE_COLORS[stage] || 'var(--color-gray-500)';

      return `
        <div class="funnel-stage" data-stage="${stage}">
          <div class="funnel-stage-label">${escapeHtml(STAGE_LABELS[stage])}</div>
          <div class="funnel-stage-bar">
            <div class="funnel-stage-fill" style="width: ${percentage}%; background-color: ${color};">
              ${data.count > 0 ? data.count : ''}
            </div>
          </div>
          <div class="funnel-stage-value">${data.count}</div>
          <div class="funnel-stage-conversion">
            ${data.conversion !== null ? data.conversion.toFixed(1) + '%' : '—'}
          </div>
        </div>
      `;
    }).join('');

    // Add click handlers for drill-down
    container.querySelectorAll('.funnel-stage').forEach(el => {
      el.style.cursor = 'pointer';
      el.addEventListener('click', () => {
        const stage = el.dataset.stage;
        if (stage !== 'dropped') {
          switchToCandidatesView(stage);
        }
      });
    });
  }

  function switchToCandidatesView(stage) {
    // Trigger navigation to candidates view with filter
    const event = new CustomEvent('navigate', { detail: { view: 'candidates', stage } });
    window.dispatchEvent(event);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  load();

  return {
    destroy() {
      destroyCallbacks.forEach(cb => cb());
    },
    onSearch() {},
    refresh: load,
  };
}