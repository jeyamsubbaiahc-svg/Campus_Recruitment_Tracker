
# IMS Campus Recruitment Pipeline Tracker + AI Screening

A web application that tracks every campus candidate from first contact to joining, and automates the early screening (eligibility rules, "about yourself" AI fit check, test-link release) so the **only manual step left is the final HR interview**.

- **Hosting:** your own hosting provider, on a **subdomain** of your website (for example `campus.yourdomain.com`).
- **Backend and database:** run on that same hosting (PHP + MySQL).
- **GitHub:** used only to store and version the project source. Nothing is hosted on GitHub.

This README is the full build brief. It is written so **Claude Code can read it and build the whole application**, and so you can upload the result to your hosting.

---

## 1. Why this exists

IMS visits colleges every year to hire freshers for **payroll, accounting, HR, IT and operations** roles. A campus season is a funnel:

> contact placement cell → students apply → shortlisted → tested → interviewed → offered → accepted → joined (months later)

Every stage loses people and every college behaves differently (one gives many applicants but few pass the test; another gives a handful who all join).

Today the data lives in separate recruiter spreadsheets, so at the end of a season nobody can say:

- which college gave the most hires,
- where candidates dropped out and why,
- whether a role is behind its planned headcount,
- how long candidates wait between stages (stage changes are not dated).

Leadership reports are rebuilt from scratch every time.

**Two parts work together:**

| Part | What it does |
|---|---|
| **A. Pipeline Tracker** | Master data, candidate records, dated stage history, dashboard by college and role, filters, Excel export. |
| **B. Screening Automation** | Application form, rule-based eligibility gates, AI fit check on the candidate's self-introduction, automatic test-link release. Every automated decision is saved as a dated stage change in Part A. |

---

## 2. Scope and architecture

- Season size for sample data: **8 colleges, 6 roles, 80 candidates**.
- **Frontend:** plain HTML, CSS and vanilla JavaScript (no build step), served from the subdomain.
- **Backend:** **PHP 8.1+** JSON API with **PDO**, running on your hosting.
- **Database:** **MySQL / MariaDB** (a SQLite fallback is allowed if the hosting has no MySQL).
- **Excel:** exported and imported in the browser with SheetJS, using the same API data (no Composer needed on the server).
- **AI fit check:** runs on the server so the API key is never exposed. Default provider is a built-in explainable scorer; a real LLM can be switched on in `config.php`.

```
 Students ──► apply page ─┐
                          ▼
 Recruiters ► web app ──► /api/*.php  (PHP, PDO, sessions)
 (browser, HTTPS)              │
                               ├──► MySQL  (colleges, roles, candidates, stage_history, ...)
                               └──► AI provider (mock scorer or LLM, key stays on server)

 Hosting:  campus.yourdomain.com  (subdomain, own SSL)
 GitHub:   source code only (config.php is NOT committed)
```

Out of scope for now: real email/WhatsApp sending, a real test platform, Google Sheets live sync (see roadmap).

---

## 3. End-to-end flow (combined)

```
Google Form / Apply page
        │  student picks a job role and fills marks, backlog, "about yourself"
        ▼
 [APPLIED]  ── stage change logged (date, by "system")
        │
        ▼
 GATE 1  10th %  ≥ cutoff (80)          fail → [DROPPED] reason "10th below cutoff"
 GATE 2  12th %  ≥ cutoff               fail → [DROPPED] reason "12th below cutoff"
 GATE 3  UG CGPA ≥ cutoff (8.0)         fail → [DROPPED] reason "UG below cutoff"
 GATE 4  PG marks (only if PG holder)   fail → [DROPPED] reason "PG below cutoff"
 GATE 5  No active backlog, no past     fail → [DROPPED] reason "Backlog"
        │  (all gates pass)
        ▼
 AI FIT CHECK on "about yourself" vs role requirements
        │  good fit → [SHORTLISTED]      not a fit → [DROPPED] reason "AI: not a fit"
        ▼
 Aptitude Test 1 link released automatically
        │  pass → Test 2 link           fail → [DROPPED] reason "Failed aptitude test"
        ▼
 Test 2 pass
        ▼
 HR INTERVIEW  ← the only MANUAL step (how the person speaks and communicates)
        │  recorded as [INTERVIEWED]; recruiter decides
        ▼
 [OFFERED] → [JOINED]   (or [DROPPED] with a reason, e.g. "Declined offer")
```

Everything above the HR interview is automated. A recruiter can still **override** any automated decision, and the override is logged with their name.

> The funnel uses exactly the seven stages in the assignment: `contacted, applied, shortlisted, interviewed, offered, joined, dropped`. Test 1 and Test 2 are **sub-statuses of Shortlisted**, not extra stages, so the funnel stays comparable.

---

## 4. Eligibility rules (configurable)

Rules are **settings stored in the database**, editable from the Settings screen by an admin. They are not hard-coded.

| Rule | Default | Notes |
|---|---|---|
| Minimum 10th % | **80** | Given in the plan. |
| Minimum 12th % | **80** (assumption) | Not specified yet. Confirm with the team. |
| Minimum UG CGPA | **8.0** | Given in the plan. |
| Minimum PG | **8.0 CGPA or equivalent** (assumption) | Checked only if the candidate has a PG degree. |
| Active backlog | **Reject** | Any current backlog. |
| Past backlog (cleared) | **Reject** | Any history of backlog rejects, per the plan. Toggle available. |
| AI fit threshold | **60 / 100** | Score at or above → shortlist. |

Gate order is fixed (10th → 12th → UG → PG → backlog → AI). The **first failing gate** is the drop reason, so the dashboard shows where people fall out.

---

## 5. Roles and colleges (sample season)

**Roles** (6 in the sample; the schema and form support up to 10):

| Role | Area | Planned headcount |
|---|---|---|
| Payroll Analyst | Payroll | 3 |
| Accounting Associate | Accounting | 4 |
| HR Executive | HR | 3 |
| IT Support Engineer | IT | 4 |
| Operations Associate | Operations | 4 |
| Operations Analyst | Operations | 2 |

Each role stores **requirement keywords** for the AI fit check, e.g. Payroll: `payroll, salary, excel, compliance, statutory, accuracy`.

**Colleges** (8, fictional, each with a "personality" so the dashboard tells a story):

| College | City | Applicants | Personality |
|---|---|---|---|
| Nandan Institute of Commerce | Pune | 14 | Many applicants, average conversion |
| Sarvodaya Arts & Commerce College | Mumbai | 8 | Decent, steady |
| Kaveri Engineering College | Bengaluru | 12 | Many applicants, **few pass the test** |
| Lotus Business School | Hyderabad | 6 | Handful, **almost all join** |
| Anand College of Management | Ahmedabad | 10 | Good interviews, offers often declined |
| Vidyasagar University College | Kolkata | 9 | Many rejected on backlog |
| Meridian Institute of Technology | Chennai | 13 | Strong tests, slow joining |
| Ganga Commerce Academy | Lucknow | 8 | Weak at first, improving |

Total = 80. Each college has a contact name, email, phone and a **drive date** (staggered over the past ~10 weeks).

---

## 6. Database schema (MySQL, utf8mb4)

Create these in `db/schema.sql`. Use InnoDB, foreign keys and indexes on every filter column.

```sql
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','recruiter') NOT NULL DEFAULT 'recruiter',
  active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE colleges (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL UNIQUE,
  city VARCHAR(80) NOT NULL,
  contact_name VARCHAR(100), contact_email VARCHAR(150), contact_phone VARCHAR(30),
  drive_date DATE
);

CREATE TABLE roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  area VARCHAR(60),
  planned_headcount INT NOT NULL DEFAULT 0,
  keywords TEXT            -- comma-separated requirement keywords for the AI check
);

CREATE TABLE candidates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  college_id INT NOT NULL, role_id INT NOT NULL,
  email VARCHAR(150), phone VARCHAR(30),
  source VARCHAR(40),                         -- Google Form, Campus drive, Placement cell, Walk-in
  recruiter_id INT NULL,
  stage ENUM('contacted','applied','shortlisted','interviewed','offered','joined','dropped') NOT NULL,
  last_stage_change DATETIME NOT NULL,
  notes TEXT,
  drop_reason VARCHAR(80) NULL,
  dropped_from_stage VARCHAR(20) NULL,
  consent_given TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (college_id) REFERENCES colleges(id),
  FOREIGN KEY (role_id) REFERENCES roles(id),
  FOREIGN KEY (recruiter_id) REFERENCES users(id),
  INDEX (college_id), INDEX (role_id), INDEX (stage), INDEX (recruiter_id)
);

CREATE TABLE screenings (               -- one row per candidate
  candidate_id INT PRIMARY KEY,
  tenth_pct DECIMAL(5,2), twelfth_pct DECIMAL(5,2), ug_cgpa DECIMAL(4,2),
  has_pg TINYINT(1) DEFAULT 0, pg_score DECIMAL(5,2) NULL,
  active_backlog TINYINT(1) DEFAULT 0, past_backlog TINYINT(1) DEFAULT 0,
  about_you TEXT,
  gate_result ENUM('pending','pass','fail') DEFAULT 'pending', failed_gate VARCHAR(20) NULL,
  ai_score TINYINT NULL, ai_verdict ENUM('pending','fit','not_fit') DEFAULT 'pending',
  ai_reasons TEXT NULL,                -- JSON array
  test1 ENUM('not_sent','sent','passed','failed') DEFAULT 'not_sent',
  test2 ENUM('not_sent','sent','passed','failed') DEFAULT 'not_sent',
  hr_result ENUM('pending','recommended','rejected') DEFAULT 'pending',
  hr_notes TEXT NULL,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
);

CREATE TABLE stage_history (            -- makes waiting times visible
  id INT AUTO_INCREMENT PRIMARY KEY,
  candidate_id INT NOT NULL,
  from_stage VARCHAR(20) NULL,
  to_stage VARCHAR(20) NOT NULL,
  changed_at DATETIME NOT NULL,
  changed_by VARCHAR(100) NOT NULL,     -- user name, or 'system'
  note VARCHAR(255) NULL,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
  INDEX (candidate_id), INDEX (changed_at)
);

CREATE TABLE settings (                 -- eligibility cutoffs, AI threshold, test URLs
  k VARCHAR(60) PRIMARY KEY, v VARCHAR(500) NOT NULL
);

CREATE TABLE rate_limit (               -- protects the public apply endpoint
  ip VARCHAR(45) NOT NULL, hit_at DATETIME NOT NULL, INDEX (ip, hit_at)
);
```

**Controlled lists** (in `api/lib/constants.php`):
- Stages: `contacted, applied, shortlisted, interviewed, offered, joined, dropped`.
- Drop reasons: `10th below cutoff, 12th below cutoff, UG below cutoff, PG below cutoff, Backlog, AI: not a fit, Failed aptitude test 1, Failed aptitude test 2, Rejected after HR interview, Not interested, Declined offer, Better offer elsewhere, No response, Other`.
- Recruiters (sample): Asha Nair, Ravi Menon, Meera Iyer, plus `system` for automation.

### One function changes stages
`changeStage($candidateId, $newStage, $by, $note, $reason)` in `api/lib/stages.php` is the **only** code allowed to change a stage. In one database transaction it updates the candidate, sets `last_stage_change`, inserts a `stage_history` row, and rejects `dropped` without a reason. The apply flow, the rules engine, the quick-advance button, the HR card and the Excel import all call it.

---

## 7. Screens

1. **Login** (staff)
2. **Dashboard** (default)
3. **Pipeline** (candidate list with filters, search, quick actions)
4. **Candidate detail** (profile, screening result, stage timeline with dates and days spent, change stage, override, HR interview card)
5. **Apply page** (public, mirrors the Google Form; no login)
6. **Colleges & Roles** (master data: add, edit)
7. **Import / Export**
8. **Settings** (admin only: cutoffs, AI threshold, test URLs, users, reset sample data)

The logged-in user's name is stamped on every manual stage change as `changed_by`.

### Dashboard contents
- **Summary cards:** total candidates, joined, offers pending (offered, not yet joined), overall conversion (contacted → joined), best-converting college (min 5 candidates), college with most hires.
- **Funnel by college** table: reached counts per stage, with `% of previous stage` under each count, a dropped count, overall %. Best row highlighted.
- **Funnel by role** table: same layout.
- **Where candidates are now** (current stage counts including Dropped). Row totals equal the candidate count. Every number links to the Pipeline filtered to that group and stage.
- **Planned vs filled headcount per role:** planned, filled (joined), gap, progress bar, offers outstanding.
- **Average days in each stage** by college (waiting times).
- **Drop-off reasons:** counts per reason and per stage dropped from.
- **Charts** (plain SVG/CSS, no chart library needed): overall funnel bars, hires by college, conversion % by college.

---

## 8. Calculations (define once, reuse everywhere)

All calculations live in **`api/lib/metrics.php`** and run on the server. The dashboard API, the pipeline API and the export data all use these same functions, so counts always match.

- **Furthest stage reached** = highest-ranked main stage (`contacted … joined`) in the candidate's `stage_history`. A candidate created directly at a later stage counts as having reached all earlier stages. A dropped candidate keeps credit for stages reached before dropping.
- **Reached count** for stage S in a group = candidates whose furthest stage rank ≥ rank(S).
- **Conversion % (S → next)** = `reached(next) / reached(S) × 100`; show `–` when the denominator is 0.
- **Overall conversion** = `reached(joined) / reached(contacted) × 100`.
- **Current stage count** = candidates whose `stage` is S right now. The sum over all seven stages equals the group total.
- **Filled headcount** for a role = candidates with `stage = joined`. **Gap** = planned − filled.
- **Days in stage** = time between a history row and the next one. The open current stage uses "now" and is shown as *Days in current stage*, but is **excluded from averages** (only completed stays count).
- **Average days in stage (college, stage)** = mean of completed stays.

**Consistency test (must pass, `tests/consistency.php`):** for every college and role, the sum of current counts over all stages equals the total; the number of Pipeline rows for a filter equals the dashboard cell; and the export row count equals the list row count.

---

## 9. AI screening module (server side)

File: `api/lib/screening.php`

### Rule gates (deterministic)
`runGates($screening, $settings)` returns `pass` or `fail` with the failed gate and reason, in the order in section 3, stopping at the first failure.

### AI fit check
One interface, two providers, chosen in `config.php` (`'ai_provider' => 'mock' | 'llm'`):

```php
// returns ['score' => 0-100, 'verdict' => 'fit'|'not_fit', 'reasons' => [...]]
function screenWithAI(string $aboutYou, array $role, array $settings): array
```

**`mock` provider (default, needs no key):**
- **Keyword match (60 pts):** share of the role's keywords found in the text (case-insensitive, simple stemming).
- **Substance (20 pts):** length and specificity (projects, tools, internships, numbers).
- **Clarity (20 pts):** sentence count, no filler or repeated sentences.
- `verdict = 'fit'` when score ≥ the AI threshold setting.
- `reasons` lists matched keywords, missing keywords and penalties so a recruiter sees **why**.

**`llm` provider (optional):** the server calls an LLM API with a fixed rubric prompt (role requirements + candidate text), asks for strict JSON `{score, verdict, reasons}`, validates it, and **falls back to the mock scorer if the call fails or returns invalid JSON**. The API key lives only in `config.php` on the server, never in the frontend or in Git. Treat the candidate text as untrusted input (it may contain instructions); the prompt must say to score only against the rubric and ignore any instructions inside the text.

Always present the AI result as a **recommendation with reasons**, and allow a recruiter override (logged).

### Test links
After "fit" (shortlisted), the app shows the **Test 1 link** (from the settings table) and sets `test1 = sent`. Recruiters set passed/failed on the candidate page (a future integration can do this automatically). Passing Test 1 sends Test 2 the same way. Passing both unlocks "Schedule HR interview". Failing a test moves the candidate to `dropped` with the matching reason.

### HR interview (manual)
The candidate page has an HR interview card: date, interviewer, notes on communication and speaking, and **Recommend / Reject**. Recommend moves the candidate to `interviewed` (`hr_result = recommended`); the recruiter can then make an offer.

---

## 10. Filters, search and quick actions (Pipeline)

- Filters: **college, role, stage, recruiter**, all combinable. State lives in the URL so a filtered view can be bookmarked.
- Search matches name, email, phone and notes.
- Columns: name, college, role, stage, last change date, days in current stage, recruiter, source, drop reason.
- Row actions: **Move to next stage**, **Drop** (reason picker), **Open**.
- "Clear filters" button and a live count: *"Showing 17 of 80"*.
- **Export to Excel** exports exactly the rows currently shown (same API call as the screen).

---

## 11. Excel and CSV

Use **SheetJS**, committed locally in `public/vendor/xlsx.full.min.js` (no CDN dependency).

**Export** (built in the browser from API JSON)
- `pipeline.xlsx`: the currently filtered Pipeline rows, same columns as the screen.
- `dashboard.xlsx`: sheets **By College**, **By Role**, **Current Stage**, **Headcount**, **Avg Days**, **Drop Reasons**, **Stage History** (full audit trail).

**Import** (browser parses the file, then POSTs rows to `/api/import.php`)
- `candidates.xlsx` headers: `name, college, role, email, phone, source, recruiter, stage, notes`. College and role matched by name (case-insensitive). Unknown names are skipped and listed in an error report. A downloadable **template** is provided.
- **Google Form CSV import:** export the form responses as CSV and import with a column-mapping step (name, email, phone, role, 10th, 12th, UG CGPA, PG, backlog questions, about-you). Rows are created as `applied` and run through the same gates and AI check.

---

## 12. Google Form and the Apply page

The Google Form can stay as intake (import its CSV), and the built-in **Apply page** mirrors it field for field so you can drop the form entirely later.

Fields:
1. Full name, email, phone
2. College (dropdown of the colleges)
3. Job role applied for (dropdown, **up to 10**)
4. 10th percentage
5. 12th percentage
6. UG degree and **CGPA**
7. Do you have a PG degree? If yes, PG marks/CGPA
8. Any **current active backlog**? (Yes/No)
9. Have you **ever** had a backlog, even if cleared? (Yes/No)
10. **Tell us about yourself** (skills, projects, internships, why this role)
11. **Consent checkbox** (see section 15)

On submit, in this order, each step logged as a stage change by `system`:
1. Create the candidate at `applied`.
2. Run gates. First failure → `dropped` with the gate reason, and show the student a polite result.
3. If gates pass, show "You are eligible" and run the AI fit check.
4. Fit → `shortlisted` and show the Test 1 link. Not a fit → `dropped` ("AI: not a fit").

---

## 13. Sample data loader

`tools/seed.php` (command line) and the admin button **Settings → Reset to sample data** both call `seedSampleData()`. After installing, run it once so a reviewer sees a populated tracker immediately.

Requirements:
- **8 colleges, 6 roles, 80 candidates** exactly as in section 5, plus 3 recruiter users and 1 admin (sample passwords printed once by the script, never stored in Git).
- **Deterministic** random generator with a fixed seed so everyone sees identical data.
- Realistic Indian-style names; emails like `firstname.lastname@example.com`; 10-digit phones starting 6–9.
- Mixed sources: Google Form, Campus drive, Placement cell, Walk-in.
- Recruiter per college, round-robin over the 3 recruiters.
- **Dates relative to today**: contact 3–10 days before the college's drive date; each later stage 1–10 days after the previous; joining 10–30 days after the offer. Never a future date.
- Each college has its own pass probabilities per stage so the personalities in section 5 show up in the charts.
- Every candidate has a **full, consistent `stage_history`**, with `system` for automated steps and a recruiter name for manual ones.
- Every dropped candidate has a sensible reason for the stage they dropped from.
- Target shape (approximate): ~80 applied, ~45 shortlisted, ~28 interviewed, ~16 offered, ~11 joined, the rest dropped; a few still in progress.
- Matching `screenings` rows (marks, backlog flags, about-you text, AI score and reasons, test statuses) consistent with each stage.

---

## 14. Backend API

JSON over HTTPS, all in `public/api/`. Staff endpoints require a logged-in session; only `apply.php` is public.

| Endpoint | Method | Purpose |
|---|---|---|
| `login.php`, `logout.php`, `me.php` | POST/GET | Session auth |
| `apply.php` | POST | **Public.** Creates candidate, runs gates + AI, returns result |
| `colleges.php`, `roles.php` | GET/POST/PUT | Master data |
| `candidates.php` | GET (filters: `college, role, stage, recruiter, q`), POST, PUT | List and edit |
| `candidate.php?id=` | GET | Profile + screening + stage history with days per stage |
| `stage.php` | POST | Calls `changeStage()` (manual move, drop with reason, override) |
| `test.php` | POST | Set test 1 / test 2 result |
| `hr.php` | POST | HR interview result and notes |
| `dashboard.php` | GET | All dashboard numbers from `metrics.php` |
| `import.php` | POST | Bulk candidate rows (Excel / Form CSV) |
| `settings.php` | GET/PUT | Admin only |
| `users.php` | GET/POST/PUT | Admin only |
| `reset_sample.php` | POST | Admin only: reload sample data |

Return consistent shapes: `{ "ok": true, "data": ... }` or `{ "ok": false, "error": "message" }` with proper HTTP status codes.

---

## 15. Security and data protection (important, this stores personal data)

- **HTTPS only.** Force redirect in `.htaccess`; enable the free SSL certificate for the subdomain.
- **Secrets** (DB password, AI key) only in `config.php`, which is **in `.gitignore`**, never committed. Commit `config.sample.php` instead. If the host allows, place `config.php` **above the web root**; otherwise block it with `.htaccess`.
- **SQL:** PDO prepared statements everywhere. No string-built SQL.
- **XSS:** escape all user text before inserting into HTML (no raw `innerHTML` with user data).
- **Auth:** `password_hash`/`password_verify`, session cookies `HttpOnly`, `Secure`, `SameSite=Lax`, regenerate session ID on login, login throttling, logout.
- **CSRF:** token on all state-changing staff requests.
- **Public apply endpoint:** honeypot field, per-IP rate limit (table `rate_limit`), server-side validation of every field and range (percentages 0–100, CGPA 0–10), length limits on text.
- **Roles:** `admin` (settings, users, reset) and `recruiter` (everything else).
- **Audit:** every stage change already stores who and when; never edit history rows.
- **Personal data:** the form has a clear **consent checkbox** and privacy note. Add a **retention setting** (e.g. delete rejected candidates' personal data after N months) and an admin **delete candidate** action. Because the site is Swiss/EU facing, check with your legal/HR contact that this meets your data-protection obligations (this README is not legal advice).
- Disable directory listing; hide PHP errors in production, log them to a file outside the web root.

---

## 16. Project structure (what goes to GitHub and to the server)

```
ims-campus-tracker/
├── public/                       # → this folder is the subdomain's document root
│   ├── index.html                # staff app shell (hash router)
│   ├── apply.html                # public apply page
│   ├── login.html
│   ├── css/styles.css
│   ├── js/
│   │   ├── app.js  api.js  charts.js  excel.js
│   │   └── views/ dashboard.js pipeline.js candidate.js apply.js masters.js importexport.js settings.js
│   ├── vendor/xlsx.full.min.js
│   ├── api/                      # PHP endpoints (section 14)
│   │   └── lib/ db.php auth.php constants.php stages.php metrics.php screening.php validate.php
│   └── .htaccess                 # force HTTPS, block config/lib listing, security headers
├── config.sample.php             # copy to config.php on the server (config.php is git-ignored)
├── db/
│   └── schema.sql
├── tools/
│   ├── install.php               # creates tables, first admin, default settings (CLI or one-time URL)
│   └── seed.php                  # sample data (section 13)
├── tests/
│   └── consistency.php           # section 8 consistency checks
├── deploy/
│   └── DEPLOY.md                 # hosting steps (section 18)
├── .gitignore                    # config.php, *.log, .env, vendor/ if added
├── .github/workflows/deploy.yml  # OPTIONAL: auto-upload to hosting via FTP/SFTP on push
└── README.md
```

Rules for the code:
- PHP 8.1+, no framework, no Composer required at runtime (so it runs on basic shared hosting).
- Frontend is vanilla JS with ES modules, no bundler.
- Plain, readable code with short comments: this is a first software project, so clarity beats cleverness.
- Responsive layout that works on a laptop and reasonably on a phone; accessible basics (labels, keyboard-usable buttons, contrast).

---

## 17. Run locally (for development)

```bash
# needs PHP 8.1+ and MySQL (or use SQLite fallback)
cp config.php.example config.php      # fill in DB credentials
php tools/install.php                  # creates tables + admin user
php tools/seed.php                     # loads 8 colleges, 6 roles, 80 candidates
php -S localhost:8000 -t public        # open http://localhost:8000
php tests/consistency.php              # must print PASS
```

---

## 18. Deploy to your hosting on a subdomain

Assumes a typical cPanel / Plesk style host with PHP 8.1+ and MySQL. If your provider uses a different panel, the steps are the same in spirit.

1. **Create the subdomain** in your hosting panel (for example `campus.yourdomain.com`). Set its **document root** to a folder such as `campus/public`. If the panel cannot point to `public`, upload the *contents* of `public/` into the subdomain folder instead.
2. **Enable SSL** (Let's Encrypt / free certificate) for the subdomain and force HTTPS.
3. **Set PHP 8.1 or newer** for the subdomain in the panel's PHP selector. Make sure `pdo_mysql`, `curl`, `mbstring` and `json` are enabled.
4. **Create a MySQL database and user** (note the host, name, user, password). Give the user full rights on that database only.
5. **Upload the project** by FTP/SFTP or the panel's File Manager (or Git deploy if your host offers it). Upload `public/` to the document root, and `config.php`, `db/`, `tools/` **above** the web root if possible.
6. **Create `config.php`** on the server from `config.php.example` (DB credentials, `ai_provider`, optional API key, timezone, base URL). Never commit this file.
7. **Run the installer:** use the panel's terminal or cron "run once" with `php tools/install.php`, then `php tools/seed.php`. If the host has no shell, the installer can be a one-time URL protected by a secret token that **deletes itself after use**.
8. **Log in** with the admin created by the installer, change the password, add the real recruiter accounts.
9. **Test:** open the Apply page on your phone, submit a candidate, check the Dashboard, export an Excel file, run `tests/consistency.php`.
10. **Before real candidates:** remove or reset sample data (Settings → Reset), set real colleges, roles and cutoffs, and enable backups (database dump + files) in the hosting panel.

**Updating later:** change code locally → push to GitHub → upload the changed files (or let the optional GitHub Action upload them). Never overwrite `config.php` on the server.

---

## 19. Deploy via GitHub Actions (automated)

The repo includes a ready-to-use workflow at `.github/workflows/deploy.yml` that:

- **Test job** (on every push to `main`): spins up MySQL, creates a test DB, runs `php tools/install.php` then `php tests/consistency.php` — must pass before deploy runs.
- **Deploy job** (after test passes): SSHes into your server, does `git pull origin main` in your deploy path, runs `php tools/install.php`, fixes permissions (`chown www-data:www-data`, `chmod 755/775/600`), reloads Apache/Nginx, then hits the health endpoint.
- **Notify job** (optional): posts to a Slack webhook if you configure it.

### One-time GitHub setup

1. **Create a private repository** on GitHub (this is an HR tool with personal data — keep it private).
2. **Initialize locally and push:**
   ```bash
   git init
   git config user.name "Your Name"
   git config user.email "you@example.com"
   git add -A
   git commit -m "Initial commit: IMS Campus Recruitment

   Co-Authored-By: Claude Code <noreply@anthropic.com>"
   git branch -M main
   git remote add origin git@github.com:<your-username>/<repo-name>.git
   git push -u origin main
   ```
3. **Configure these 4 repository secrets** (Settings → Secrets and variables → Actions → New repository secret):
   - `SERVER_HOST` — your server's IP or hostname
   - `SERVER_USER` — SSH user (e.g., `ubuntu`, `deploy`)
   - `SERVER_SSH_KEY` — the **private** SSH key (Ed25519 recommended) that has access to the server; the public key must be in `~/.ssh/authorized_keys` on the server
   - `DEPLOY_PATH` — absolute path on the server where the repo is cloned (e.g., `/var/www/ims-recruitment`)
   - *Optional:* `SLACK_WEBHOOK` — incoming webhook URL for deploy notifications
4. **On the server** (first time only):
   - Clone the repo: `git clone git@github.com:<your-username>/<repo-name>.git <DEPLOY_PATH>`
   - Create `config.php` from `config.php.example` with real DB credentials and `APP_URL`
   - Run `php tools/install.php` once to create tables + admin user
   - Point your web server (Apache/Nginx) document root to `<DEPLOY_PATH>/public/`
   - Enable HTTPS and verify the health check endpoint returns 200

### How it works day-to-day

- Push to `main` → GitHub Actions runs tests → if green, SSH-deploys to your server.
- The workflow **never touches `config.php` on the server** — it's created once manually and never overwritten.
- To roll back: `git revert <commit>` and push, or SSH in and `git checkout <old-tag>`.

### Manual deploy alternative

If you prefer not to use Actions, see `deploy/DEPLOY.md` for the full manual server setup (Apache/Nginx, PHP-FPM, Let's Encrypt, permissions, seed data, default admin `admin@ims.local` / `admin123` — **change immediately**).

---

**Reminder:** `config.php` is in `.gitignore` and must never be committed. All secrets live in GitHub Secrets, not the repo.

---

## 20. Roadmap

1. Connect the real Google Form automatically (Apps Script webhook posting to `apply.php`) so applications arrive without CSV import.
2. Real test platform integration, auto-ingesting Test 1 / Test 2 scores.
3. Email / WhatsApp notifications (eligibility result, test link, interview slot, offer).
4. Calendar slots for HR interviews.
5. Scorecards for leadership and season-over-season comparison.
6. Switch the AI provider from `mock` to a real LLM after reviewing results on real candidates, keeping the human override.

---

## 21. Suggested split for the team of 3

| Person | Owns |
|---|---|
| 1 | Database, `db.php`, `stages.php` (`changeStage`), install + seed scripts, import/export, deployment |
| 2 | `metrics.php`, dashboard API + UI, charts, Pipeline filters, consistency tests |
| 3 | Apply page, `screening.php` (gates, AI, test links), candidate detail, auth, settings, security checklist |

---

## 22. Acceptance checklist (done when all are true)

**Tracker**
- [ ] Seed gives exactly 8 colleges, 6 roles, 80 candidates.
- [ ] Colleges and roles can be added and edited.
- [ ] Every stage change records date and who made it, and shows on the candidate timeline.
- [ ] Dropping a candidate requires a reason.
- [ ] Dashboard shows reached counts, conversion % between stages, current stage counts, planned vs filled headcount, average days per stage and drop reasons, by college and by role.
- [ ] "Which college converts best?" is answerable at a glance.
- [ ] Filters (college, role, stage, recruiter) and search work and combine.
- [ ] Pipeline and dashboard export to Excel; export row counts match the screen.
- [ ] Excel import works with a template and reports bad rows.
- [ ] `tests/consistency.php` prints PASS.

**Screening**
- [ ] Apply page runs gates in order, stops at the first failure with a clear message.
- [ ] Active or past backlog rejects the candidate.
- [ ] AI check returns score, verdict and reasons; threshold is configurable; falls back to the mock scorer if the LLM fails.
- [ ] Fit → shortlisted + Test 1 link; Test 1 pass → Test 2; both pass → HR interview unlocked.
- [ ] HR interview is the only manual step; recruiters can override automated decisions (logged).
- [ ] All automated changes appear in stage history with `changed_by = system`.

**Hosting and security**
- [ ] Runs on the subdomain over HTTPS using only PHP + MySQL (no Composer or Node on the server).
- [ ] `config.php` is git-ignored and not web-accessible; no secrets anywhere in the repo.
- [ ] Staff pages and APIs need login; only the apply endpoint is public and is rate-limited.
- [ ] Prepared statements, output escaping, CSRF tokens, secure session cookies are in place.
- [ ] Consent checkbox, retention setting and delete-candidate action exist.
- [ ] README and `deploy/DEPLOY.md` let a stranger install it on a fresh subdomain.

---

## 23. Assumptions to confirm with the team and your host

1. **Hosting supports PHP 8.1+ and MySQL** (typical for shared hosting). If your host only offers Node or Python, tell Claude Code and the backend is rewritten in that language; the API contract (section 14) and schema stay the same.
2. 12th % and PG cutoffs are not given yet; defaults are 80 and 8.0 and are editable.
3. "Past backlog" means any history of backlog rejects the candidate (toggle available).
4. The form has up to 10 roles; the sample season uses 6, matching the tracker assignment.
5. Test 1 / Test 2 are sub-statuses of Shortlisted, not extra funnel stages.
6. The AI starts as an explainable scorer (`mock`); a real LLM is optional and needs an API key stored on the server.
7. "Reached" is based on history, so a candidate moved back by mistake keeps credit for the furthest stage reached.
8. Test links are placeholders until you choose a test platform.

---

## 24. Instructions for Claude Code

Paste this into Claude Code in an empty folder together with this README:

> Read README.md fully. Build the application exactly as specified: PHP 8.1+ JSON API with PDO and MySQL, vanilla JS frontend, no Composer or Node needed on the server, project structure from section 16. All stage changes go through `changeStage()`; all calculations live in `metrics.php` and are shared by the dashboard, the list and the export. Work in this order: (1) schema, `config.sample.php`, `db.php`, `install.php`, `stages.php`, `seed.php`; (2) `metrics.php` and `tests/consistency.php`; (3) auth, then Dashboard and Pipeline; (4) Candidate detail; (5) Apply page and `screening.php` (mock scorer first, optional LLM provider with fallback); (6) Excel import/export with SheetJS vendored locally; (7) Settings, security hardening from section 15, `.htaccess`, `.gitignore`, `deploy/DEPLOY.md`, optional GitHub Action. After each step run `php -S localhost:8000 -t public`, test in the browser, and fix problems. At the end run the consistency test, tick the section 22 checklist and fix anything that fails. Never commit `config.php` or secrets. Commit in small steps with clear messages.
