<?php
/**
 * Login endpoint
 * POST: { email, password }
 * Returns: { ok, user, csrf_token } or { ok: false, error }
 */

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/auth.php';

header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true) ?? [];
$email = trim($input['email'] ?? '');
$password = $input['password'] ?? '';

if (!$email || !$password) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Email and password are required']);
    exit;
}

$result = authLogin($email, $password);

if ($result['ok']) {
    $result['csrf_token'] = authGetCsrfToken();
    echo json_encode($result);
} else {
    http_response_code(401);
    echo json_encode($result);
}