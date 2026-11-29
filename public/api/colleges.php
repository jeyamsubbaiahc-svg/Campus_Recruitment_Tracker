<?php
/**
 * Colleges API
 * GET: list all colleges
 * POST: create college (admin)
 * PUT: update college (admin)
 */

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/auth.php';
require_once __DIR__ . '/lib/validate.php';

header('Content-Type: application/json');

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    // Public read access for apply page dropdown
    $colleges = dbSelect('SELECT id, name, city FROM colleges ORDER BY name');
    echo json_encode(['ok' => true, 'data' => $colleges]);
    exit;
}

// Staff endpoints require auth
authRequireCsrf();
$user = authRequire();

if ($method === 'POST') {
    // Admin only
    authRequireAdmin();

    $input = json_decode(file_get_contents('php://input'), true) ?? [];
    $validation = validateCollege($input);

    if (!$validation['ok']) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Validation failed', 'errors' => $validation['errors']]);
        exit;
    }

    $data = $validation['data'];

    try {
        $id = dbInsert('
            INSERT INTO colleges (name, city, contact_name, contact_email, contact_phone, drive_date)
            VALUES (?, ?, ?, ?, ?, ?)
        ', [$data['name'], $data['city'], $data['contact_name'], $data['contact_email'], $data['contact_phone'], $data['drive_date']]);

        echo json_encode(['ok' => true, 'id' => $id]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            http_response_code(409);
            echo json_encode(['ok' => false, 'error' => 'College name already exists']);
        } else {
            http_response_code(500);
            echo json_encode(['ok' => false, 'error' => 'Database error']);
        }
    }
    exit;
}

if ($method === 'PUT') {
    // Admin only
    authRequireAdmin();

    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'College ID required']);
        exit;
    }

    $input = json_decode(file_get_contents('php://input'), true) ?? [];
    $validation = validateCollege($input);

    if (!$validation['ok']) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Validation failed', 'errors' => $validation['errors']]);
        exit;
    }

    $data = $validation['data'];

    $rows = dbExecute('
        UPDATE colleges SET name = ?, city = ?, contact_name = ?, contact_email = ?, contact_phone = ?, drive_date = ?
        WHERE id = ?
    ', [$data['name'], $data['city'], $data['contact_name'], $data['contact_email'], $data['contact_phone'], $data['drive_date'], $id]);

    if ($rows === 0) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'College not found']);
        exit;
    }

    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(405);
echo json_encode(['ok' => false, 'error' => 'Method not allowed']);