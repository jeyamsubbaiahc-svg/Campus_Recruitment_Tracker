/**
 * Modal Dialog System
 */

let modalOverlay = null;
let modalTitle = null;
let modalBody = null;
let modalFooter = null;
let previousActiveElement = null;
let focusableElements = [];

/**
 * Initialize modal references
 */
function initModalElements() {
  if (!modalOverlay) {
    modalOverlay = document.getElementById('modal-overlay');
    modalTitle = document.getElementById('modal-title');
    modalBody = document.getElementById('modal-body');
    modalFooter = document.getElementById('modal-footer');
  }
}

/**
 * Open a modal dialog
 * @param {Object} options - Modal options
 * @param {string} options.title - Modal title
 * @param {string|HTMLElement} options.content - Modal body content (HTML string or element)
 * @param {Array} options.actions - Footer actions [{ label, className, onClick, primary }]
 * @param {boolean} options.closable - Whether modal can be closed (default: true)
 * @param {Function} options.onClose - Callback when modal closes
 */
export function openModal(options = {}) {
  initModalElements();

  const {
    title = '',
    content = '',
    actions = [],
    closable = true,
    onClose,
  } = options;

  // Store previously focused element
  previousActiveElement = document.activeElement;

  // Set title
  modalTitle.textContent = title;

  // Set content
  if (typeof content === 'string') {
    modalBody.innerHTML = content;
  } else if (content instanceof HTMLElement) {
    modalBody.innerHTML = '';
    modalBody.appendChild(content);
  }

  // Set footer actions
  modalFooter.innerHTML = '';
  if (actions.length > 0) {
    actions.forEach((action, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn ${action.className || 'btn-secondary'} ${action.primary ? 'btn-primary' : ''}`;
      btn.textContent = action.label;
      if (action.onClick) {
        btn.addEventListener('click', () => {
          if (action.onClick() !== false) {
            closeModal();
          }
        });
      }
      modalFooter.appendChild(btn);
    });
  }

  // Show modal
  modalOverlay.hidden = false;

  // Focus management
  const focusable = getFocusableElements();
  focusableElements = focusable;
  if (focusable.length > 0) {
    focusable[0].focus();
  } else {
    modalCloseBtn?.focus();
  }

  // Trap focus
  document.addEventListener('keydown', handleKeydown);

  // Store close callback
  modalOverlay.dataset.onClose = onClose ? '1' : '0';
  modalOverlay._onCloseCallback = onClose;

  // Prevent body scroll
  document.body.style.overflow = 'hidden';
}

/**
 * Close the modal
 */
export function closeModal() {
  initModalElements();

  if (modalOverlay.hidden) return;

  modalOverlay.hidden = true;

  // Restore focus
  if (previousActiveElement) {
    previousActiveElement.focus();
  }

  // Cleanup
  document.removeEventListener('keydown', handleKeydown);
  document.body.style.overflow = '';

  // Call close callback
  if (modalOverlay._onCloseCallback) {
    modalOverlay._onCloseCallback();
    modalOverlay._onCloseCallback = null;
  }

  // Clear content
  modalBody.innerHTML = '';
  modalFooter.innerHTML = '';
}

/**
 * Get focusable elements within modal
 */
function getFocusableElements() {
  const selector = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
  return Array.from(modalOverlay.querySelectorAll(selector))
    .filter(el => !el.disabled && el.offsetParent !== null);
}

/**
 * Handle keydown for focus trapping and escape
 */
function handleKeydown(e) {
  if (e.key === 'Escape') {
    closeModal();
    return;
  }

  if (e.key !== 'Tab') return;

  const focusable = focusableElements;
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (e.shiftKey) {
    if (document.activeElement === first) {
      e.preventDefault();
      last.focus();
    }
  } else {
    if (document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}

/**
 * Confirm dialog helper
 */
export function confirmDialog(message, title = 'Confirm', options = {}) {
  return new Promise(resolve => {
    openModal({
      title,
      content: `<p>${escapeHtml(message)}</p>`,
      actions: [
        {
          label: options.cancelLabel || 'Cancel',
          className: 'btn-secondary',
          onClick: () => resolve(false),
        },
        {
          label: options.confirmLabel || 'Confirm',
          className: options.danger ? 'btn-danger' : 'btn-primary',
          primary: !options.danger,
          onClick: () => resolve(true),
        },
      ],
    });
  });
}

/**
 * Alert dialog helper
 */
export function alertDialog(message, title = 'Notice', options = {}) {
  return new Promise(resolve => {
    openModal({
      title,
      content: `<p>${escapeHtml(message)}</p>`,
      actions: [
        {
          label: options.okLabel || 'OK',
          className: 'btn-primary',
          primary: true,
          onClick: () => resolve(true),
        },
      ],
    });
  });
}

/**
 * Prompt dialog helper
 */
export function promptDialog(message, title = 'Input', defaultValue = '', options = {}) {
  return new Promise(resolve => {
    const inputId = `prompt-input-${Date.now()}`;
    const content = `
      <p>${escapeHtml(message)}</p>
      <div class="form-group">
        <input type="${options.type || 'text'}" id="${inputId}" class="form-control" value="${escapeHtml(defaultValue)}" ${options.required ? 'required' : ''} autofocus>
      </div>
    `;

    openModal({
      title,
      content,
      actions: [
        {
          label: options.cancelLabel || 'Cancel',
          className: 'btn-secondary',
          onClick: () => resolve(null),
        },
        {
          label: options.confirmLabel || 'OK',
          className: 'btn-primary',
          primary: true,
          onClick: () => {
            const input = document.getElementById(inputId);
            if (input.checkValidity()) {
              resolve(input.value);
              return true;
            } else {
              input.reportValidity();
              return false;
            }
          },
        },
      ],
    });
  });
}

/**
 * Escape HTML
 */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}