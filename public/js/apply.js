/**
 * Public Apply Page Module
 * Handles candidate application form with validation and file upload
 */

import { candidatesApi } from './api.js';
import { showToast } from './toast.js';
import { openModal } from './modal.js';

let destroyCallbacks = [];
let colleges = [];
let roles = [];
let selectedRole = null;
let resumeFile = null;

/**
 * Initialize apply page
 */
export function initApplyPage() {
  destroyCallbacks = [];

  loadReferenceData();
  bindFormEvents();
  bindFileUpload();
  initConsentCheckbox();
}

async function loadReferenceData() {
  try {
    const [collegesRes, rolesRes] = await Promise.all([
      candidatesApi.getCollegesForApply(),
      candidatesApi.getRolesForApply(),
    ]);

    if (collegesRes.ok) colleges = collegesRes.colleges || [];
    if (rolesRes.ok) roles = rolesRes.roles || [];

    populateCollegeSelect();
    populateRoleSelect();
  } catch (err) {
    console.error('Failed to load reference data:', err);
    showToast('Failed to load form data. Please refresh.', 'error');
  }
}

function populateCollegeSelect() {
  const select = document.getElementById('college_id');
  if (!select) return;

  select.innerHTML = '<option value="">Select College *</option>' +
    colleges.map(c => `<option value="${c.id}">${escapeHtml(c.name)} (${escapeHtml(c.code)})</option>`).join('');
}

function populateRoleSelect() {
  const select = document.getElementById('role_id');
  if (!select) return;

  select.innerHTML = '<option value="">Select Role *</option>' +
    roles.map(r => `<option value="${r.id}" data-min-percent="${r.min_percentage || ''}" data-min-cgpa="${r.min_cgpa || ''}" data-branches="${escapeHtml(JSON.stringify(r.allowed_branches || []))}">${escapeHtml(r.title)}</option>`).join('');
}

function bindFormEvents() {
  const form = document.getElementById('apply-form');
  if (!form) return;

  // Role change - show eligibility
  const roleSelect = document.getElementById('role_id');
  roleSelect?.addEventListener('change', () => {
    const option = roleSelect.options[roleSelect.selectedIndex];
    selectedRole = option.value ? {
      id: parseInt(option.value),
      minPercentage: option.dataset.minPercent ? parseFloat(option.dataset.minPercent) : null,
      minCgpa: option.dataset.minCgpa ? parseFloat(option.dataset.minCgpa) : null,
      allowedBranches: option.dataset.branches ? JSON.parse(option.dataset.branches) : [],
    } : null;
    updateEligibilityDisplay();
    validatePercentageCgpa();
  });

  // Percentage/CGPA validation
  ['percentage', 'cgpa'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', validatePercentageCgpa);
  });

  // Branch validation
  document.getElementById('branch')?.addEventListener('input', validateBranch);

  // Form submit
  form.addEventListener('submit', handleSubmit);

  // Real-time validation
  form.querySelectorAll('input[required], select[required], textarea[required]').forEach(input => {
    input.addEventListener('blur', () => validateField(input));
    input.addEventListener('input', () => clearFieldError(input));
  });

  // Email format validation
  document.getElementById('email')?.addEventListener('blur', e => {
    if (e.target.value && !isValidEmail(e.target.value)) {
      showFieldError(e.target, 'Please enter a valid email address');
    }
  });

  // Phone format
  document.getElementById('phone')?.addEventListener('input', e => {
    e.target.value = formatPhone(e.target.value);
  });
}

function bindFileUpload() {
  const dropZone = document.getElementById('resume-dropzone');
  const fileInput = document.getElementById('resume_file');
  const fileName = document.getElementById('resume-filename');
  const removeBtn = document.getElementById('resume-remove');

  if (!dropZone || !fileInput) return;

  // Click to upload
  dropZone.addEventListener('click', () => fileInput.click());

  // Drag and drop
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, preventDefaults, false);
    document.body.addEventListener(eventName, preventDefaults, false);
  });

  ['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, highlight, false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, unhighlight, false);
  });

  dropZone.addEventListener('drop', handleDrop, false);

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) {
      handleFile(fileInput.files[0]);
    }
  });

  removeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    clearFile();
  });

  function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  function highlight() { dropZone.classList.add('drag-over'); }
  function unhighlight() { dropZone.classList.remove('drag-over'); }

  function handleDrop(e) {
    const dt = e.dataTransfer;
    const file = dt.files[0];
    if (file) handleFile(file);
  }

  function handleFile(file) {
    // Validate file type
    const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowedTypes.includes(file.type)) {
      showToast('Please upload a PDF, DOC, or DOCX file', 'error');
      return;
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      showToast('File size must be less than 5MB', 'error');
      return;
    }

    resumeFile = file;
    fileName.textContent = file.name;
    fileName.style.display = 'inline';
    removeBtn.style.display = 'inline-flex';
    dropZone.classList.add('has-file');
    dropZone.querySelector('.dropzone-text').textContent = 'File selected - click to change';
  }

  function clearFile() {
    resumeFile = null;
    fileInput.value = '';
    fileName.textContent = '';
    fileName.style.display = 'none';
    removeBtn.style.display = 'none';
    dropZone.classList.remove('has-file');
    dropZone.querySelector('.dropzone-text').textContent = 'Drag & drop resume (PDF, DOC, DOCX) or click to browse';
  }
}

function initConsentCheckbox() {
  const consent = document.getElementById('consent');
  const submitBtn = document.getElementById('submit-btn');

  if (consent && submitBtn) {
    consent.addEventListener('change', () => {
      submitBtn.disabled = !consent.checked;
    });
    submitBtn.disabled = !consent.checked;
  }
}

function updateEligibilityDisplay() {
  const container = document.getElementById('eligibility-display');
  if (!container) return;

  if (!selectedRole) {
    container.innerHTML = '';
    return;
  }

  let html = '<div class="eligibility-box"><h4>Eligibility Criteria for this Role</h4><ul>';

  if (selectedRole.minPercentage) {
    html += `<li>Minimum Percentage: <strong>${selectedRole.minPercentage}%</strong></li>`;
  }
  if (selectedRole.minCgpa) {
    html += `<li>Minimum CGPA: <strong>${selectedRole.minCgpa}/10</strong></li>`;
  }
  if (selectedRole.allowedBranches && selectedRole.allowedBranches.length > 0) {
    html += `<li>Allowed Branches: <strong>${selectedRole.allowedBranches.join(', ')}</strong></li>`;
  }

  html += '</ul></div>';
  container.innerHTML = html;
}

function validatePercentageCgpa() {
  const percentageInput = document.getElementById('percentage');
  const cgpaInput = document.getElementById('cgpa');

  if (!selectedRole) return;

  if (selectedRole.minPercentage && percentageInput) {
    const value = parseFloat(percentageInput.value);
    if (!isNaN(value) && value < selectedRole.minPercentage) {
      showFieldError(percentageInput, `Minimum ${selectedRole.minPercentage}% required for this role`);
    } else {
      clearFieldError(percentageInput);
    }
  }

  if (selectedRole.minCgpa && cgpaInput) {
    const value = parseFloat(cgpaInput.value);
    if (!isNaN(value) && value < selectedRole.minCgpa) {
      showFieldError(cgpaInput, `Minimum ${selectedRole.minCgpa} CGPA required for this role`);
    } else {
      clearFieldError(cgpaInput);
    }
  }
}

function validateBranch() {
  const branchInput = document.getElementById('branch');
  if (!branchInput || !selectedRole || !selectedRole.allowedBranches.length) return;

  const branch = branchInput.value.trim();
  const allowed = selectedRole.allowedBranches.map(b => b.toLowerCase());

  if (branch && !allowed.includes(branch.toLowerCase())) {
    showFieldError(branchInput, `This role only accepts: ${selectedRole.allowedBranches.join(', ')}`);
  } else {
    clearFieldError(branchInput);
  }
}

function validateField(input) {
  if (input.required && !input.value.trim()) {
    showFieldError(input, 'This field is required');
    return false;
  }

  // Email validation
  if (input.type === 'email' && input.value && !isValidEmail(input.value)) {
    showFieldError(input, 'Please enter a valid email address');
    return false;
  }

  // Number validation
  if (input.type === 'number') {
    const min = input.min !== '' ? parseFloat(input.min) : null;
    const max = input.max !== '' ? parseFloat(input.max) : null;
    const value = parseFloat(input.value);

    if (!isNaN(value)) {
      if (min !== null && value < min) {
        showFieldError(input, `Minimum value is ${min}`);
        return false;
      }
      if (max !== null && value > max) {
        showFieldError(input, `Maximum value is ${max}`);
        return false;
      }
    }
  }

  clearFieldError(input);
  return true;
}

function clearFieldError(input) {
  input.classList.remove('error');
  const errorEl = input.parentNode?.querySelector('.field-error');
  if (errorEl) errorEl.remove();
}

function showFieldError(input, message) {
  input.classList.add('error');
  clearFieldError(input);

  const errorEl = document.createElement('div');
  errorEl.className = 'field-error';
  errorEl.style.color = 'var(--color-danger)';
  errorEl.style.fontSize = 'var(--font-size-sm)';
  errorEl.style.marginTop = 'var(--space-1)';
  errorEl.textContent = message;
  input.parentNode?.appendChild(errorEl);
}

async function handleSubmit(e) {
  e.preventDefault();

  const form = e.target;
  const submitBtn = document.getElementById('submit-btn');

  // Validate all required fields
  let isValid = true;
  form.querySelectorAll('input[required], select[required], textarea[required]').forEach(input => {
    if (!validateField(input)) isValid = false;
  });

  // Validate consent
  const consent = document.getElementById('consent');
  if (consent && !consent.checked) {
    showToast('You must agree to the privacy policy and terms', 'error');
    isValid = false;
  }

  if (!isValid) {
    showToast('Please fix the errors above', 'error');
    return;
  }

  // Validate eligibility before submit
  if (selectedRole) {
    const percentage = parseFloat(document.getElementById('percentage')?.value);
    const cgpa = parseFloat(document.getElementById('cgpa')?.value);
    const branch = document.getElementById('branch')?.value.trim().toLowerCase();

    if (selectedRole.minPercentage && percentage < selectedRole.minPercentage) {
      showToast(`This role requires minimum ${selectedRole.minPercentage}%`, 'error');
      return;
    }
    if (selectedRole.minCgpa && cgpa < selectedRole.minCgpa) {
      showToast(`This role requires minimum ${selectedRole.minCgpa} CGPA`, 'error');
      return;
    }
    if (selectedRole.allowedBranches.length && branch && !selectedRole.allowedBranches.map(b => b.toLowerCase()).includes(branch)) {
      showToast(`This role only accepts: ${selectedRole.allowedBranches.join(', ')}`, 'error');
      return;
    }
  }

  setLoading(submitBtn, true);

  try {
    // Build form data
    const formData = new FormData();

    // Personal info
    formData.append('full_name', document.getElementById('full_name').value.trim());
    formData.append('email', document.getElementById('email').value.trim());
    formData.append('phone', document.getElementById('phone').value.trim() || '');
    formData.append('college_id', document.getElementById('college_id').value);
    formData.append('role_id', document.getElementById('role_id').value);
    formData.append('graduation_year', document.getElementById('graduation_year').value);
    formData.append('branch', document.getElementById('branch').value.trim());
    formData.append('percentage', document.getElementById('percentage').value || '');
    formData.append('cgpa', document.getElementById('cgpa').value || '');

    // Links
    formData.append('linkedin_url', document.getElementById('linkedin_url').value.trim() || '');
    formData.append('github_url', document.getElementById('github_url').value.trim() || '');
    formData.append('portfolio_url', document.getElementById('portfolio_url').value.trim() || '');

    // Skills, projects, achievements
    formData.append('skills', document.getElementById('skills').value.trim() || '');
    formData.append('projects', document.getElementById('projects').value.trim() || '');
    formData.append('achievements', document.getElementById('achievements').value.trim() || '');

    // Resume file
    if (resumeFile) {
      formData.append('resume_file', resumeFile);
    }

    // Consent
    formData.append('consent', 'true');
    formData.append('source', 'Website');

    const result = await candidatesApi.apply(formData);

    if (result.ok) {
      showSuccessModal(result.candidate);
      form.reset();
      clearFile();
      if (consent) consent.checked = false;
      submitBtn.disabled = true;
    } else {
      throw new Error(result.error || 'Application failed');
    }
  } catch (err) {
    if (err.message.includes('rate limit')) {
      showToast('Too many applications. Please wait before submitting again.', 'error');
    } else if (err.message.includes('duplicate') || err.message.includes('unique')) {
      showToast('An application with this email already exists', 'error');
    } else {
      showToast(err.message, 'error');
    }
  } finally {
    setLoading(submitBtn, false);
  }
}

function showSuccessModal(candidate) {
  const content = `
    <div style="text-align: center; padding: var(--space-4);">
      <div style="width: 80px; height: 80px; border-radius: 50%; background: var(--color-success-bg); display: flex; align-items: center; justify-content: center; margin: 0 auto var(--space-4);">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" stroke-width="2" aria-hidden="true">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
        </svg>
      </div>
      <h3 style="margin: 0 0 var(--space-2);">Application Submitted!</h3>
      <p style="color: var(--color-gray-600); margin: 0 0 var(--space-4);">Thank you for applying, ${escapeHtml(candidate.full_name)}.</p>
      <div style="background: var(--color-gray-50); border-radius: var(--radius-md); padding: var(--space-3); text-align: left;">
        <p style="margin: 0 0 var(--space-2);"><strong>Application ID:</strong> ${candidate.id}</p>
        <p style="margin: 0 0 var(--space-2);"><strong>Role:</strong> ${escapeHtml(candidate.role_title)}</p>
        <p style="margin: 0 0 var(--space-2);"><strong>College:</strong> ${escapeHtml(candidate.college_name)}</p>
        <p style="margin: 0; font-size: var(--font-size-sm); color: var(--color-gray-500);">Your application will go through automated screening. You will receive an email with updates.</p>
      </div>
    </div>
  `;

  openModal({
    title: 'Success',
    content,
    actions: [
      { label: 'Done', className: 'btn-primary', primary: true },
    ],
    showClose: false,
  });
}

function setLoading(btn, loading) {
  if (!btn) return;

  if (loading) {
    btn.disabled = true;
    btn.dataset.originalText = btn.innerHTML;
    btn.innerHTML = `
      <svg class="spinner" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke-opacity="0.25"/>
        <path d="M12 2a10 10 0 0 1 10 10" stroke-opacity="1" stroke-linecap="round"/>
      </svg>
      <span>Submitting...</span>
    `;
  } else {
    btn.disabled = false;
    btn.innerHTML = btn.dataset.originalText || 'Submit Application';
  }
}

function formatPhone(value) {
  const digits = value.replace(/\D/g, '');
  if (digits.length <= 10) return digits;
  return '+' + digits.slice(0, digits.length - 10) + ' ' + digits.slice(-10, -7) + ' ' + digits.slice(-7, -4) + ' ' + digits.slice(-4);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Initialize on load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApplyPage);
} else {
  initApplyPage();
}

export { initApplyPage };