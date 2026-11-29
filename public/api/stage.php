<?php
/**
 * Stage Change API
 * POST: { candidate_id, stage, reason?, note? }
 * Uses changeStage() for all stage transitions
 */

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/auth.php';
require_once __DIR__ . '/lib/stages.php';
require_once __DIR__ . '/lib/constants.php';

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
$newStage = $input['stage'] ?? '';
$reason = $input['reason'] ?? null;
$note = $input['note'] ?? null;

if (!$candidateId || !$newStage) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'candidate_id and stage are required']);
    exit;
}

if (!isValidStage($newStage)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Invalid stage']);
    exit;
}

if ($newStage === 'dropped') {
    if (!$reason || !isValidDropReason($reason)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Valid drop reason required for Dropped stage']);
        exit;
    }
}

// Get candidate current stage for note
$candidate = dbSelectOne('SELECT stage, name FROM candidates WHERE id = ?', [$candidateId]);
if (!$candidate) {
    http_response_code(404);
    echo json_encode(['ok' => false, 'error' => 'Candidate not found']);
    exit;
}

$oldStage = $candidate['stage'];

if ($oldStage === $newStage) {
    echo json_encode(['ok' => true, 'message' => 'Already in that stage']);
    exit;
}

// Prevent moving from joined
if ($oldStage === 'joined' && $newStage !== 'joined') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Cannot move a Joined candidate']);
    exit;
}

// Perform stage change
$result = changeStageTxn($candidateId, $newStage, $user['name'], $note, $reason);

if (!$result['ok']) {
    http_response_code(400);
    echo json_encode($result);
    exit;
}

// Handle sub-stage updates for shortlisted
if ($newStage === 'shortlisted') {
    // If moving to shortlisted, ensure test1 is sent
    $screening = dbSelectOne('SELECT test1 FROM screenings WHERE candidate_id = ?', [$candidateId]);
    if ($screening && $screening['test1'] === 'not_sent') {
        dbExecute('UPDATE screenings SET test1 = "sent" WHERE candidate_id = ?', [$candidateId]);
    }
}

echo json_encode(['ok' => true, 'message' => 'Stage updated', 'old_stage' => $oldStage, 'new_stage' => $newStage]);