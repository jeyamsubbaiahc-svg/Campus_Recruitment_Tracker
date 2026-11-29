/**
 * Kanban View Renderer
 */

import { candidatesApi, settingsApi } from '../api.js';
import { showToast } from '../toast.js';
import { openModal, confirmDialog } from '../modal.js';

const STAGE_ORDER = ['contacted', 'screened', 'shortlisted', 'test1_sent', 'test2_sent', 'hr_ready', 'offered', 'joined'];
const STAGE_LABELS = {
  contacted: 'Contacted',
  screened: 'Screened',
  shortlisted: 'Shortlisted',
  test1_sent: 'Test 1 Sent',
  test2_sent: 'Test 2 Sent',
  hr_ready: 'HR Ready',
  offered: 'Offered',
  joined: 'Joined',
};
const DROP_REASONS = {
  no_response: 'No Response',
  not_interested: 'Not Interested',
  failed_eligibility: 'Failed Eligibility',
  failed_test1: 'Failed Test 1',
  failed_test2: 'Failed Test 2',
  failed_ai_screening: 'Failed AI Screening',
  failed_hr: 'Failed HR Interview',
  better_offer: 'Better Offer',
  location_issue: 'Location Issue',
  salary_expectations: 'Salary Expectations',
  personal_reasons: 'Personal Reasons',
  duplicate: 'Duplicate Application',
  invalid_data: 'Invalid Data',
  withdrawn: 'Withdrawn',
  other: 'Other',
};

let destroyCallbacks = [];
let currentData = null;
let searchQuery = '';

/**
 * Render kanban view
 */
export function renderKanban(container, state) {
  destroyCallbacks = [];

  async function load() {
    container.innerHTML = `
      <div class="kanban-header">
        <div>
          <h1 class="dashboard-title">Kanban Board</h1>
          <p class="dashboard-subtitle">Drag and drop candidates between stages</p>
        </div>
      </div>

      <div class="kanban-board" id="kanban-board" role="list" aria-label="Recruitment pipeline stages">
        <div class="kanban-loading" style="display: flex; justify-content: center; padding: var(--space-12);">
          <div class="spinner"></div>
        </div>
      </div>
    `;

    await loadData();
  }

  async function loadData() {
    try {
      const data = await candidatesApi.list({ limit: 500 });
      currentData = data.data || [];
      renderBoard();
    } catch (err) {
      console.error('Failed to load kanban:', err);
      showToast('Failed to load candidates', 'error');
      const board = document.getElementById('kanban-board');
      if (board) {
        board.innerHTML = '<div class="empty-state" style="padding: var(--space-8);">Failed to load data</div>';
      }
    }
  }

  function renderBoard() {
    const board = document.getElementById('kanban-board');
    if (!board) return;

    // Group candidates by stage
    const byStage = {};
    STAGE_ORDER.forEach(stage => byStage[stage] = []);

    currentData.forEach(candidate => {
      if (byStage[candidate.stage] !== undefined) {
        byStage[candidate.stage].push(candidate);
      } else if (candidate.stage !== 'dropped') {
        byStage['contacted'].push(candidate); // fallback
      }
    });

    board.innerHTML = STAGE_ORDER.map(stage => `
      <div class="kanban-column" data-stage="${stage}" role="listitem" aria-label="${STAGE_LABELS[stage]}">
        <div class="kanban-column-header" style="background: ${getStageColor(stage)}20; border-color: ${getStageColor(stage)};">
          <div class="kanban-column-title">
            <span class="kanban-column-icon" style="color: ${getStageColor(stage)};">${getStageIcon(stage)}</span>
            <span>${STAGE_LABELS[stage]}</span>
          </div>
          <span class="kanban-column-count" id="count-${stage}">${byStage[stage].length}</span>
        </div>
        <div class="kanban-cards" id="cards-${stage}" data-stage="${stage}" role="list" aria-label="${STAGE_LABELS[stage]} candidates">
          ${byStage[stage].map(c => renderCard(c)).join('') || '<div class="kanban-empty">No candidates</div>'}
        </div>
      </div>
    `).join('');

    // Initialize drag and drop
    initDragAndDrop();

    // Add click handlers for cards
    board.querySelectorAll('.kanban-card').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('.card-action')) return;
        viewCandidate(parseInt(card.dataset.id));
      });
    });

    // Card action buttons
    board.querySelectorAll('.card-action').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const card = btn.closest('.kanban-card');
        const id = parseInt(card.dataset.id);
        const action = btn.dataset.action;

        if (action === 'stage') changeStageModal(id);
        else if (action === 'drop') dropCandidate(id);
        else if (action === 'view') viewCandidate(id);
      });
    });
  }

  function renderCard(c) {
    const aiScore = c.ai_score !== null && c.ai_score !== undefined ? c.ai_score : null;
    return `
      <article class="kanban-card" data-id="${c.id}" draggable="true" tabindex="0" role="button" aria-label="${escapeHtml(c.name)}, ${STAGE_LABELS[c.stage] || c.stage}" style="border-left-color: ${getStageColor(c.stage)};">
        <div class="kanban-card-header">
          <div class="kanban-card-name">${escapeHtml(c.name)}</div>
          ${aiScore !== null ? `<span class="kanban-card-score" style="color: ${getScoreColor(aiScore)};">${aiScore}</span>` : ''}
        </div>
        <div class="kanban-card-meta">
          ${c.college_name ? `<span class="kanban-card-college">${escapeHtml(c.college_name)}</span>` : ''}
          ${c.role_title ? `<span class="kanban-card-role">${escapeHtml(c.role_title)}</span>` : ''}
        </div>
        ${c.email ? `<div class="kanban-card-email">${escapeHtml(c.email)}</div>` : ''}
        <div class="kanban-card-actions">
          <button class="card-action" data-action="view" aria-label="View ${escapeHtml(c.name)}" title="View">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button class="card-action" data-action="stage" aria-label="Change stage for ${escapeHtml(c.name)}" title="Change Stage">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 16l5-5 5 5"/><path d="M7 11l5-5 5 5"/><path d="M7 6l5-5 5 5"/></svg>
          </button>
          <button class="card-action delete" data-action="drop" aria-label="Drop ${escapeHtml(c.name)}" title="Drop">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </article>
    `;
  }

  function initDragAndDrop() {
    const columns = document.querySelectorAll('.kanban-column');

    columns.forEach(column => {
      const cardsContainer = column.querySelector('.kanban-cards');
      const stage = column.dataset.stage;

      cardsContainer.addEventListener('dragover', e => {
        e.preventDefault();
        cardsContainer.classList.add('drag-over');
      });

      cardsContainer.addEventListener('dragleave', e => {
        if (!cardsContainer.contains(e.relatedTarget)) {
          cardsContainer.classList.remove('drag-over');
        }
      });

      cardsContainer.addEventListener('drop', async e => {
        e.preventDefault();
        cardsContainer.classList.remove('drag-over');

        const cardId = e.dataTransfer.getData('text/plain');
        if (!cardId) return;

        const card = document.querySelector(`.kanban-card[data-id="${cardId}"]`);
        if (!card) return;

        const fromStage = card.closest('.kanban-column')?.dataset.stage;
        if (fromStage === stage) return;

        // Check if forward move is allowed
        const fromIdx = STAGE_ORDER.indexOf(fromStage);
        const toIdx = STAGE_ORDER.indexOf(stage);

        if (toIdx < fromIdx) {
          // Backward move - ask for confirmation
          const confirmed = await confirmDialog(
            `Moving from ${STAGE_LABELS[fromStage]} to ${STAGE_LABELS[stage]} is a backward move. Are you sure?`,
            'Confirm Backward Move'
          );
          if (!confirmed) return;
        }

        await moveCard(parseInt(cardId), stage);
      });
    });

    // Card drag events
    document.querySelectorAll('.kanban-card').forEach(card => {
      card.addEventListener('dragstart', e => {
        card.classList.add('dragging');
        e.dataTransfer.setData('text/plain', card.dataset.id);
        e.dataTransfer.effectAllowed = 'move';
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
      });

      // Keyboard support
      card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          viewCandidate(parseInt(card.dataset.id));
        }
      });
    });
  }

  async function moveCard(id, newStage) {
    const candidate = currentData.find(c => c.id === id);
    if (!candidate) return;

    const oldStage = candidate.stage;

    try {
      const result = await candidatesApi.changeStage(id, newStage);
      if (result.ok) {
        showToast(`Moved ${escapeHtml(candidate.name)} to ${STAGE_LABELS[newStage]}`, 'success');
        await loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function viewCandidate(id) {
    try {
      const data = await candidatesApi.get(id);
      if (!data.ok) throw new Error(data.error);

      const c = data.candidate;
      const screening = data.screening;
      const history = data.history || [];

      const content = `
        <div class="detail-grid">
          <div class="detail-field"><span class="detail-field-label">Name</span><span class="detail-field-value">${escapeHtml(c.name)}</span></div>
          <div class="detail-field"><span class="detail-field-label">Email</span><span class="detail-field-value"><a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a></span></div>
          <div class="detail-field"><span class="detail-field-label">Phone</span><span class="detail-field-value">${escapeHtml(c.phone || '—')}</span></div>
          <div class="detail-field"><span class="detail-field-label">College</span><span class="detail-field-value">${escapeHtml(c.college_name || '—')}</span></div>
          <div class="detail-field"><span class="detail-field-label">Role</span><span class="detail-field-value">${escapeHtml(c.role_title || '—')}</span></div>
          <div class="detail-field"><span class="detail-field-label">Stage</span><span class="detail-field-value"><span class="badge stage-badge stage-${c.stage}">${escapeHtml(STAGE_LABELS[c.stage] || c.stage)}</span></span></div>
          <div class="detail-field"><span class="detail-field-label">Graduation Year</span><span class="detail-field-value">${escapeHtml(c.graduation_year || '—')}</span></div>
          <div class="detail-field"><span class="detail-field-label">Degree</span><span class="detail-field-value">${escapeHtml(c.degree || '—')}</span></div>
          <div class="detail-field"><span class="detail-field-label">Percentage / CGPA</span><span class="detail-field-value">${escapeHtml(c.percentage || '—')}</span></div>
          <div class="detail-field"><span class="detail-field-label">Source</span><span class="detail-field-value">${escapeHtml(c.source || '—')}</span></div>
          <div class="detail-field"><span class="detail-field-label">AI Score</span><span class="detail-field-value">${c.ai_score !== null ? c.ai_score : '—'}</span></div>
        </div>

        ${screening ? `
        <div class="detail-section">
          <h3 class="detail-section-title">Screening Results</h3>
          <div class="screening-breakdown">
            <div class="screening-item"><div class="screening-label">Keyword Match</div><div class="screening-value">${screening.keyword_score ?? '—'}</div></div>
            <div class="screening-item"><div class="screening-label">Substance</div><div class="screening-value">${screening.substance_score ?? '—'}</div></div>
            <div class="screening-item"><div class="screening-label">Clarity</div><div class="screening-value">${screening.clarity_score ?? '—'}</div></div>
            <div class="screening-item"><div class="screening-label">Total</div><div class="screening-value" style="color: ${getScoreColor(screening.total_score)};">${screening.total_score ?? '—'}</div></div>
          </div>
          ${screening.explanation ? `<div class="screening-explanation">${escapeHtml(screening.explanation)}</div>` : ''}
        </div>
        ` : ''}

        <div class="detail-section">
          <h3 class="detail-section-title">Stage History</h3>
          <div class="history-list">
            ${history.map(h => `
              <div class="history-item">
                <div class="history-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></div>
                <div class="history-content">
                  <div class="history-stage">${escapeHtml(STAGE_LABELS[h.stage] || h.stage)}</div>
                  <div class="history-meta">By ${escapeHtml(h.changed_by)} on ${formatDateTime(h.changed_at)}</div>
                  ${h.note ? `<div class="history-note">${escapeHtml(h.note)}</div>` : ''}
                  ${h.drop_reason ? `<div class="history-note" style="color: var(--color-danger);">Drop Reason: ${escapeHtml(DROP_REASONS[h.drop_reason] || h.drop_reason)}</div>` : ''}
                </div>
              </div>
            `).join('') || '<p style="color: var(--color-gray-500); text-align: center; padding: var(--space-4);">No history available</p>'}
          </div>
        </div>

        <div class="detail-section"><h3 class="detail-section-title">Skills</h3><p class="detail-field-value ${!c.skills ? 'empty' : ''}">${escapeHtml(c.skills || 'Not provided')}</p></div>
        <div class="detail-section"><h3 class="detail-section-title">Projects / Internships</h3><p class="detail-field-value ${!c.projects ? 'empty' : ''}">${escapeHtml(c.projects || 'Not provided')}</p></div>
        <div class="detail-section"><h3 class="detail-section-title">Achievements</h3><p class="detail-field-value ${!c.achievements ? 'empty' : ''}">${escapeHtml(c.achievements || 'Not provided')}</p></div>
      `;

      openModal({
        title: `Candidate: ${escapeHtml(c.name)}`,
        content,
        actions: [{ label: 'Close', className: 'btn-secondary', onClick: () => true }],
      });
    } catch (err) {
      showToast('Failed to load candidate details', 'error');
    }
  }

  async function changeStageModal(id) {
    const candidate = currentData.find(c => c.id === id);
    if (!candidate) return;

    const currentStage = candidate.stage;
    const nextStages = STAGE_ORDER.slice(STAGE_ORDER.indexOf(currentStage) + 1);
    if (nextStages.length === 0) nextStages.push(currentStage);

    const content = `
      <div class="form-group">
        <label for="new-stage">New Stage</label>
        <select id="new-stage" class="form-control" required>
          ${nextStages.map(s => `<option value="${s}" ${s === nextStages[0] ? 'selected' : ''}>${STAGE_LABELS[s]}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label for="stage-note">Note (optional)</label>
        <textarea id="stage-note" class="form-control" rows="3" placeholder="Add a note about this stage change"></textarea>
      </div>
    `;

    const confirmed = await new Promise(resolve => {
      openModal({
        title: `Change Stage: ${escapeHtml(candidate.name)}`,
        content,
        actions: [
          { label: 'Cancel', className: 'btn-secondary', onClick: () => resolve(false) },
          { label: 'Change Stage', className: 'btn-primary', primary: true, onClick: () => resolve(true) },
        ],
      });
    });

    if (!confirmed) return;

    const newStage = document.getElementById('new-stage').value;
    const note = document.getElementById('stage-note').value;

    try {
      const result = await candidatesApi.changeStage(id, newStage, note);
      if (result.ok) {
        showToast(`Stage changed to ${STAGE_LABELS[newStage]}`, 'success');
        await loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function dropCandidate(id) {
    const candidate = currentData.find(c => c.id === id);
    if (!candidate) return;

    const confirmed = await confirmDialog(
      `Are you sure you want to drop "${escapeHtml(candidate.name)}"?`,
      'Drop Candidate',
      { danger: true }
    );

    if (!confirmed) return;

    const dropReason = await new Promise(resolve => {
      const content = `
        <div class="form-group"><label for="drop-reason">Drop Reason <span class="required">*</span></label>
          <select id="drop-reason" class="form-control" required>
            <option value="">Select reason</option>
            ${Object.entries(DROP_REASONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label for="drop-note">Note (optional)</label>
          <textarea id="drop-note" class="form-control" rows="3" placeholder="Additional notes"></textarea>
        </div>
      `;
      openModal({
        title: `Drop: ${escapeHtml(candidate.name)}`,
        content,
        actions: [
          { label: 'Cancel', className: 'btn-secondary', onClick: () => resolve(null) },
          { label: 'Drop', className: 'btn-danger', primary: true, onClick: () => {
            const reason = document.getElementById('drop-reason').value;
            if (!reason) { showToast('Drop reason is required', 'error'); return false; }
            resolve({ reason, note: document.getElementById('drop-note').value });
            return true;
          }},
        ],
      });
    });

    if (!dropReason) return;

    try {
      const result = await candidatesApi.changeStage(id, 'dropped', dropReason.note, dropReason.reason);
      if (result.ok) {
        showToast('Candidate dropped', 'success');
        await loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function getStageColor(stage) {
    const colors = {
      contacted: '#3b82f6',
      screened: '#8b5cf6',
      shortlisted: '#06b6d4',
      test1_sent: '#f59e0b',
      test2_sent: '#ec4899',
      hr_ready: '#10b981',
      offered: '#22c55e',
      joined: '#059669',
    };
    return colors[stage] || '#64748b';
  }

  function getStageIcon(stage) {
    const icons = {
      contacted: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
      screened: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 17l4 4 4-4"/></svg>',
      shortlisted: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
      test1_sent: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
      test2_sent: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/></svg>',
      hr_ready: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
      offered: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
      joined: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    };
    return icons[stage] || icons.contacted;
  }

  function getScoreColor(score) {
    if (score === null || score === undefined) return 'var(--color-gray-500)';
    if (score >= 80) return 'var(--color-success)';
    if (score >= 60) return 'var(--color-warning)';
    return 'var(--color-danger)';
  }

  function formatDateTime(dateStr) {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch { return '—'; }
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Listen for search events
  const handleSearch = e => {
    searchQuery = e.detail?.query?.toLowerCase() || '';
    filterCards();
  };
  window.addEventListener('search', handleSearch);
  destroyCallbacks.push(() => window.removeEventListener('search', handleSearch));

  function filterCards() {
    document.querySelectorAll('.kanban-card').forEach(card => {
      const name = card.querySelector('.kanban-card-name')?.textContent?.toLowerCase() || '';
      const email = card.querySelector('.kanban-card-email')?.textContent?.toLowerCase() || '';
      const college = card.querySelector('.kanban-card-college')?.textContent?.toLowerCase() || '';
      const role = card.querySelector('.kanban-card-role')?.textContent?.toLowerCase() || '';

      const matches = name.includes(searchQuery) || email.includes(searchQuery) ||
                     college.includes(searchQuery) || role.includes(searchQuery);
      card.style.display = matches ? '' : 'none';
    });
  }

  load();

  return {
    destroy() {
      destroyCallbacks.forEach(cb => cb());
    },
    onSearch(query) {
      searchQuery = query?.toLowerCase() || '';
      filterCards();
    },
    refresh: load,
  };
}