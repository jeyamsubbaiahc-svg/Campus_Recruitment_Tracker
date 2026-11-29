/**
 * Excel Import/Export Module - SheetJS Wrapper
 * Handles candidate import from Excel and export to Excel
 */

import { showToast } from './toast.js';
import { candidatesApi } from './api.js';

let XLSX = null;
let isLoading = false;
let loadPromise = null;

/**
 * Load SheetJS from local vendor
 */
async function loadSheetJS() {
  if (XLSX) return XLSX;

  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    if (isLoading) {
      while (isLoading) await new Promise(r => setTimeout(r, 50));
      return XLSX;
    }

    isLoading = true;

    try {
      // Check if already loaded globally
      if (window.XLSX) {
        XLSX = window.XLSX;
        return XLSX;
      }

      // Load from local vendor
      await loadScript('vendor/xlsx.full.min.js');
      XLSX = window.XLSX;

      return XLSX;
    } catch (err) {
      console.error('Failed to load SheetJS:', err);
      throw new Error('Failed to load Excel library. Please ensure SheetJS is available.');
    } finally {
      isLoading = false;
    }
  })();

  return loadPromise;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    // Check if already loaded
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

/**
 * Template headers for candidate import
 */
export const IMPORT_TEMPLATE_HEADERS = [
  'full_name',
  'email',
  'phone',
  'college_id',
  'role_id',
  'graduation_year',
  'branch',
  'percentage',
  'cgpa',
  'resume_url',
  'linkedin_url',
  'github_url',
  'portfolio_url',
  'skills',
  'projects',
  'achievements',
  'source',
  'notes',
];

export const IMPORT_TEMPLATE_HEADERS_LABELS = [
  'Full Name *',
  'Email *',
  'Phone',
  'College ID *',
  'Role ID *',
  'Graduation Year *',
  'Branch *',
  'Percentage',
  'CGPA (10 scale)',
  'Resume URL',
  'LinkedIn URL',
  'GitHub URL',
  'Portfolio URL',
  'Skills (comma-separated)',
  'Projects (semicolon-separated: name|description|tech|link)',
  'Achievements (semicolon-separated: title|description|date)',
  'Source',
  'Notes',
];

/**
 * Export candidates to Excel
 */
export async function exportCandidates(candidates, options = {}) {
  await loadSheetJS();

  const {
    filename = `candidates-${new Date().toISOString().split('T')[0]}.xlsx`,
    includeScreening = true,
    includeHistory = false,
  } = options;

  try {
    // Prepare main candidate data
    const mainHeaders = [
      'ID', 'Name', 'Email', 'Phone', 'College', 'Role',
      'Graduation Year', 'Branch', 'Percentage', 'CGPA',
      'Stage', 'AI Score', 'Screening Status',
      'Source', 'Applied Date', 'Last Updated',
      'Resume', 'LinkedIn', 'GitHub', 'Portfolio',
      'Skills', 'Projects', 'Achievements', 'Notes',
    ];

    const mainData = candidates.map(c => [
      c.id,
      c.full_name,
      c.email,
      c.phone || '',
      c.college_name || '',
      c.role_title || '',
      c.graduation_year || '',
      c.branch || '',
      c.percentage !== null ? c.percentage : '',
      c.cgpa !== null ? c.cgpa : '',
      c.stage,
      c.ai_score !== null ? c.ai_score : '',
      c.screening_status || '',
      c.source || '',
      c.created_at ? new Date(c.created_at).toLocaleDateString() : '',
      c.updated_at ? new Date(c.updated_at).toLocaleDateString() : '',
      c.resume_url || '',
      c.linkedin_url || '',
      c.github_url || '',
      c.portfolio_url || '',
      Array.isArray(c.skills) ? c.skills.join(', ') : (c.skills || ''),
      Array.isArray(c.projects) ? c.projects.map(p => p.name || p).join('; ') : (c.projects || ''),
      Array.isArray(c.achievements) ? c.achievements.map(a => a.title || a).join('; ') : (c.achievements || ''),
      c.notes || '',
    ]);

    const wb = XLSX.utils.book_new();
    const wsMain = XLSX.utils.aoa_to_sheet([mainHeaders, ...mainData]);

    // Set column widths
    const colWidths = mainHeaders.map((_, i) => {
      const maxLen = Math.max(
        mainHeaders[i].length,
        ...mainData.map(row => String(row[i] || '').length)
      );
      return { wch: Math.min(Math.max(maxLen + 2, 12), 50) };
    });
    wsMain['!cols'] = colWidths;

    XLSX.utils.book_append_sheet(wb, wsMain, 'Candidates');

    // Add screening details sheet if requested
    if (includeScreening) {
      const screeningHeaders = [
        'Candidate ID', 'Candidate Name', 'Gate', 'Status',
        'Expected', 'Actual', 'Details', 'Screened At',
      ];

      const screeningData = [];
      candidates.forEach(c => {
        if (c.screening_details && Array.isArray(c.screening_details)) {
          c.screening_details.forEach(sd => {
            screeningData.push([
              c.id,
              c.full_name,
              sd.gate,
              sd.passed ? 'Passed' : 'Failed',
              sd.expected || '',
              sd.actual || '',
              sd.details || '',
              sd.screened_at ? new Date(sd.screened_at).toLocaleString() : '',
            ]);
          });
        }
      });

      if (screeningData.length > 0) {
        const wsScreening = XLSX.utils.aoa_to_sheet([screeningHeaders, ...screeningData]);
        wsScreening['!cols'] = screeningHeaders.map(() => ({ wch: 20 }));
        XLSX.utils.book_append_sheet(wb, wsScreening, 'Screening Details');
      }
    }

    // Add stage history sheet if requested
    if (includeHistory) {
      const historyHeaders = [
        'Candidate ID', 'Candidate Name', 'From Stage', 'To Stage',
        'Changed By', 'Changed At', 'Reason',
      ];

      const historyData = [];
      candidates.forEach(c => {
        if (c.stage_history && Array.isArray(c.stage_history)) {
          c.stage_history.forEach(sh => {
            historyData.push([
              c.id,
              c.full_name,
              sh.from_stage || '',
              sh.to_stage,
              sh.changed_by_name || sh.changed_by || '',
              sh.created_at ? new Date(sh.created_at).toLocaleString() : '',
              sh.reason || '',
            ]);
          });
        }
      });

      if (historyData.length > 0) {
        const wsHistory = XLSX.utils.aoa_to_sheet([historyHeaders, ...historyData]);
        wsHistory['!cols'] = historyHeaders.map(() => ({ wch: 20 }));
        XLSX.utils.book_append_sheet(wb, wsHistory, 'Stage History');
      }
    }

    // Add summary sheet
    const summaryHeaders = ['Metric', 'Value'];
    const summaryData = [
      ['Total Candidates', candidates.length],
      ['Export Date', new Date().toLocaleString()],
      ['Applied', candidates.filter(c => c.stage === 'applied').length],
      ['Screened', candidates.filter(c => c.stage === 'screened').length],
      ['Test Sent', candidates.filter(c => c.stage === 'test_sent').length],
      ['Test Completed', candidates.filter(c => c.stage === 'test_completed').length],
      ['Interview Scheduled', candidates.filter(c => c.stage === 'interview_scheduled').length],
      ['Interviewed', candidates.filter(c => c.stage === 'interviewed').length],
      ['Selected', candidates.filter(c => c.stage === 'selected').length],
      ['Offer Sent', candidates.filter(c => c.stage === 'offer_sent').length],
      ['Joined', candidates.filter(c => c.stage === 'joined').length],
      ['Dropped', candidates.filter(c => c.stage === 'dropped').length],
      ['Average AI Score', candidates.filter(c => c.ai_score !== null).reduce((a, c) => a + c.ai_score, 0) / Math.max(1, candidates.filter(c => c.ai_score !== null).length)],
    ];

    const wsSummary = XLSX.utils.aoa_to_sheet([summaryHeaders, ...summaryData]);
    wsSummary['!cols'] = [{ wch: 30 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    // Write file
    XLSX.writeFile(wb, filename);

    showToast(`Exported ${candidates.length} candidates to ${filename}`, 'success');
    return true;
  } catch (err) {
    console.error('Export failed:', err);
    showToast('Export failed: ' + err.message, 'error');
    throw err;
  }
}

/**
 * Generate import template
 */
export async function generateImportTemplate(options = {}) {
  await loadSheetJS();

  const {
    filename = 'candidate-import-template.xlsx',
    includeSample = true,
  } = options;

  try {
    const wb = XLSX.utils.book_new();

    // Main template sheet
    const wsTemplate = XLSX.utils.aoa_to_sheet([
      IMPORT_TEMPLATE_HEADERS_LABELS,
      ...(includeSample ? [
        [
          'John Doe',
          'john.doe@example.com',
          '+91-9876543210',
          '1', // college_id
          '1', // role_id
          '2025',
          'Computer Science',
          '85.5',
          '8.8',
          'https://example.com/resume.pdf',
          'https://linkedin.com/in/johndoe',
          'https://github.com/johndoe',
          'https://johndoe.dev',
          'JavaScript, React, Node.js, Python',
          'E-commerce App|Full stack MERN app with payment integration|React, Node.js, MongoDB|https://github.com/johndoe/ecommerce;Task Manager|Real-time task management with WebSockets|React, Socket.io|https://github.com/johndoe/taskmanager',
          'Hackathon Winner|Won 1st place in College Hackathon 2024|2024-03-15;Dean\'s List|Academic excellence for 3 consecutive semesters|2023-12-01',
          'Career Fair',
          'Strong candidate with good projects',
        ],
      ] : []),
    ]);

    // Set column widths
    wsTemplate['!cols'] = IMPORT_TEMPLATE_HEADERS.map(() => ({ wch: 25 }));

    XLSX.utils.book_append_sheet(wb, wsTemplate, 'Import Template');

    // Instructions sheet
    const instructions = [
      ['Candidate Import Template - Instructions'],
      [''],
      ['Required Fields (marked with *):'],
      ['- Full Name: Candidate\'s full name'],
      ['- Email: Valid email address (used for login/notifications)'],
      ['- College ID: ID of the college from the Colleges list'],
      ['- Role ID: ID of the role from the Roles list'],
      ['- Graduation Year: 4-digit year (e.g., 2025)'],
      ['- Branch: Engineering branch (e.g., Computer Science, ECE)'],
      [''],
      ['Optional Fields:'],
      ['- Phone: Contact number with country code'],
      ['- Percentage: Academic percentage (0-100)'],
      ['- CGPA: Cumulative GPA on 10-point scale'],
      ['- Resume/LinkedIn/GitHub/Portfolio: Valid URLs'],
      ['- Skills: Comma-separated list'],
      ['- Projects: Semicolon-separated, each project as "Name|Description|Tech Stack|Link"'],
      ['- Achievements: Semicolon-separated, each as "Title|Description|YYYY-MM-DD"'],
      ['- Source: Application source (e.g., Career Fair, Referral, Online)'],
      ['- Notes: Any additional notes'],
      [''],
      ['Important Notes:'],
      ['1. Do not modify the header row (row 1)'],
      ['2. College ID and Role ID must exist in the system'],
      ['3. Email must be unique - duplicates will be skipped'],
      ['4. Date format for achievements: YYYY-MM-DD'],
      ['5. Maximum 1000 rows per import'],
      ['6. Save as .xlsx format before importing'],
    ];

    const wsInstructions = XLSX.utils.aoa_to_sheet(instructions);
    wsInstructions['!cols'] = [{ wch: 80 }];
    XLSX.utils.book_append_sheet(wb, wsInstructions, 'Instructions');

    // Colleges reference sheet
    try {
      const collegesData = await candidatesApi.getCollegesForImport();
      if (collegesData.ok && collegesData.colleges) {
        const collegeHeaders = ['College ID', 'Name', 'Code', 'City', 'Tier'];
        const collegeData = collegesData.colleges.map(c => [
          c.id, c.name, c.code, c.city, `Tier ${c.tier}`
        ]);
        const wsColleges = XLSX.utils.aoa_to_sheet([collegeHeaders, ...collegeData]);
        wsColleges['!cols'] = collegeHeaders.map(() => ({ wch: 25 }));
        XLSX.utils.book_append_sheet(wb, wsColleges, 'Colleges Reference');
      }
    } catch (e) {
      console.warn('Could not load colleges for template');
    }

    // Roles reference sheet
    try {
      const rolesData = await candidatesApi.getRolesForImport();
      if (rolesData.ok && rolesData.roles) {
        const roleHeaders = ['Role ID', 'Title', 'Department', 'Min %', 'Min CGPA', 'Allowed Branches'];
        const roleData = rolesData.roles.map(r => [
          r.id, r.title, r.department || '',
          r.min_percentage !== null ? r.min_percentage : '',
          r.min_cgpa !== null ? r.min_cgpa : '',
          Array.isArray(r.allowed_branches) ? r.allowed_branches.join(', ') : (r.allowed_branches || ''),
        ]);
        const wsRoles = XLSX.utils.aoa_to_sheet([roleHeaders, ...roleData]);
        wsRoles['!cols'] = roleHeaders.map(() => ({ wch: 25 }));
        XLSX.utils.book_append_sheet(wb, wsRoles, 'Roles Reference');
      }
    } catch (e) {
      console.warn('Could not load roles for template');
    }

    XLSX.writeFile(wb, filename);

    showToast(`Template generated: ${filename}`, 'success');
    return true;
  } catch (err) {
    console.error('Template generation failed:', err);
    showToast('Template generation failed: ' + err.message, 'error');
    throw err;
  }
}

/**
 * Parse imported Excel file
 */
export async function parseImportFile(file) {
  await loadSheetJS();

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = e => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });

        // Get first sheet
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];

        // Convert to JSON
        const json = XLSX.utils.sheet_to_json(worksheet, {
          header: 1,
          defval: '',
          raw: false,
        });

        if (json.length < 2) {
          reject(new Error('File is empty or has no data rows'));
          return;
        }

        // Validate headers
        const headers = json[0].map(h => String(h).toLowerCase().trim());
        const requiredHeaders = ['full name', 'email', 'college id', 'role id', 'graduation year', 'branch'];
        const missing = requiredHeaders.filter(rh => !headers.some(h => h.includes(rh.replace(' ', ''))));

        if (missing.length > 0) {
          reject(new Error(`Missing required columns: ${missing.join(', ')}`));
          return;
        }

        // Parse rows
        const candidates = [];
        const errors = [];

        for (let i = 1; i < json.length; i++) {
          const row = json[i];
          if (!row || row.every(cell => !cell)) continue; // Skip empty rows

          const candidate = parseRow(row, headers, i + 1);
          if (candidate.errors.length > 0) {
            errors.push({ row: i + 1, errors: candidate.errors, data: row });
          } else {
            candidates.push(candidate.data);
          }
        }

        resolve({ candidates, errors, totalRows: json.length - 1 });
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}

function parseRow(row, headers, rowNum) {
  const errors = [];
  const data = {};

  // Helper to get cell value by header name (flexible matching)
  const getCell = (names) => {
    for (const name of names) {
      const idx = headers.findIndex(h => h.includes(name.toLowerCase().replace(' ', '')));
      if (idx >= 0 && row[idx] !== undefined && row[idx] !== '') {
        return String(row[idx]).trim();
      }
    }
    return null;
  };

  // Required fields
  data.full_name = getCell(['full name', 'name']);
  if (!data.full_name) errors.push('Full name is required');

  data.email = getCell(['email']);
  if (!data.email) errors.push('Email is required');
  else if (!isValidEmail(data.email)) errors.push('Invalid email format');

  const collegeId = getCell(['college id', 'collegeid']);
  if (!collegeId) errors.push('College ID is required');
  else data.college_id = parseInt(collegeId);

  const roleId = getCell(['role id', 'roleid']);
  if (!roleId) errors.push('Role ID is required');
  else data.role_id = parseInt(roleId);

  const gradYear = getCell(['graduation year', 'graduationyear', 'year']);
  if (!gradYear) errors.push('Graduation year is required');
  else {
    const year = parseInt(gradYear);
    if (isNaN(year) || year < 2020 || year > 2030) {
      errors.push('Invalid graduation year (2020-2030)');
    }
    data.graduation_year = year;
  }

  data.branch = getCell(['branch']);
  if (!data.branch) errors.push('Branch is required');

  // Optional fields
  data.phone = getCell(['phone', 'mobile', 'contact']);
  data.percentage = parseFloat(getCell(['percentage', 'percent', '%']));
  if (data.percentage !== null && (isNaN(data.percentage) || data.percentage < 0 || data.percentage > 100)) {
    errors.push('Percentage must be 0-100');
    data.percentage = null;
  }

  data.cgpa = parseFloat(getCell(['cgpa', 'gpa']));
  if (data.cgpa !== null && (isNaN(data.cgpa) || data.cgpa < 0 || data.cgpa > 10)) {
    errors.push('CGPA must be 0-10');
    data.cgpa = null;
  }

  data.resume_url = getCell(['resume url', 'resume', 'resumelink']);
  data.linkedin_url = getCell(['linkedin url', 'linkedin', 'linkedinlink']);
  data.github_url = getCell(['github url', 'github', 'githublink']);
  data.portfolio_url = getCell(['portfolio url', 'portfolio', 'portfoliolink']);

  // Validate URLs
  ['resume_url', 'linkedin_url', 'github_url', 'portfolio_url'].forEach(field => {
    if (data[field] && !isValidUrl(data[field])) {
      errors.push(`Invalid ${field.replace('_', ' ')}`);
      data[field] = null;
    }
  });

  // Skills
  const skillsStr = getCell(['skills', 'skill']);
  if (skillsStr) {
    data.skills = skillsStr.split(',').map(s => s.trim()).filter(s => s);
  }

  // Projects
  const projectsStr = getCell(['projects', 'project']);
  if (projectsStr) {
    data.projects = projectsStr.split(';').map(p => {
      const parts = p.split('|').map(s => s.trim());
      return {
        name: parts[0] || '',
        description: parts[1] || '',
        tech_stack: parts[2] || '',
        link: parts[3] || '',
      };
    }).filter(p => p.name);
  }

  // Achievements
  const achievementsStr = getCell(['achievements', 'achievement']);
  if (achievementsStr) {
    data.achievements = achievementsStr.split(';').map(a => {
      const parts = a.split('|').map(s => s.trim());
      return {
        title: parts[0] || '',
        description: parts[1] || '',
        date: parts[2] || '',
      };
    }).filter(a => a.title);
  }

  data.source = getCell(['source']) || 'Import';
  data.notes = getCell(['notes', 'note', 'remarks']);

  return { data, errors };
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidUrl(url) {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Import candidates from parsed data
 */
export async function importCandidates(candidates, options = {}) {
  const {
    onProgress,
    skipDuplicates = true,
    runScreening = true,
  } = options;

  const results = {
    success: 0,
    failed: 0,
    skipped: 0,
    errors: [],
  };

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];

    if (onProgress) {
      onProgress(i + 1, candidates.length, candidate.full_name);
    }

    try {
      const result = await candidatesApi.create({
        ...candidate,
        run_screening: runScreening,
      });

      if (result.ok) {
        results.success++;
      } else if (result.error?.includes('duplicate') || result.error?.includes('unique')) {
        results.skipped++;
        if (!skipDuplicates) {
          results.errors.push({ candidate: candidate.full_name, error: result.error });
        }
      } else {
        results.failed++;
        results.errors.push({ candidate: candidate.full_name, error: result.error });
      }
    } catch (err) {
      results.failed++;
      results.errors.push({ candidate: candidate.full_name, error: err.message });
    }
  }

  return results;
}

/**
 * Create file input for import
 */
export function createFileInput(accept = '.xlsx,.xls,.csv') {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.style.display = 'none';
  document.body.appendChild(input);
  return input;
}

/**
 * Trigger file download
 */
export function downloadFile(content, filename, mimeType = 'application/octet-stream') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export { loadSheetJS };