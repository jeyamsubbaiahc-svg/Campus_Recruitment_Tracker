<?php
/**
 * Public Apply Endpoint
 * POST: Candidate application data
 * Runs gates + AI screening, returns result
 * Rate limited, honeypot protected
 */

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/constants.php';
require_once __DIR__ . '/lib/stages.php';
require_once __DIR__ . '/lib/screening.php';
require_once __DIR__ . '/lib/validate.php';

header('Content-Type: application/json');

// Rate limiting
$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$window = RATE_LIMIT_WINDOW_SECONDS ?? 300;
$maxHits = RATE_LIMIT_MAX_HITS ?? 10;

$recentHits = dbSelectOne('
    SELECT COUNT(*) as cnt FROM rate_limit
    WHERE ip = ? AND hit_at > DATE_SUB(NOW(), INTERVAL ? SECOND)
', [$ip, $window]);

if ($recentHits && $recentHits['cnt'] >= $maxHits) {
    http_response_code(429);
    echo json_encode(['ok' => false, 'error' => 'Too many applications from this IP. Please wait a few minutes.']);
    exit;
}

// Log this attempt
dbInsert('INSERT INTO rate_limit (ip, hit_at) VALUES (?, NOW())', [$ip]);

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true) ?? [];

// Validate input
$validation = validateApplyInput($input);
if (!$validation['ok']) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Validation failed', 'errors' => $validation['errors']]);
    exit;
}

$data = $validation['data'];

// Verify college exists
$college = dbSelectOne('SELECT id FROM colleges WHERE id = ?', [$data['college_id']]);
if (!$college) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Invalid college selected']);
    exit;
}

// Verify role exists
$role = dbSelectOne('SELECT id FROM roles WHERE id = ?', [$data['role_id']]);
if (!$role) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Invalid role selected']);
    exit;
}

// Check for duplicate email (same college + role)
$existing = dbSelectOne('
    SELECT id FROM candidates
    WHERE email = ? AND college_id = ? AND role_id = ? AND stage != "dropped"
', [$data['email'], $data['college_id'], $data['role_id']]);

if ($existing) {
    http_response_code(409);
    echo json_encode(['ok' => false, 'error' => 'An application with this email already exists for this college and role']);
    exit;
}

// Get recruiter for this college (round-robin or assigned)
$recruiter = dbSelectOne('
    SELECT u.id FROM users u
    JOIN colleges c ON c.id = ?
    WHERE u.role = "recruiter" AND u.active = 1
    ORDER BY RAND()
    LIMIT 1
', [$data['college_id']]);

$recruiterId = $recruiter['id'] ?? null;

// Get source
$source = $data['honeypot_triggered'] ? 'Website (bot suspected)' : ($data['source'] ?? 'Website');

$now = date('Y-m-d H:i:s');

try {
    $result = dbTransaction(function (PDO $pdo) use ($data, $recruiterId, $source, $now) {
        // 1. Create candidate at 'applied' stage
        $stmt = $pdo->prepare('
            INSERT INTO candidates
            (name, college_id, role_id, email, phone, source, recruiter_id, stage, last_stage_change, notes, consent_given, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, "applied", ?, ?, ?, ?)
        ');
        $stmt->execute([
            $data['name'],
            $data['college_id'],
            $data['role_id'],
            $data['email'],
            $data['phone'],
            $source,
            $recruiterId,
            $now,
            '',
            $data['consent_given'],
            $now,
        ]);
        $candidateId = (int)$pdo->lastInsertId();

        // Log stage change: contacted -> applied (system)
        $stmt = $pdo->prepare('
            INSERT INTO stage_history (candidate_id, from_stage, to_stage, changed_at, changed_by, note)
            VALUES (?, "contacted", "applied", ?, "system", "Application submitted")
        ');
        $stmt->execute([$candidateId, $now]);

        // 2. Create screening row
        $stmt = $pdo->prepare('
            INSERT INTO screenings
            (candidate_id, tenth_pct, twelfth_pct, ug_cgpa, has_pg, pg_score, active_backlog, past_backlog, about_you, gate_result)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, "pending")
        ');
        $stmt->execute([
            $candidateId,
            $data['tenth_pct'],
            $data['twelfth_pct'],
            $data['ug_cgpa'],
            $data['has_pg'],
            $data['pg_score'],
            $data['active_backlog'],
            $data['past_backlog'],
            $data['about_you'],
        ]);

        return $candidateId;
    });

    $candidateId = $result;

    // 3. Run full screening (gates + AI)
    $screeningResult = runFullScreening($candidateId);

    if (!$screeningResult['ok']) {
        throw new Exception($screeningResult['error']);
    }

    // 4. Handle screening outcome
    $finalStage = $screeningResult['stage'];
    $dropReason = $screeningResult['reason'] ?? null;
    $aiResult = $screeningResult['ai_result'] ?? null;
    $test1Url = $screeningResult['test1_url'] ?? '';

    if ($finalStage === 'dropped') {
        // Move to dropped with reason
        changeStageTxn($candidateId, 'dropped', 'system', 'Automated screening: ' . $dropReason, $dropReason);

        $message = match ($dropReason) {
            '10th below cutoff' => 'Your 10th percentage does not meet the minimum requirement.',
            '12th below cutoff' => 'Your 12th percentage does not meet the minimum requirement.',
            'UG below cutoff' => 'Your UG CGPA does not meet the minimum requirement.',
            'PG below cutoff' => 'Your PG marks do not meet the minimum requirement.',
            'Backlog' => 'You have an active or past backlog which does not meet our eligibility criteria.',
            'AI: not a fit' => 'Based on your profile, we do not find a suitable match for this role at this time.',
            default => 'Your application could not proceed to the next stage.',
        };

        echo json_encode([
            'ok' => true,
            'stage' => 'dropped',
            'message' => $message,
            'reason' => $dropReason,
            'ai_score' => $aiResult['score'] ?? null,
            'ai_verdict' => $aiResult['verdict'] ?? null,
        ]);
        exit;
    }

    // Shortlisted - move stage and show test link
    changeStageTxn($candidateId, 'shortlisted', 'system', 'Passed eligibility gates and AI screening', null);

    // Update test1 status to sent
    dbExecute('UPDATE screenings SET test1 = "sent" WHERE candidate_id = ?', [$candidateId]);

    echo json_encode([
        'ok' => true,
        'stage' => 'shortlisted',
        'message' => 'Congratulations! You have been shortlisted. Your aptitude test link is below.',
        'test1_url' => $test1Url,
        'ai_score' => $aiResult['score'] ?? null,
        'ai_verdict' => $aiResult['verdict'] ?? null,
    ]);

} catch (Throwable $e) {
    error_log('Apply error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Application processing failed. Please try again.']);
}