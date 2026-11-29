<?php
/**
 * Roles API
 * GET: list all roles
 * POST: create role (admin)
 * PUT: update role (admin)
 */

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/auth.php';
require_once __DIR__ . '/lib/validate.php';

header('Content-Type: application/json');

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    // Public read access for apply page dropdown
    $roles = dbSelect('SELECT id, name, area, planned_headcount FROM roles ORDER BY name');
    echo json_encode(['ok' => true, 'data' => $roles]);
    exit;
}

// Staff endpoints require auth
authRequireCsrf();
$user = authRequire();

if ($method === 'POST') {
    // Admin only
    authRequireAdmin();

    $input = json_decode(file_get_contents('php://input'), true) ?? [];
    $validation = validateRole($input);

    if (!$validation['ok']) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Validation failed', 'errors' => $validation['errors']]);
        exit;
    }

    $data = $validation['data'];

    try {
        $id = dbInsert('
            INSERT INTO roles (name, area, planned_headcount, keywords)
            VALUES (?, ?, ?, ?)
        ', [$data['name'], $data['area'], $data['planned_headcount'], $data['keywords']]);

        echo json_encode(['ok' => true, 'id' => $id]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            http_response_code(409);
            echo json_encode(['ok' => false, 'error' => 'Role name already exists']);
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
        echo json_encode(['ok' => false, 'error' => 'Role ID required']);
        exit;
    }

    $input = json_decode(file_get_contents('php://input'), true) ?? [];
    $validation = validateRole($input);

    if (!$validation['ok']) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Validation failed', 'errors' => $validation['errors']]);
        exit;
    }

    $data = $validation['data'];

    $rows = dbExecute('
        UPDATE roles SET name = ?, area = ?, planned_headcount = ?, keywords = ?
        WHERE id = ?
    ', [$data['name'], $data['area'], $data['planned_headcount'], $data['keywords'], $id]);

    if ($rows === 0) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Role not found']);
        exit;
    }

    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(405);
echo json_encode(['ok' => false, 'error' => 'Method not allowed']);