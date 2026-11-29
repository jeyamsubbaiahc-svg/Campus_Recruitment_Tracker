<?php
/**
 * Input Validation & Sanitization
 * Server-side validation for all API endpoints.
 */

require_once __DIR__ . '/constants.php';

/**
 * Sanitize string for safe output (HTML context).
 *
 * @param string $str
 * @return string
 */
function h(string $str): string
{
    return htmlspecialchars($str, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * Sanitize string for safe use in SQL (not needed with prepared statements,
 * but useful for LIKE wildcards).
 *
 * @param string $str
 * @return string
 */
function sqlLikeEscape(string $str): string
{
    return str_replace(['%', '_'], ['\\%', '\\_'], $str);
}

/**
 * Validate email format.
 *
 * @param string $email
 * @return bool
 */
function validateEmail(string $email): bool
{
    return filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}

/**
 * Validate phone (Indian 10-digit starting with 6-9).
 *
 * @param string $phone
 * @return bool
 */
function validatePhone(string $phone): bool
{
    return preg_match('/^[6-9]\d{9}$/', $phone) === 1;
}

/**
 * Validate percentage (0-100, up to 2 decimals).
 *
 * @param float|string $val
 * @return bool
 */
function validatePercentage($val): bool
{
    $f = (float)$val;
    return $f >= 0 && $f <= 100;
}

/**
 * Validate CGPA (0-10, up to 2 decimals).
 *
 * @param float|string $val
 * @return bool
 */
function validateCGPA($val): bool
{
    $f = (float)$val;
    return $f >= 0 && $f <= 10;
}

/**
 * Validate stage value.
 *
 * @param string $stage
 * @return bool
 */
function validateStage(string $stage): bool
{
    return isValidStage($stage);
}

/**
 * Validate drop reason.
 *
 * @param string $reason
 * @return bool
 */
function validateDropReason(string $reason): bool
{
    return isValidDropReason($reason);
}

/**
 * Validate source value.
 *
 * @param string $source
 * @return bool
 */
function validateSource(string $source): bool
{
    return in_array($source, SOURCES, true);
}

/**
 * Validate and sanitize candidate input from apply form.
 *
 * @param array $data $_POST data
 * @return array ['ok' => true, 'data' => [...]] or ['ok' => false, 'errors' => [...]]
 */
function validateApplyInput(array $data): array
{
    $errors = [];
    $clean = [];

    // Required fields
    $required = ['name', 'email', 'phone', 'college_id', 'role_id', 'tenth_pct', 'twelfth_pct', 'ug_cgpa', 'about_you'];
    foreach ($required as $field) {
        if (empty($data[$field]) && $data[$field] !== '0' && $data[$field] !== 0) {
            $errors[$field] = 'This field is required';
        }
    }

    if (!empty($errors)) {
        return ['ok' => false, 'errors' => $errors];
    }

    // Name
    $name = trim($data['name']);
    if (mb_strlen($name) < 2 || mb_strlen($name) > 120) {
        $errors['name'] = 'Name must be 2-120 characters';
    }
    $clean['name'] = $name;

    // Email
    $email = trim(strtolower($data['email']));
    if (!validateEmail($email)) {
        $errors['email'] = 'Invalid email format';
    }
    $clean['email'] = $email;

    // Phone
    $phone = trim($data['phone']);
    if (!validatePhone($phone)) {
        $errors['phone'] = 'Phone must be 10 digits starting with 6-9';
    }
    $clean['phone'] = $phone;

    // College & Role (validate exist in DB - done in endpoint)
    $clean['college_id'] = (int)$data['college_id'];
    $clean['role_id'] = (int)$data['role_id'];

    // 10th %
    $tenth = (float)$data['tenth_pct'];
    if (!validatePercentage($tenth)) {
        $errors['tenth_pct'] = '10th % must be 0-100';
    }
    $clean['tenth_pct'] = $tenth;

    // 12th %
    $twelfth = (float)$data['twelfth_pct'];
    if (!validatePercentage($twelfth)) {
        $errors['twelfth_pct'] = '12th % must be 0-100';
    }
    $clean['twelfth_pct'] = $twelfth;

    // UG CGPA
    $ug = (float)$data['ug_cgpa'];
    if (!validateCGPA($ug)) {
        $errors['ug_cgpa'] = 'UG CGPA must be 0-10';
    }
    $clean['ug_cgpa'] = $ug;

    // PG
    $clean['has_pg'] = !empty($data['has_pg']) ? 1 : 0;
    if ($clean['has_pg']) {
        $pg = (float)($data['pg_score'] ?? 0);
        if (!validatePercentage($pg)) {
            $errors['pg_score'] = 'PG score must be 0-100';
        }
        $clean['pg_score'] = $pg;
    } else {
        $clean['pg_score'] = null;
    }

    // Backlogs
    $clean['active_backlog'] = !empty($data['active_backlog']) ? 1 : 0;
    $clean['past_backlog'] = !empty($data['past_backlog']) ? 1 : 0;

    // About you
    $about = trim($data['about_you']);
    if (mb_strlen($about) < 20) {
        $errors['about_you'] = 'Please write at least 20 characters about yourself';
    }
    if (mb_strlen($about) > 5000) {
        $errors['about_you'] = 'Response too long (max 5000 characters)';
    }
    $clean['about_you'] = $about;

    // Consent
    $clean['consent_given'] = !empty($data['consent_given']) ? 1 : 0;
    if (!$clean['consent_given']) {
        $errors['consent_given'] = 'You must give consent to proceed';
    }

    // Honeypot (bot detection)
    if (!empty($data['website']) || !empty($data['url']) || !empty($data['company'])) {
        // Silently accept but mark as potential bot
        $clean['honeypot_triggered'] = true;
    } else {
        $clean['honeypot_triggered'] = false;
    }

    if (!empty($errors)) {
        return ['ok' => false, 'errors' => $errors];
    }

    return ['ok' => true, 'data' => $clean];
}

/**
 * Validate candidate update input (staff editing).
 *
 * @param array $data
 * @return array
 */
function validateCandidateUpdate(array $data): array
{
    $errors = [];
    $clean = [];

    // Optional fields - only validate if present
    if (isset($data['name'])) {
        $name = trim($data['name']);
        if (mb_strlen($name) < 2 || mb_strlen($name) > 120) {
            $errors['name'] = 'Name must be 2-120 characters';
        }
        $clean['name'] = $name;
    }

    if (isset($data['email'])) {
        $email = trim(strtolower($data['email']));
        if ($email !== '' && !validateEmail($email)) {
            $errors['email'] = 'Invalid email format';
        }
        $clean['email'] = $email;
    }

    if (isset($data['phone'])) {
        $phone = trim($data['phone']);
        if ($phone !== '' && !validatePhone($phone)) {
            $errors['phone'] = 'Phone must be 10 digits starting with 6-9';
        }
        $clean['phone'] = $phone;
    }

    if (isset($data['stage'])) {
        if (!validateStage($data['stage'])) {
            $errors['stage'] = 'Invalid stage';
        }
        $clean['stage'] = $data['stage'];
    }

    if (isset($data['drop_reason'])) {
        if ($data['drop_reason'] !== '' && !validateDropReason($data['drop_reason'])) {
            $errors['drop_reason'] = 'Invalid drop reason';
        }
        $clean['drop_reason'] = $data['drop_reason'] ?: null;
    }

    if (isset($data['notes'])) {
        $clean['notes'] = trim($data['notes']);
    }

    if (isset($data['recruiter_id'])) {
        $clean['recruiter_id'] = (int)$data['recruiter_id'] ?: null;
    }

    if (isset($data['source'])) {
        if (!validateSource($data['source'])) {
            $errors['source'] = 'Invalid source';
        }
        $clean['source'] = $data['source'];
    }

    if (!empty($errors)) {
        return ['ok' => false, 'errors' => $errors];
    }

    return ['ok' => true, 'data' => $clean];
}

/**
 * Validate college input.
 *
 * @param array $data
 * @return array
 */
function validateCollege(array $data): array
{
    $errors = [];
    $clean = [];

    $name = trim($data['name'] ?? '');
    if (mb_strlen($name) < 2 || mb_strlen($name) > 150) {
        $errors['name'] = 'College name must be 2-150 characters';
    }
    $clean['name'] = $name;

    $city = trim($data['city'] ?? '');
    if (mb_strlen($city) < 2 || mb_strlen($city) > 80) {
        $errors['city'] = 'City must be 2-80 characters';
    }
    $clean['city'] = $city;

    $clean['contact_name'] = trim($data['contact_name'] ?? '');
    $clean['contact_email'] = trim(strtolower($data['contact_email'] ?? ''));
    if ($clean['contact_email'] !== '' && !validateEmail($clean['contact_email'])) {
        $errors['contact_email'] = 'Invalid email format';
    }
    $clean['contact_phone'] = trim($data['contact_phone'] ?? '');
    if ($clean['contact_phone'] !== '' && !validatePhone($clean['contact_phone'])) {
        $errors['contact_phone'] = 'Invalid phone format';
    }

    $clean['drive_date'] = $data['drive_date'] ?? null;
    if ($clean['drive_date'] && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $clean['drive_date'])) {
        $errors['drive_date'] = 'Invalid date format (YYYY-MM-DD)';
    }

    if (!empty($errors)) {
        return ['ok' => false, 'errors' => $errors];
    }

    return ['ok' => true, 'data' => $clean];
}

/**
 * Validate role input.
 *
 * @param array $data
 * @return array
 */
function validateRole(array $data): array
{
    $errors = [];
    $clean = [];

    $name = trim($data['name'] ?? '');
    if (mb_strlen($name) < 2 || mb_strlen($name) > 100) {
        $errors['name'] = 'Role name must be 2-100 characters';
    }
    $clean['name'] = $name;

    $clean['area'] = trim($data['area'] ?? '');
    $clean['planned_headcount'] = max(0, (int)($data['planned_headcount'] ?? 0));
    $clean['keywords'] = trim($data['keywords'] ?? '');

    if (!empty($errors)) {
        return ['ok' => false, 'errors' => $errors];
    }

    return ['ok' => true, 'data' => $clean];
}

/**
 * Validate settings input (admin).
 *
 * @param array $data
 * @return array
 */
function validateSettings(array $data): array
{
    $errors = [];
    $clean = [];

    $numericSettings = [
        'min_tenth_pct' => [0, 100],
        'min_twelfth_pct' => [0, 100],
        'min_ug_cgpa' => [0, 10],
        'min_pg_score' => [0, 100],
        'ai_threshold' => [0, 100],
        'retention_months' => [1, 60],
    ];

    foreach ($numericSettings as $key => [$min, $max]) {
        if (isset($data[$key])) {
            $val = (float)$data[$key];
            if ($val < $min || $val > $max) {
                $errors[$key] = "$key must be between $min and $max";
            }
            $clean[$key] = (string)$val;
        }
    }

    $boolSettings = ['reject_active_backlog', 'reject_past_backlog'];
    foreach ($boolSettings as $key) {
        if (isset($data[$key])) {
            $clean[$key] = !empty($data[$key]) ? '1' : '0';
        }
    }

    if (isset($data['ai_provider'])) {
        if (!in_array($data['ai_provider'], ['mock', 'llm'])) {
            $errors['ai_provider'] => 'Invalid AI provider';
        }
        $clean['ai_provider'] = $data['ai_provider'];
    }

    if (isset($data['test1_url'])) {
        $clean['test1_url'] = trim($data['test1_url']);
    }
    if (isset($data['test2_url'])) {
        $clean['test2_url'] = trim($data['test2_url']);
    }

    if (!empty($errors)) {
        return ['ok' => false, 'errors' => $errors];
    }

    return ['ok' => true, 'data' => $clean];
}

/**
 * Validate user input (admin).
 *
 * @param array $data
 * @param bool $isNew
 * @return array
 */
function validateUser(array $data, bool $isNew = true): array
{
    $errors = [];
    $clean = [];

    $name = trim($data['name'] ?? '');
    if (mb_strlen($name) < 2 || mb_strlen($name) > 100) {
        $errors['name'] = 'Name must be 2-100 characters';
    }
    $clean['name'] = $name;

    $email = trim(strtolower($data['email'] ?? ''));
    if (!validateEmail($email)) {
        $errors['email'] = 'Invalid email format';
    }
    $clean['email'] = $email;

    if ($isNew || !empty($data['password'])) {
        $password = $data['password'] ?? '';
        if (strlen($password) < 8) {
            $errors['password'] = 'Password must be at least 8 characters';
        }
        if (!preg_match('/[A-Z]/', $password)) {
            $errors['password'] = 'Password must contain at least one uppercase letter';
        }
        if (!preg_match('/[a-z]/', $password)) {
            $errors['password'] = 'Password must contain at least one lowercase letter';
        }
        if (!preg_match('/\d/', $password)) {
            $errors['password'] = 'Password must contain at least one number';
        }
        $clean['password'] = $password;
    }

    $role = $data['role'] ?? 'recruiter';
    if (!in_array($role, USER_ROLES)) {
        $errors['role'] = 'Invalid role';
    }
    $clean['role'] = $role;

    $clean['active'] = isset($data['active']) ? (int)$data['active'] : 1;

    if (!empty($errors)) {
        return ['ok' => false, 'errors' => $errors];
    }

    return ['ok' => true, 'data' => $clean];
}