/**
 * Roles View Renderer
 */

import { rolesApi, collegesApi } from '../api.js';
import { showToast } from '../toast.js';
import { openModal, confirmDialog } from '../modal.js';

let destroyCallbacks = [];
let currentPage = 1;
let pageSize = 25;
let totalCount = 0;
let searchQuery = '';
let collegesCache = [];

/**
 * Render roles view
 */
export function renderRoles(container, state) {
  destroyCallbacks = [];

  async function load() {
    container.innerHTML = `
      <div class="roles-header">
        <div>
          <h1 class="dashboard-title">Roles</h1>
          <p class="dashboard-subtitle">Manage job roles for campus recruitment</p>
        </div>
        <button class="btn btn-primary" id="add-role-btn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Add Role
        </button>
      </div>

      <div class="table-container">
        <table class="table" id="roles-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Department</th>
              <th>College</th>
              <th>Min % / CGPA</th>
              <th>Allowed Branches</th>
              <th>Keywords</th>
              <th>Active</th>
              <th>Candidates</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="roles-tbody">
            <tr><td colspan="9" class="empty-state" style="padding: var(--space-8);"><div class="spinner"></div></td></tr>
          </tbody>
        </table>
      </div>

      <div class="pagination" id="pagination" style="display: flex; justify-content: center; align-items: center; gap: var(--space-2); margin-top: var(--space-4);">
      </div>
    `;

    await loadCollegesCache();
    await loadData();
    bindEvents();
  }

  async function loadCollegesCache() {
    try {
      const data = await collegesApi.list({ limit: 500, is_active: true });
      collegesCache = data.data || [];
    } catch (err) {
      console.error('Failed to load colleges cache:', err);
    }
  }

  async function loadData() {
    const tbody = document.getElementById('roles-tbody');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="9" class="empty-state" style="padding: var(--space-8);"><div class="spinner"></div></tr>';

    try {
      const params = {
        page: currentPage,
        limit: pageSize,
        search: searchQuery,
      };

      if (!searchQuery) delete params.search;

      const data = await rolesApi.list(params);
      totalCount = data.total || 0;
      renderTable(data.data || []);
      renderPagination();
    } catch (err) {
      console.error('Failed to load roles:', err);
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state" style="padding: var(--space-8);">
        <svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <h3 class="empty-state-title">Failed to load</h3>
        <p class="empty-state-message">${err.message}</p>
        <button class="btn btn-primary mt-4" onclick="window.rolesView?.refresh()">Retry</button>
      </td></tr>`;
      showToast('Failed to load roles', 'error');
    }
  }

  function renderTable(roles) {
    const tbody = document.getElementById('roles-tbody');
    if (!tbody) return;

    if (!roles.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state" style="padding: var(--space-8);">'
        + '<svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">'
        + '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'
        + '</svg>'
        + '<h3 class="empty-state-title">No roles found</h3>'
        + '<p class="empty-state-message">' + (searchQuery ? 'Try adjusting your search' : 'Add your first role') + '</p>'
        + (searchQuery ? '' : '<button class="btn btn-primary mt-4" onclick="window.rolesView?.addRole()">Add Role</button>')
        + '</td></tr>';
      return;
    }

    tbody.innerHTML = roles.map(r => {
      const college = collegesCache.find(c => c.id === r.college_id);
      return `
        <tr data-id="${r.id}">
          <td>
            <div style="font-weight: 500;">${escapeHtml(r.title)}</div>
            ${r.description ? `<div style="font-size: var(--font-size-xs); color: var(--color-gray-500); max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(r.description)}</div>` : ''}
          </td>
          <td>${escapeHtml(r.department || '—')}</td>
          <td>${college ? escapeHtml(college.name) : '—'}</td>
          <td>${r.min_percentage ? escapeHtml(r.min_percentage + '%') : (r.min_cgpa ? escapeHtml(r.min_cgpa + ' CGPA') : '—')}</td>
          <td>
            ${r.allowed_branches ?
              escapeHtml(r.allowed_branches).split(',').slice(0, 3).map(b => `<span class="badge" style="background: var(--color-gray-100); color: var(--color-gray-700);">${escapeHtml(b.trim())}</span>`).join(' ') +
              (escapeHtml(r.allowed_branches).split(',').length > 3 ? ' <span style="color: var(--color-gray-500);">+</span>' : '')
              : '—'}
          </td>
          <td>
            ${r.keywords ?
              escapeHtml(r.keywords).split(',').slice(0, 4).map(k => `<span class="badge" style="background: var(--color-primary-50); color: var(--color-primary-700);">${escapeHtml(k.trim())}</span>`).join(' ') +
              (escapeHtml(r.keywords).split(',').length > 4 ? ' <span style="color: var(--color-gray-500);">+</span>' : '')
              : '—'}
          </td>
          <td>
            <label class="switch">
              <input type="checkbox" ${r.is_active ? 'checked' : ''} data-action="toggle-active" data-id="${r.id}">
              <span class="slider"></span>
            </label>
          </td>
          <td>${r.candidate_count || 0}</td>
          <td>
            <div class="table-actions">
              <button class="btn-action" data-action="edit" data-id="${r.id}" aria-label="Edit ${escapeHtml(r.title)}" title="Edit">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
              </button>
              <button class="btn-action delete" data-action="delete" data-id="${r.id}" aria-label="Delete ${escapeHtml(r.title)}" title="Delete" ${(r.candidate_count || 0) > 0 ? 'disabled' : ''}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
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
    html += `<button class="btn btn-secondary btn-sm" ${currentPage === 1 ? 'disabled' : ''} data-page="${currentPage - 1}">Previous</button>`;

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

    html += `<button class="btn btn-secondary btn-sm" ${currentPage === totalPages ? 'disabled' : ''} data-page="${currentPage + 1}">Next</button>`;
    html += `<span style="margin-left: var(--space-4); font-size: var(--font-size-sm); color: var(--color-gray-600);">
      Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, totalCount)} of ${totalCount}
    </span>`;

    pagination.innerHTML = html;
  }

  function bindEvents() {
    // Add role
    document.getElementById('add-role-btn')?.addEventListener('click', addRole);

    // Table actions
    document.getElementById('roles-tbody')?.addEventListener('click', e => {
      const btn = e.target.closest('.btn-action');
      if (!btn) return;

      const id = parseInt(btn.dataset.id);
      const action = btn.dataset.action;

      switch (action) {
        case 'edit': editRole(id); break;
        case 'delete': deleteRole(id); break;
      }
    });

    // Toggle active
    document.getElementById('roles-tbody')?.addEventListener('change', async e => {
      if (e.target.matches('[data-action="toggle-active"]')) {
        const id = parseInt(e.target.dataset.id);
        const isActive = e.target.checked;
        await toggleActive(id, isActive);
      }
    });

    // Pagination
    document.getElementById('pagination')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-page]');
      if (btn && !btn.disabled) {
        currentPage = parseInt(btn.dataset.page);
        loadData();
      }
    });
  }

  async function addRole() {
    const content = `
      <div class="form-row">
        <div class="form-group">
          <label for="role-title">Title <span class="required">*</span></label>
          <input type="text" id="role-title" class="form-control" required maxlength="150" placeholder="e.g., Software Engineer - Campus">
        </div>
        <div class="form-group">
          <label for="role-college">College <span class="required">*</span></label>
          <select id="role-college" class="form-control" required>
            <option value="">Select college</option>
            ${collegesCache.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label for="role-desc">Description</label>
        <textarea id="role-desc" class="form-control" rows="3" placeholder="Role description, responsibilities, etc."></textarea>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="role-dept">Department</label>
          <input type="text" id="role-dept" class="form-control" maxlength="100" placeholder="e.g., Engineering">
        </div>
        <div class="form-group">
          <label for="role-min-pct">Min Percentage</label>
          <input type="number" id="role-min-pct" class="form-control" min="0" max="100" step="0.1" placeholder="e.g., 60">
        </div>
        <div class="form-group">
          <label for="role-min-cgpa">Min CGPA</label>
          <input type="number" id="role-min-cgpa" class="form-control" min="0" max="10" step="0.1" placeholder="e.g., 6.5">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="role-branches">Allowed Branches (comma-separated)</label>
          <input type="text" id="role-branches" class="form-control" placeholder="e.g., CSE, IT, ECE, EEE">
          <small style="color: var(--color-gray-500);">Leave empty to allow all branches</small>
        </div>
        <div class="form-group">
          <label for="role-keywords">Keywords for AI Screening (comma-separated)</label>
          <input type="text" id="role-keywords" class="form-control" placeholder="e.g., JavaScript, React, Node.js, SQL">
          <small style="color: var(--color-gray-500);">Used for keyword matching in AI screening</small>
        </div>
      </div>
      <div class="form-group">
        <label for="role-active" style="display: flex; align-items: center; gap: var(--space-2); cursor: pointer;">
          <input type="checkbox" id="role-active" checked style="width: auto;">
          <span>Active</span>
        </label>
      </div>
    `;

    const confirmed = await new Promise(resolve => {
      openModal({
        title: 'Add Role',
        content,
        actions: [
          { label: 'Cancel', className: 'btn-secondary', onClick: () => resolve(false) },
          { label: 'Add Role', className: 'btn-primary', primary: true, onClick: () => resolve(true) },
        ],
      });
    });

    if (!confirmed) return;

    const payload = {
      title: document.getElementById('role-title').value.trim(),
      college_id: parseInt(document.getElementById('role-college').value),
      description: document.getElementById('role-desc').value.trim() || null,
      department: document.getElementById('role-dept').value.trim() || null,
      min_percentage: document.getElementById('role-min-pct').value ? parseFloat(document.getElementById('role-min-pct').value) : null,
      min_cgpa: document.getElementById('role-min-cgpa').value ? parseFloat(document.getElementById('role-min-cgpa').value) : null,
      allowed_branches: document.getElementById('role-branches').value.trim() || null,
      keywords: document.getElementById('role-keywords').value.trim() || null,
      is_active: document.getElementById('role-active').checked,
    };

    if (!payload.title || !payload.college_id) {
      showToast('Title and college are required', 'error');
      return;
    }

    try {
      const result = await rolesApi.create(payload);
      if (result.ok) {
        showToast('Role added successfully', 'success');
        currentPage = 1;
        loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function editRole(id) {
    try {
      const data = await rolesApi.get(id);
      if (!data.ok) throw new Error(data.error);

      const r = data.role;

      const content = `
        <div class="form-row">
          <div class="form-group">
            <label for="role-title">Title <span class="required">*</span></label>
            <input type="text" id="role-title" class="form-control" required maxlength="150" value="${escapeHtml(r.title)}">
          </div>
          <div class="form-group">
            <label for="role-college">College <span class="required">*</span></label>
            <select id="role-college" class="form-control" required>
              <option value="">Select college</option>
              ${collegesCache.map(c => `<option value="${c.id}" ${c.id === r.college_id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label for="role-desc">Description</label>
          <textarea id="role-desc" class="form-control" rows="3">${escapeHtml(r.description || '')}</textarea>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="role-dept">Department</label>
            <input type="text" id="role-dept" class="form-control" maxlength="100" value="${escapeHtml(r.department || '')}">
          </div>
          <div class="form-group">
            <label for="role-min-pct">Min Percentage</label>
            <input type="number" id="role-min-pct" class="form-control" min="0" max="100" step="0.1" value="${r.min_percentage || ''}">
          </div>
          <div class="form-group">
            <label for="role-min-cgpa">Min CGPA</label>
            <input type="number" id="role-min-cgpa" class="form-control" min="0" max="10" step="0.1" value="${r.min_cgpa || ''}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="role-branches">Allowed Branches (comma-separated)</label>
            <input type="text" id="role-branches" class="form-control" value="${escapeHtml(r.allowed_branches || '')}">
            <small style="color: var(--color-gray-500);">Leave empty to allow all branches</small>
          </div>
          <div class="form-group">
            <label for="role-keywords">Keywords for AI Screening (comma-separated)</label>
            <input type="text" id="role-keywords" class="form-control" value="${escapeHtml(r.keywords || '')}">
            <small style="color: var(--color-gray-500);">Used for keyword matching in AI screening</small>
          </div>
        </div>
        <div class="form-group">
          <label for="role-active" style="display: flex; align-items: center; gap: var(--space-2); cursor: pointer;">
            <input type="checkbox" id="role-active" ${r.is_active ? 'checked' : ''} style="width: auto;">
            <span>Active</span>
          </label>
        </div>
      `;

      const confirmed = await new Promise(resolve => {
        openModal({
          title: `Edit Role: ${escapeHtml(r.title)}`,
          content,
          actions: [
            { label: 'Cancel', className: 'btn-secondary', onClick: () => resolve(false) },
            { label: 'Save Changes', className: 'btn-primary', primary: true, onClick: () => resolve(true) },
          ],
        });
      });

      if (!confirmed) return;

      const payload = {
        title: document.getElementById('role-title').value.trim(),
        college_id: parseInt(document.getElementById('role-college').value),
        description: document.getElementById('role-desc').value.trim() || null,
        department: document.getElementById('role-dept').value.trim() || null,
        min_percentage: document.getElementById('role-min-pct').value ? parseFloat(document.getElementById('role-min-pct').value) : null,
        min_cgpa: document.getElementById('role-min-cgpa').value ? parseFloat(document.getElementById('role-min-cgpa').value) : null,
        allowed_branches: document.getElementById('role-branches').value.trim() || null,
        keywords: document.getElementById('role-keywords').value.trim() || null,
        is_active: document.getElementById('role-active').checked,
      };

      if (!payload.title || !payload.college_id) {
        showToast('Title and college are required', 'error');
        return;
      }

      const result = await rolesApi.update(id, payload);
      if (result.ok) {
        showToast('Role updated successfully', 'success');
        loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function deleteRole(id) {
    const confirmed = await confirmDialog(
      'Are you sure you want to delete this role? This action cannot be undone.',
      'Delete Role',
      { danger: true }
    );

    if (!confirmed) return;

    try {
      const result = await rolesApi.delete(id);
      if (result.ok) {
        showToast('Role deleted', 'success');
        loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function toggleActive(id, isActive) {
    try {
      const result = await rolesApi.update(id, { is_active: isActive });
      if (!result.ok) {
        throw new Error(result.error);
      }
      showToast(`Role ${isActive ? 'activated' : 'deactivated'}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
      const checkbox = document.querySelector(`[data-action="toggle-active"][data-id="${id}"]`);
      if (checkbox) checkbox.checked = !isActive;
    }
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Listen for search events
  const handleSearch = e => {
    searchQuery = e.detail?.query?.toLowerCase() || '';
    currentPage = 1;
    loadData();
  };
  window.addEventListener('search', handleSearch);
  destroyCallbacks.push(() => window.removeEventListener('search', handleSearch));

  load();

  return {
    destroy() {
      destroyCallbacks.forEach(cb => cb());
    },
    onSearch(query) {
      searchQuery = query?.toLowerCase() || '';
      currentPage = 1;
      loadData();
    },
    refresh: load,
    addRole,
  };
}