<?php
/**
 * Logout endpoint
 * POST: (no body needed, uses session)
 * Returns: { ok: true }
 */

require_once __DIR__ . '/lib/auth.php';

header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

authRequireCsrf();
authLogout();

echo json_encode(['ok' => true]);