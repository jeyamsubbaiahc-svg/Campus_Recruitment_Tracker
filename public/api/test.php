<?php
/**
 * Test Result API
 * POST: { candidate_id, test: 1|2, result: 'passed'|'failed' }
 */

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/auth.php';
require_once __DIR__ . '/lib/screening.php';
require_once __DIR__ . '/lib/stages.php';

header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

authRequireCsrf();
$user = authRequire();

$input = json_decode(file_get_contents('php://input'), true) ?? [];
$candidateId = (int)($input['candidate_id'] ?? 0);
$testNum = (int)($input['test'] ?? 0);
$result = $input['result'] ?? '';

if (!$candidateId || !$testNum || !$result) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'candidate_id, test (1|2), and result are required']);
    exit;
}

if (!in_array($testNum, [1, 2])) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Test must be 1 or 2']);
    exit;
}

if (!in_array($result, ['passed', 'failed'])) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Result must be passed or failed']);
    exit;
}

// Verify candidate exists and is in shortlisted stage
$candidate = dbSelectOne('SELECT id, stage, name FROM candidates WHERE id = ?', [$candidateId]);
if (!$candidate) {
    http_response_code(404);
    echo json_encode(['ok' => false, 'error' => 'Candidate not found']);
    exit;
}

if ($candidate['stage'] !== 'shortlisted') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Candidate must be in Shortlisted stage to record test result']);
    exit;
}

// Process test result
$screeningResult = handleTestResult($candidateId, $testNum, $result);

if (!$screeningResult['ok']) {
    http_response_code(400);
    echo json_encode($screeningResult);
    exit;
}

// Handle stage changes based on result
if (isset($screeningResult['stage']) && $screeningResult['stage'] === 'dropped') {
    $reason = $screeningResult['reason'];
    changeStageTxn($candidateId, 'dropped', $user['name'], "Test $testNum $result", $reason);
    echo json_encode(['ok' => true, 'stage' => 'dropped', 'reason' => $reason]);
    exit;
}

if ($testNum === 1 && $result === 'passed') {
    // Test 1 passed -> test 2 sent
    dbExecute('UPDATE screenings SET test2 = "sent" WHERE candidate_id = ?', [$candidateId]);
    $test2Url = $screeningResult['test2_url'] ?? '';
    echo json_encode(['ok' => true, 'stage' => 'shortlisted', 'test2_url' => $test2Url, 'message' => 'Test 1 passed. Test 2 link sent.']);
    exit;
}

if ($testNum === 2 && $result === 'passed') {
    // Test 2 passed -> ready for HR
    echo json_encode(['ok' => true, 'stage' => 'shortlisted', 'hr_ready' => true, 'message' => 'Test 2 passed. Ready for HR interview.']);
    exit;
}

echo json_encode(['ok' => true]);