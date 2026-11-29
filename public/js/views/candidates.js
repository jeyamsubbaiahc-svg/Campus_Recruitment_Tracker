/**
 * Candidates View Renderer
 */

import { candidatesApi, collegesApi, rolesApi } from '../api.js';
import { showToast } from '../toast.js';
import { openModal, confirmDialog } from '../modal.js';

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

/**
 * Render candidates view
 */
export function renderCandidates(container, state) {
  let currentPage = 1;
  let pageSize = 25;
  let totalCount = 0;
  let currentFilters = { stage: '', college: '', role: '', search: '' };
  let colleges = [];
  let roles = [];
  let destroyCallbacks = [];

  async function load() {
    container.innerHTML = `
      <div class="candidates-header">
        <div>
          <h1 class="dashboard-title">Candidates</h1>
          <p class="dashboard-subtitle">Manage and track all candidates in the pipeline</p>
        </div>
        <div class="candidates-toolbar">
          <select class="filter-select" id="stage-filter" aria-label="Filter by stage">
            <option value="">All Stages</option>
            ${STAGE_ORDER.map(s => `<option value="${s}">${STAGE_LABELS[s]}</option>`).join('')}
          </select>
          <select class="filter-select" id="college-filter" aria-label="Filter by college">
            <option value="">All Colleges</option>
          </select>
          <select class="filter-select" id="role-filter" aria-label="Filter by role">
            <option value="">All Roles</option>
          </select>
        </div>
      </div>

      <div class="table-container" id="table-container">
        <table class="table" id="candidates-table">
          <thead>
            <tr>
              <th><input type="checkbox" id="select-all" aria-label="Select all"></th>
              <th>Name</th>
              <th>Email</th>
              <th>College</th>
              <th>Role</th>
              <th>Stage</th>
              <th>AI Score</th>
              <th>Updated</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="candidates-tbody">
            <tr><td colspan="9" class="empty-state" style="padding: var(--space-8);"><div class="spinner"></div></td></tr>
          </tbody>
        </table>
      </div>

      <div class="table-actions" id="bulk-actions" style="display: none; margin-top: var(--space-4); padding: var(--space-3); background: var(--color-gray-50); border-radius: var(--radius-md);">
        <span id="selected-count">0 selected</span>
        <div class="btn-group" style="display: flex; gap: var(--space-2);">
          <button class="btn btn-secondary btn-sm" id="bulk-stage-btn" disabled>Change Stage</button>
          <button class="btn btn-danger btn-sm" id="bulk-drop-btn" disabled>Drop</button>
        </div>
      </div>

      <div class="pagination" id="pagination" style="display: flex; justify-content: center; align-items: center; gap: var(--space-2); margin-top: var(--space-4);">
        <!-- Pagination will be rendered here -->
      </div>
    `;

    await loadFilters();
    await loadData();
    bindEvents();
  }

  async function loadFilters() {
    try {
      const [collegesRes, rolesRes] = await Promise.all([
        collegesApi.list(),
        rolesApi.list(),
      ]);

      colleges = collegesRes.data || [];
      roles = rolesRes.data || [];

      const collegeFilter = document.getElementById('college-filter');
      const roleFilter = document.getElementById('role-filter');

      if (collegeFilter) {
        collegeFilter.innerHTML = '<option value="">All Colleges</option>' +
          colleges.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
      }

      if (roleFilter) {
        roleFilter.innerHTML = '<option value="">All Roles</option>' +
          roles.map(r => `<option value="${r.id}">${escapeHtml(r.title)}</option>`).join('');
      }
    } catch (err) {
      console.error('Failed to load filters:', err);
    }
  }

  async function loadData() {
    const tbody = document.getElementById('candidates-tbody');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="9" class="empty-state" style="padding: var(--space-8);"><div class="spinner"></div></tr>';

    try {
      const params = {
        page: currentPage,
        limit: pageSize,
        ...currentFilters,
      };

      // Remove empty filters
      Object.keys(params).forEach(key => {
        if (params[key] === '' || params[key] === null || params[key] === undefined) {
          delete params[key];
        }
      });

      const data = await candidatesApi.list(params);
      totalCount = data.total || 0;
      renderTable(data.data || []);
      renderPagination();
      updateBulkActions();
    } catch (err) {
      console.error('Failed to load candidates:', err);
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state" style="padding: var(--space-8);">
        <svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <h3 class="empty-state-title">Failed to load</h3>
        <p class="empty-state-message">${err.message}</p>
        <button class="btn btn-primary mt-4" onclick="window.candidatesView?.refresh()">Retry</button>
      </td></tr>`;
      showToast('Failed to load candidates', 'error');
    }
  }

  function renderTable(candidates) {
    const tbody = document.getElementById('candidates-tbody');
    if (!tbody) return;

    if (!candidates.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state" style="padding: var(--space-8);">'
        + '<svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">'
        + '<path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>'
        + '</svg>'
        + '<h3 class="empty-state-title">No candidates found</h3>'
        + '<p class="empty-state-message">Try adjusting your filters</p>'
        + '</td></tr>';
      return;
    }

    tbody.innerHTML = candidates.map(c => `
      <tr data-id="${c.id}">
        <td><input type="checkbox" class="row-select" value="${c.id}" aria-label="Select ${escapeHtml(c.name)}"></td>
        <td>
          <div style="font-weight: 500;">${escapeHtml(c.name)}</div>
          <div style="font-size: var(--font-size-xs); color: var(--color-gray-500);">${escapeHtml(c.degree || '')}</div>
        </td>
        <td>${escapeHtml(c.email)}</td>
        <td>${escapeHtml(c.college_name || '—')}</td>
        <td>${escapeHtml(c.role_title || '—')}</td>
        <td>
          <span class="badge stage-badge stage-${c.stage}">${escapeHtml(STAGE_LABELS[c.stage] || c.stage)}</span>
        </td>
        <td>${c.ai_score !== null && c.ai_score !== undefined ?
          `<span style="font-weight: 600; color: ${getScoreColor(c.ai_score)};">${c.ai_score}</span>` : '—'}</td>
        <td>${formatDate(c.updated_at)}</td>
        <td>
          <div class="table-actions">
            <button class="btn-action" data-action="view" data-id="${c.id}" aria-label="View ${escapeHtml(c.name)}" title="View">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
            </button>
            <button class="btn-action" data-action="stage" data-id="${c.id}" aria-label="Change stage for ${escapeHtml(c.name)}" title="Change Stage">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M7 16l5-5 5 5"/>
                <path d="M7 11l5-5 5 5"/>
                <path d="M7 6l5-5 5 5"/>
              </svg>
            </button>
            <button class="btn-action delete" data-action="drop" data-id="${c.id}" aria-label="Drop ${escapeHtml(c.name)}" title="Drop">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  function renderPagination() {
    const pagination = document.getElementById('pagination');
    if (!pagination) return;

    const totalPages = Math.ceil(totalCount / pageSize);
    if (totalPages <= 1) {
      pagination.innerHTML = '';
      return;
    }

    let html = '';

    // Previous
    html += `<button class="btn btn-secondary btn-sm" ${currentPage === 1 ? 'disabled' : ''} data-page="${currentPage - 1}">Previous</button>`;

    // Page numbers
    const maxVisible = 5;
    let start = Math.max(1, currentPage - Math.floor(maxVisible / 2));
    let end = Math.min(totalPages, start + maxVisible - 1);

    if (end - start + 1 < maxVisible) {
      start = Math.max(1, end - maxVisible + 1);
    }

    if (start > 1) {
      html += `<button class="btn btn-secondary btn-sm" data-page="1">1</button>`;
      if (start > 2) html += `<span style="padding: 0 var(--space-2); color: var(--color-gray-400);">…</span>`;
    }

    for (let i = start; i <= end; i++) {
      html += `<button class="btn btn-sm ${i === currentPage ? 'btn-primary' : 'btn-secondary'}" data-page="${i}">${i}</button>`;
    }

    if (end < totalPages) {
      if (end < totalPages - 1) html += `<span style="padding: 0 var(--space-2); color: var(--color-gray-400);">…</span>`;
      html += `<button class="btn btn-secondary btn-sm" data-page="${totalPages}">${totalPages}</button>`;
    }

    // Next
    html += `<button class="btn btn-secondary btn-sm" ${currentPage === totalPages ? 'disabled' : ''} data-page="${currentPage + 1}">Next</button>`;

    // Page size
    html += `<span style="margin-left: var(--space-4); font-size: var(--font-size-sm); color: var(--color-gray-600);">
      Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, totalCount)} of ${totalCount}
    </span>`;

    pagination.innerHTML = html;
  }

  function bindEvents() {
    // Stage filter
    document.getElementById('stage-filter')?.addEventListener('change', e => {
      currentFilters.stage = e.target.value;
      currentPage = 1;
      loadData();
    });

    // College filter
    document.getElementById('college-filter')?.addEventListener('change', e => {
      currentFilters.college = e.target.value;
      currentPage = 1;
      loadData();
    });

    // Role filter
    document.getElementById('role-filter')?.addEventListener('change', e => {
      currentFilters.role = e.target.value;
      currentPage = 1;
      loadData();
    });

    // Select all
    document.getElementById('select-all')?.addEventListener('change', e => {
      document.querySelectorAll('.row-select').forEach(cb => {
        cb.checked = e.target.checked;
      });
      updateBulkActions();
    });

    // Row checkboxes
    document.getElementById('candidates-tbody')?.addEventListener('change', e => {
      if (e.target.matches('.row-select')) {
        updateBulkActions();
        updateSelectAll();
      }
    });

    // Table actions
    document.getElementById('candidates-tbody')?.addEventListener('click', e => {
      const btn = e.target.closest('.btn-action');
      if (!btn) return;

      const id = parseInt(btn.dataset.id);
      const action = btn.dataset.action;

      switch (action) {
        case 'view':
          viewCandidate(id);
          break;
        case 'stage':
          changeStageModal(id);
          break;
        case 'drop':
          dropCandidate(id);
          break;
      }
    });

    // Bulk actions
    document.getElementById('bulk-stage-btn')?.addEventListener('click', bulkChangeStage);
    document.getElementById('bulk-drop-btn')?.addEventListener('click', bulkDrop);

    // Pagination
    document.getElementById('pagination')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-page]');
      if (btn && !btn.disabled) {
        currentPage = parseInt(btn.dataset.page);
        loadData();
      }
    });
  }

  function updateBulkActions() {
    const selected = document.querySelectorAll('.row-select:checked');
    const count = selected.length;
    const bulkActions = document.getElementById('bulk-actions');
    const selectedCount = document.getElementById('selected-count');
    const bulkStageBtn = document.getElementById('bulk-stage-btn');
    const bulkDropBtn = document.getElementById('bulk-drop-btn');

    if (bulkActions) bulkActions.style.display = count > 0 ? 'flex' : 'none';
    if (selectedCount) selectedCount.textContent = `${count} selected`;
    if (bulkStageBtn) bulkStageBtn.disabled = count === 0;
    if (bulkDropBtn) bulkDropBtn.disabled = count === 0;
  }

  function updateSelectAll() {
    const allCheckboxes = document.querySelectorAll('.row-select');
    const checkedCheckboxes = document.querySelectorAll('.row-select:checked');
    const selectAll = document.getElementById('select-all');

    if (selectAll) {
      selectAll.checked = allCheckboxes.length > 0 && allCheckboxes.length === checkedCheckboxes.length;
      selectAll.indeterminate = checkedCheckboxes.length > 0 && checkedCheckboxes.length < allCheckboxes.length;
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
          <div class="detail-field">
            <span class="detail-field-label">Name</span>
            <span class="detail-field-value">${escapeHtml(c.name)}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Email</span>
            <span class="detail-field-value"><a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a></span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Phone</span>
            <span class="detail-field-value">${escapeHtml(c.phone || '—')}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">College</span>
            <span class="detail-field-value">${escapeHtml(c.college_name || '—')}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Role</span>
            <span class="detail-field-value">${escapeHtml(c.role_title || '—')}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Stage</span>
            <span class="detail-field-value"><span class="badge stage-badge stage-${c.stage}">${escapeHtml(STAGE_LABELS[c.stage] || c.stage)}</span></span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Graduation Year</span>
            <span class="detail-field-value">${escapeHtml(c.graduation_year || '—')}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Degree</span>
            <span class="detail-field-value">${escapeHtml(c.degree || '—')}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Percentage / CGPA</span>
            <span class="detail-field-value">${escapeHtml(c.percentage || '—')}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Source</span>
            <span class="detail-field-value">${escapeHtml(c.source || '—')}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">AI Score</span>
            <span class="detail-field-value">${c.ai_score !== null ? c.ai_score : '—'}</span>
          </div>
        </div>

        ${screening ? `
        <div class="detail-section">
          <h3 class="detail-section-title">Screening Results</h3>
          <div class="screening-breakdown">
            <div class="screening-item">
              <div class="screening-label">Keyword Match</div>
              <div class="screening-value">${screening.keyword_score ?? '—'}</div>
            </div>
            <div class="screening-item">
              <div class="screening-label">Substance</div>
              <div class="screening-value">${screening.substance_score ?? '—'}</div>
            </div>
            <div class="screening-item">
              <div class="screening-label">Clarity</div>
              <div class="screening-value">${screening.clarity_score ?? '—'}</div>
            </div>
            <div class="screening-item">
              <div class="screening-label">Total</div>
              <div class="screening-value" style="color: ${getScoreColor(screening.total_score)};">${screening.total_score ?? '—'}</div>
            </div>
          </div>
          ${screening.explanation ? `<div class="screening-explanation">${escapeHtml(screening.explanation)}</div>` : ''}
        </div>
        ` : ''}

        <div class="detail-section">
          <h3 class="detail-section-title">Stage History</h3>
          <div class="history-list">
            ${history.map(h => `
              <div class="history-item">
                <div class="history-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                    <polyline points="22 4 12 14.01 9 11.01"/>
                  </svg>
                </div>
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

        <div class="detail-section">
          <h3 class="detail-section-title">Skills</h3>
          <p class="detail-field-value ${!c.skills ? 'empty' : ''}">${escapeHtml(c.skills || 'Not provided')}</p>
        </div>

        <div class="detail-section">
          <h3 class="detail-section-title">Projects / Internships</h3>
          <p class="detail-field-value ${!c.projects ? 'empty' : ''}">${escapeHtml(c.projects || 'Not provided')}</p>
        </div>

        <div class="detail-section">
          <h3 class="detail-section-title">Achievements</h3>
          <p class="detail-field-value ${!c.achievements ? 'empty' : ''}">${escapeHtml(c.achievements || 'Not provided')}</p>
        </div>
      `;

      openModal({
        title: `Candidate: ${escapeHtml(c.name)}`,
        content,
        actions: [
          { label: 'Close', className: 'btn-secondary', onClick: () => true },
        ],
        closable: true,
      });
    } catch (err) {
      console.error('Failed to load candidate:', err);
      showToast('Failed to load candidate details', 'error');
    }
  }

  async function changeStageModal(id) {
    const candidate = (await candidatesApi.get(id))?.candidate;
    if (!candidate) return;

    const currentStage = candidate.stage;
    const nextStages = getNextStages(currentStage);

    const content = `
      <div class="form-group">
        <label for="new-stage">New Stage</label>
        <select id="new-stage" class="form-control" required>
          ${nextStages.map(s => `<option value="${s}" ${s === getDefaultNextStage(currentStage) ? 'selected' : ''}>${STAGE_LABELS[s]}</option>`).join('')}
        </select>
      </div>
      <div class="form-group" id="drop-reason-group" style="display: none;">
        <label for="drop-reason">Drop Reason</label>
        <select id="drop-reason" class="form-control">
          <option value="">Select reason</option>
          ${Object.entries(DROP_REASONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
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

      // Show/hide drop reason
      const stageSelect = document.getElementById('new-stage');
      const dropGroup = document.getElementById('drop-reason-group');
      stageSelect.addEventListener('change', () => {
        dropGroup.style.display = stageSelect.value === 'dropped' ? 'block' : 'none';
      });
    });

    if (!confirmed) return;

    const newStage = document.getElementById('new-stage').value;
    const note = document.getElementById('stage-note').value;
    const dropReason = newStage === 'dropped' ? document.getElementById('drop-reason').value : null;

    if (newStage === 'dropped' && !dropReason) {
      showToast('Drop reason is required', 'error');
      return;
    }

    try {
      const result = await candidatesApi.changeStage(id, newStage, note, dropReason);
      if (result.ok) {
        showToast(`Stage changed to ${STAGE_LABELS[newStage]}`, 'success');
        loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function dropCandidate(id) {
    const candidate = (await candidatesApi.get(id))?.candidate;
    if (!candidate) return;

    const confirmed = await confirmDialog(
      `Are you sure you want to drop "${escapeHtml(candidate.name)}"? This action can be undone by changing their stage.`,
      'Drop Candidate',
      { danger: true }
    );

    if (!confirmed) return;

    // Show drop reason modal
    const dropReason = await new Promise(resolve => {
      const content = `
        <div class="form-group">
          <label for="drop-reason">Drop Reason <span class="required">*</span></label>
          <select id="drop-reason" class="form-control" required>
            <option value="">Select reason</option>
            ${Object.entries(DROP_REASONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label for="drop-note">Note (optional)</label>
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
            if (!reason) {
              showToast('Drop reason is required', 'error');
              return false;
            }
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
        loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function bulkChangeStage() {
    const selected = Array.from(document.querySelectorAll('.row-select:checked')).map(cb => parseInt(cb.value));
    if (!selected.length) return;

    const content = `
      <div class="form-group">
        <label for="bulk-stage">New Stage</label>
        <select id="bulk-stage" class="form-control" required>
          ${STAGE_ORDER.filter(s => s !== 'dropped').map(s => `<option value="${s}">${STAGE_LABELS[s]}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label for="bulk-note">Note (optional)</label>
        <textarea id="bulk-note" class="form-control" rows="3" placeholder="Note applied to all selected candidates"></textarea>
      </div>
      <p style="font-size: var(--font-size-sm); color: var(--color-gray-600);">
        This will change the stage for <strong>${selected.length}</strong> candidate(s).
      </p>
    `;

    const confirmed = await new Promise(resolve => {
      openModal({
        title: 'Bulk Change Stage',
        content,
        actions: [
          { label: 'Cancel', className: 'btn-secondary', onClick: () => resolve(false) },
          { label: 'Change Stage', className: 'btn-primary', primary: true, onClick: () => resolve(true) },
        ],
      });
    });

    if (!confirmed) return;

    const stage = document.getElementById('bulk-stage').value;
    const note = document.getElementById('bulk-note').value;

    try {
      const result = await candidatesApi.bulkChangeStage(selected, stage, note);
      if (result.ok) {
        showToast(`${selected.length} candidate(s) updated`, 'success');
        loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function bulkDrop() {
    const selected = Array.from(document.querySelectorAll('.row-select:checked')).map(cb => parseInt(cb.value));
    if (!selected.length) return;

    const confirmed = await confirmDialog(
      `Drop ${selected.length} candidate(s)? This action can be undone by changing their stage.`,
      'Bulk Drop Candidates',
      { danger: true }
    );

    if (!confirmed) return;

    const dropReason = await new Promise(resolve => {
      const content = `
        <div class="form-group">
          <label for="bulk-drop-reason">Drop Reason <span class="required">*</span></label>
          <select id="bulk-drop-reason" class="form-control" required>
            <option value="">Select reason</option>
            ${Object.entries(DROP_REASONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label for="bulk-drop-note">Note (optional)</label>
          <textarea id="bulk-drop-note" class="form-control" rows="3" placeholder="Additional notes"></textarea>
        </div>
      `;

      openModal({
        title: `Bulk Drop (${selected.length} candidates)`,
        content,
        actions: [
          { label: 'Cancel', className: 'btn-secondary', onClick: () => resolve(null) },
          { label: 'Drop All', className: 'btn-danger', primary: true, onClick: () => {
            const reason = document.getElementById('bulk-drop-reason').value;
            if (!reason) {
              showToast('Drop reason is required', 'error');
              return false;
            }
            resolve({ reason, note: document.getElementById('bulk-drop-note').value });
            return true;
          }},
        ],
      });
    });

    if (!dropReason) return;

    try {
      const result = await candidatesApi.bulkChangeStage(selected, 'dropped', dropReason.note, dropReason.reason);
      if (result.ok) {
        showToast(`${selected.length} candidate(s) dropped`, 'success');
        loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function getNextStages(current) {
    const idx = STAGE_ORDER.indexOf(current);
    if (idx === -1) return STAGE_ORDER;
    return STAGE_ORDER.slice(idx + 1);
  }

  function getDefaultNextStage(current) {
    const next = getNextStages(current);
    return next[0] || current;
  }

  function getScoreColor(score) {
    if (score === null || score === undefined) return 'var(--color-gray-500)';
    if (score >= 80) return 'var(--color-success)';
    if (score >= 60) return 'var(--color-warning)';
    return 'var(--color-danger)';
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch { return '—'; }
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

  // Listen for navigation events
  const handleNavigate = e => {
    if (e.detail?.view === 'candidates' && e.detail?.stage) {
      document.getElementById('stage-filter').value = e.detail.stage;
      currentFilters.stage = e.detail.stage;
      currentPage = 1;
      loadData();
    }
  };
  window.addEventListener('navigate', handleNavigate);
  destroyCallbacks.push(() => window.removeEventListener('navigate', handleNavigate));

  load();

  // Expose refresh for retry button
  window.candidatesView = { refresh: load };

  return {
    destroy() {
      destroyCallbacks.forEach(cb => cb());
      delete window.candidatesView;
    },
    onSearch(query) {
      currentFilters.search = query;
      currentPage = 1;
      loadData();
    },
    refresh: load,
  };
}