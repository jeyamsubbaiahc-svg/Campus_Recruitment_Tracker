/**
 * Colleges View Renderer
 */

import { collegesApi } from '../api.js';
import { showToast } from '../toast.js';
import { openModal, confirmDialog, promptDialog } from '../modal.js';

let destroyCallbacks = [];
let currentPage = 1;
let pageSize = 25;
let totalCount = 0;
let searchQuery = '';

/**
 * Render colleges view
 */
export function renderColleges(container, state) {
  destroyCallbacks = [];

  async function load() {
    container.innerHTML = `
      <div class="colleges-header">
        <div>
          <h1 class="dashboard-title">Colleges</h1>
          <p class="dashboard-subtitle">Manage partner colleges for campus recruitment</p>
        </div>
        <button class="btn btn-primary" id="add-college-btn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Add College
        </button>
      </div>

      <div class="table-container">
        <table class="table" id="colleges-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Location</th>
              <th>Contact Person</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Tier</th>
              <th>Active</th>
              <th>Candidates</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="colleges-tbody">
            <tr><td colspan="9" class="empty-state" style="padding: var(--space-8);"><div class="spinner"></div></td></tr>
          </tbody>
        </table>
      </div>

      <div class="pagination" id="pagination" style="display: flex; justify-content: center; align-items: center; gap: var(--space-2); margin-top: var(--space-4);">
      </div>
    `;

    await loadData();
    bindEvents();
  }

  async function loadData() {
    const tbody = document.getElementById('colleges-tbody');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="9" class="empty-state" style="padding: var(--space-8);"><div class="spinner"></div></tr>';

    try {
      const params = {
        page: currentPage,
        limit: pageSize,
        search: searchQuery,
      };

      if (!searchQuery) delete params.search;

      const data = await collegesApi.list(params);
      totalCount = data.total || 0;
      renderTable(data.data || []);
      renderPagination();
    } catch (err) {
      console.error('Failed to load colleges:', err);
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state" style="padding: var(--space-8);">
        <svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <h3 class="empty-state-title">Failed to load</h3>
        <p class="empty-state-message">${err.message}</p>
        <button class="btn btn-primary mt-4" onclick="window.collegesView?.refresh()">Retry</button>
      </td></tr>`;
      showToast('Failed to load colleges', 'error');
    }
  }

  function renderTable(colleges) {
    const tbody = document.getElementById('colleges-tbody');
    if (!tbody) return;

    if (!colleges.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state" style="padding: var(--space-8);">'
        + '<svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">'
        + '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>'
        + '</svg>'
        + '<h3 class="empty-state-title">No colleges found</h3>'
        + '<p class="empty-state-message">' + (searchQuery ? 'Try adjusting your search' : 'Add your first college') + '</p>'
        + (searchQuery ? '' : '<button class="btn btn-primary mt-4" onclick="window.collegesView?.addCollege()">Add College</button>')
        + '</td></tr>';
      return;
    }

    tbody.innerHTML = colleges.map(c => `
      <tr data-id="${c.id}">
        <td>
          <div style="font-weight: 500;">${escapeHtml(c.name)}</div>
          ${c.code ? `<div style="font-size: var(--font-size-xs); color: var(--color-gray-500);">${escapeHtml(c.code)}</div>` : ''}
        </td>
        <td>${escapeHtml(c.city || '')}${c.state ? ', ' + escapeHtml(c.state) : ''}${c.country ? ', ' + escapeHtml(c.country) : ''}</td>
        <td>${escapeHtml(c.contact_person || '—')}</td>
        <td>${c.contact_email ? `<a href="mailto:${escapeHtml(c.contact_email)}">${escapeHtml(c.contact_email)}</a>` : '—'}</td>
        <td>${escapeHtml(c.contact_phone || '—')}</td>
        <td><span class="badge tier-${c.tier || 1}">Tier ${c.tier || 1}</span></td>
        <td>
          <label class="switch">
            <input type="checkbox" ${c.is_active ? 'checked' : ''} data-action="toggle-active" data-id="${c.id}">
            <span class="slider"></span>
          </label>
        </td>
        <td>${c.candidate_count || 0}</td>
        <td>
          <div class="table-actions">
            <button class="btn-action" data-action="edit" data-id="${c.id}" aria-label="Edit ${escapeHtml(c.name)}" title="Edit">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
            <button class="btn-action delete" data-action="delete" data-id="${c.id}" aria-label="Delete ${escapeHtml(c.name)}" title="Delete" ${(c.candidate_count || 0) > 0 ? 'disabled' : ''}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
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
    // Add college
    document.getElementById('add-college-btn')?.addEventListener('click', addCollege);

    // Table actions
    document.getElementById('colleges-tbody')?.addEventListener('click', e => {
      const btn = e.target.closest('.btn-action');
      if (!btn) return;

      const id = parseInt(btn.dataset.id);
      const action = btn.dataset.action;

      switch (action) {
        case 'edit': editCollege(id); break;
        case 'delete': deleteCollege(id); break;
      }
    });

    // Toggle active
    document.getElementById('colleges-tbody')?.addEventListener('change', async e => {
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

  async function addCollege() {
    const content = `
      <div class="form-row">
        <div class="form-group">
          <label for="col-name">Name <span class="required">*</span></label>
          <input type="text" id="col-name" class="form-control" required maxlength="150" placeholder="e.g., Indian Institute of Technology Delhi">
        </div>
        <div class="form-group">
          <label for="col-code">Code <span class="required">*</span></label>
          <input type="text" id="col-code" class="form-control" required maxlength="20" placeholder="e.g., IITD">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="col-city">City</label>
          <input type="text" id="col-city" class="form-control" maxlength="100" placeholder="e.g., New Delhi">
        </div>
        <div class="form-group">
          <label for="col-state">State</label>
          <input type="text" id="col-state" class="form-control" maxlength="100" placeholder="e.g., Delhi">
        </div>
        <div class="form-group">
          <label for="col-country">Country</label>
          <input type="text" id="col-country" class="form-control" maxlength="100" placeholder="e.g., India" value="India">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="col-contact">Contact Person</label>
          <input type="text" id="col-contact" class="form-control" maxlength="100" placeholder="e.g., Dr. Sharma">
        </div>
        <div class="form-group">
          <label for="col-email">Contact Email</label>
          <input type="email" id="col-email" class="form-control" maxlength="150" placeholder="e.g., placement@iitd.ac.in">
        </div>
        <div class="form-group">
          <label for="col-phone">Contact Phone</label>
          <input type="tel" id="col-phone" class="form-control" maxlength="30" placeholder="e.g., +91-11-2659-7135">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="col-tier">Tier</label>
          <select id="col-tier" class="form-control">
            <option value="1">Tier 1 (Premier)</option>
            <option value="2" selected>Tier 2 (Good)</option>
            <option value="3">Tier 3 (Standard)</option>
          </select>
        </div>
        <div class="form-group">
          <label for="col-active" style="display: flex; align-items: center; gap: var(--space-2); cursor: pointer;">
            <input type="checkbox" id="col-active" checked style="width: auto;">
            <span>Active</span>
          </label>
        </div>
      </div>
    `;

    const confirmed = await new Promise(resolve => {
      openModal({
        title: 'Add College',
        content,
        actions: [
          { label: 'Cancel', className: 'btn-secondary', onClick: () => resolve(false) },
          { label: 'Add College', className: 'btn-primary', primary: true, onClick: () => resolve(true) },
        ],
      });
    });

    if (!confirmed) return;

    const payload = {
      name: document.getElementById('col-name').value.trim(),
      code: document.getElementById('col-code').value.trim().toUpperCase(),
      city: document.getElementById('col-city').value.trim() || null,
      state: document.getElementById('col-state').value.trim() || null,
      country: document.getElementById('col-country').value.trim() || 'India',
      contact_person: document.getElementById('col-contact').value.trim() || null,
      contact_email: document.getElementById('col-email').value.trim() || null,
      contact_phone: document.getElementById('col-phone').value.trim() || null,
      tier: parseInt(document.getElementById('col-tier').value),
      is_active: document.getElementById('col-active').checked,
    };

    if (!payload.name || !payload.code) {
      showToast('Name and code are required', 'error');
      return;
    }

    try {
      const result = await collegesApi.create(payload);
      if (result.ok) {
        showToast('College added successfully', 'success');
        currentPage = 1;
        loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function editCollege(id) {
    try {
      const data = await collegesApi.get(id);
      if (!data.ok) throw new Error(data.error);

      const c = data.college;

      const content = `
        <div class="form-row">
          <div class="form-group">
            <label for="col-name">Name <span class="required">*</span></label>
            <input type="text" id="col-name" class="form-control" required maxlength="150" value="${escapeHtml(c.name)}">
          </div>
          <div class="form-group">
            <label for="col-code">Code <span class="required">*</span></label>
            <input type="text" id="col-code" class="form-control" required maxlength="20" value="${escapeHtml(c.code)}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="col-city">City</label>
            <input type="text" id="col-city" class="form-control" maxlength="100" value="${escapeHtml(c.city || '')}">
          </div>
          <div class="form-group">
            <label for="col-state">State</label>
            <input type="text" id="col-state" class="form-control" maxlength="100" value="${escapeHtml(c.state || '')}">
          </div>
          <div class="form-group">
            <label for="col-country">Country</label>
            <input type="text" id="col-country" class="form-control" maxlength="100" value="${escapeHtml(c.country || 'India')}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="col-contact">Contact Person</label>
            <input type="text" id="col-contact" class="form-control" maxlength="100" value="${escapeHtml(c.contact_person || '')}">
          </div>
          <div class="form-group">
            <label for="col-email">Contact Email</label>
            <input type="email" id="col-email" class="form-control" maxlength="150" value="${escapeHtml(c.contact_email || '')}">
          </div>
          <div class="form-group">
            <label for="col-phone">Contact Phone</label>
            <input type="tel" id="col-phone" class="form-control" maxlength="30" value="${escapeHtml(c.contact_phone || '')}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="col-tier">Tier</label>
            <select id="col-tier" class="form-control">
              <option value="1" ${c.tier === 1 ? 'selected' : ''}>Tier 1 (Premier)</option>
              <option value="2" ${c.tier === 2 ? 'selected' : ''}>Tier 2 (Good)</option>
              <option value="3" ${c.tier === 3 ? 'selected' : ''}>Tier 3 (Standard)</option>
            </select>
          </div>
          <div class="form-group">
            <label for="col-active" style="display: flex; align-items: center; gap: var(--space-2); cursor: pointer;">
              <input type="checkbox" id="col-active" ${c.is_active ? 'checked' : ''} style="width: auto;">
              <span>Active</span>
            </label>
          </div>
        </div>
      `;

      const confirmed = await new Promise(resolve => {
        openModal({
          title: `Edit College: ${escapeHtml(c.name)}`,
          content,
          actions: [
            { label: 'Cancel', className: 'btn-secondary', onClick: () => resolve(false) },
            { label: 'Save Changes', className: 'btn-primary', primary: true, onClick: () => resolve(true) },
          ],
        });
      });

      if (!confirmed) return;

      const payload = {
        name: document.getElementById('col-name').value.trim(),
        code: document.getElementById('col-code').value.trim().toUpperCase(),
        city: document.getElementById('col-city').value.trim() || null,
        state: document.getElementById('col-state').value.trim() || null,
        country: document.getElementById('col-country').value.trim() || 'India',
        contact_person: document.getElementById('col-contact').value.trim() || null,
        contact_email: document.getElementById('col-email').value.trim() || null,
        contact_phone: document.getElementById('col-phone').value.trim() || null,
        tier: parseInt(document.getElementById('col-tier').value),
        is_active: document.getElementById('col-active').checked,
      };

      if (!payload.name || !payload.code) {
        showToast('Name and code are required', 'error');
        return;
      }

      const result = await collegesApi.update(id, payload);
      if (result.ok) {
        showToast('College updated successfully', 'success');
        loadData();
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function deleteCollege(id) {
    const confirmed = await confirmDialog(
      'Are you sure you want to delete this college? This action cannot be undone.',
      'Delete College',
      { danger: true }
    );

    if (!confirmed) return;

    try {
      const result = await collegesApi.delete(id);
      if (result.ok) {
        showToast('College deleted', 'success');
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
      const result = await collegesApi.update(id, { is_active: isActive });
      if (!result.ok) {
        throw new Error(result.error);
      }
      showToast(`College ${isActive ? 'activated' : 'deactivated'}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
      // Revert checkbox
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
    addCollege,
  };
}