<?php
/**
 * Get current user info
 * GET: returns { ok: true, user } or { ok: false, error }
 */

require_once __DIR__ . '/lib/auth.php';

header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

$user = authGetUser();

if ($user) {
    echo json_encode(['ok' => true, 'user' => $user]);
} else {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Not logged in']);
}