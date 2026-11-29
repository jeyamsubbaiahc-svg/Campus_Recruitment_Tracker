<?php
/**
 * Candidates API (List & Create)
 * GET: list with filters
 * POST: create candidate (staff manual entry)
 */

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/auth.php';
require_once __DIR__ . '/lib/validate.php';
require_once __DIR__ . '/lib/metrics.php';

header('Content-Type: application/json');

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    authRequireCsrf();
    authRequire();

    // Parse filters from query string
    $filters = [];
    $filters['college_id'] = isset($_GET['college']) ? (int)$_GET['college'] : null;
    $filters['role_id'] = isset($_GET['role']) ? (int)$_GET['role'] : null;
    $filters['stage'] = $_GET['stage'] ?? 'all';
    $filters['recruiter_id'] = isset($_GET['recruiter']) ? (int)$_GET['recruiter'] : null;
    $filters['q'] = $_GET['q'] ?? '';

    // Remove null/empty filters
    $filters = array_filter($filters, fn($v) => $v !== '' && $v !== null);

    $candidates = getCandidates($filters);

    echo json_encode(['ok' => true, 'data' => $candidates, 'count' => count($candidates)]);
    exit;
}

if ($method === 'POST') {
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

    // Required fields for new candidate
    $required = ['name', 'college_id', 'role_id'];
    foreach ($required as $field) {
        if (empty($data[$field])) {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => "$field is required"]);
            exit;
        }
    }

    // Verify college & role exist
    $college = dbSelectOne('SELECT id FROM colleges WHERE id = ?', [$data['college_id']]);
    $role = dbSelectOne('SELECT id FROM roles WHERE id = ?', [$data['role_id']]);

    if (!$college || !$role) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid college or role']);
        exit;
    }

    $now = date('Y-m-d H:i:s');
    $user = authGetUser();

    try {
        $candidateId = dbInsert('
            INSERT INTO candidates
            (name, college_id, role_id, email, phone, source, recruiter_id, stage, last_stage_change, notes, consent_given, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ', [
            $data['name'],
            $data['college_id'],
            $data['role_id'],
            $data['email'] ?? null,
            $data['phone'] ?? null,
            $data['source'] ?? 'Manual entry',
            $data['recruiter_id'] ?? $user['id'],
            $data['stage'] ?? 'contacted',
            $now,
            $data['notes'] ?? '',
            1, // consent assumed for manual entry
            $now,
        ]);

        // Log stage history
        dbInsert('
            INSERT INTO stage_history (candidate_id, from_stage, to_stage, changed_at, changed_by, note)
            VALUES (?, NULL, ?, ?, ?, "Manual entry")
        ', [$candidateId, $data['stage'] ?? 'contacted', $now, $user['name']]);

        // Create empty screening row
        dbInsert('INSERT INTO screenings (candidate_id) VALUES (?)', [$candidateId]);

        echo json_encode(['ok' => true, 'id' => $candidateId]);
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => 'Database error']);
    }
    exit;
}

http_response_code(405);
echo json_encode(['ok' => false, 'error' => 'Method not allowed']);