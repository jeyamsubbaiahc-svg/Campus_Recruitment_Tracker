<?php
/**
 * Single Candidate Detail API
 * GET: full profile with screening, history, durations
 * PUT: update candidate (staff)
 */

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/auth.php';
require_once __DIR__ . '/lib/validate.php';
require_once __DIR__ . '/lib/metrics.php';

header('Content-Type: application/json');

$method = $_SERVER['REQUEST_METHOD'];
$id = (int)($_GET['id'] ?? 0);

if (!$id) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Candidate ID required']);
    exit;
}

if ($method === 'GET') {
    authRequireCsrf();
    authRequire();

    $detail = getCandidateDetail($id);

    if (!$detail) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Candidate not found']);
        exit;
    }

    echo json_encode(['ok' => true, 'data' => $detail]);
    exit;
}

if ($method === 'PUT') {
    authRequireCsrf();
    authRequire();

    $input = json_decode(file_get_contents('php://input'), true) ?? [];
    $validation = validateCandidateUpdate($input);

    if (!$validation['ok']) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Validation failed', 'errors' => $validation['errors']]);
        exit;
    }

    $data = $validation['data'];
    $user = authGetUser();
    $now = date('Y-m-d H:i:s');

    // Build update query dynamically
    $setParts = [];
    $params = [];

    $allowedFields = ['name', 'email', 'phone', 'college_id', 'role_id', 'source', 'recruiter_id', 'notes'];
    foreach ($allowedFields as $field) {
        if (isset($data[$field])) {
            $setParts[] = "$field = ?";
            $params[] = $data[$field];
        }
    }

    if (!empty($setParts)) {
        $params[] = $id;
        dbExecute('UPDATE candidates SET ' . implode(', ', $setParts) . ' WHERE id = ?', $params);
    }

    // Handle stage change separately (uses changeStage)
    if (isset($data['stage'])) {
        $newStage = $data['stage'];
        $dropReason = $data['drop_reason'] ?? null;

        $result = changeStageTxn($id, $newStage, $user['name'], 'Manual update via API', $dropReason);

        if (!$result['ok']) {
            http_response_code(400);
            echo json_encode($result);
            exit;
        }
    }

    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(405);
echo json_encode(['ok' => false, 'error' => 'Method not allowed']);