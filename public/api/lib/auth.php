<?php
/**
 * Authentication & Session Management
 * Handles login, logout, session validation, CSRF protection.
 */

require_once __DIR__ . '/db.php';

/**
 * Start the session with secure settings.
 * Call this at the top of every PHP endpoint that needs auth.
 */
function authStartSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    // Secure session cookie settings
    $secure = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on';
    $cookieParams = session_get_cookie_params();
    session_set_cookie_params([
        'lifetime' => SESSION_LIFETIME,
        'path' => $cookieParams['path'] ?? '/',
        'domain' => $cookieParams['domain'] ?? '',
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);

    session_start();

    // Regenerate session ID periodically to prevent fixation
    if (!isset($_SESSION['created_at'])) {
        $_SESSION['created_at'] = time();
    } elseif (time() - $_SESSION['created_at'] > 1800) { // 30 min
        session_regenerate_id(true);
        $_SESSION['created_at'] = time();
    }
}

/**
 * Check if user is logged in and return user data.
 *
 * @return array|null User data (id, name, email, role) or null if not logged in
 */
function authGetUser(): ?array
{
    authStartSession();

    if (empty($_SESSION['user_id'])) {
        return null;
    }

    $user = dbSelectOne(
        'SELECT id, name, email, role, active FROM users WHERE id = ? AND active = 1',
        [$_SESSION['user_id']]
    );

    if (!$user) {
        authLogout();
        return null;
    }

    return $user;
}

/**
 * Require authentication - exits with 401 if not logged in.
 *
 * @return array Current user data
 */
function authRequire(): array
{
    $user = authGetUser();
    if (!$user) {
        http_response_code(401);
        echo json_encode(['ok' => false, 'error' => 'Unauthorized']);
        exit;
    }
    return $user;
}

/**
 * Require admin role - exits with 403 if not admin.
 *
 * @return array Current user data (admin)
 */
function authRequireAdmin(): array
{
    $user = authRequire();
    if ($user['role'] !== 'admin') {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Admin access required']);
        exit;
    }
    return $user;
}

/**
 * Login with email and password.
 *
 * @param string $email
 * @param string $password
 * @return array ['ok' => true, 'user' => ...] or ['ok' => false, 'error' => ...]
 */
function authLogin(string $email, string $password): array
{
    // Rate limiting for login attempts
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $recentFails = dbSelectOne(
        'SELECT COUNT(*) as cnt FROM rate_limit WHERE ip = ? AND hit_at > DATE_SUB(NOW(), INTERVAL 15 MINUTE)',
        [$ip]
    );
    if ($recentFails && $recentFails['cnt'] >= 5) {
        return ['ok' => false, 'error' => 'Too many login attempts. Please wait 15 minutes.'];
    }

    $user = dbSelectOne('SELECT * FROM users WHERE email = ?', [$email]);

    if (!$user || !password_verify($password, $user['password_hash'])) {
        // Log failed attempt
        dbInsert('INSERT INTO rate_limit (ip, hit_at) VALUES (?, NOW())', [$ip]);
        return ['ok' => false, 'error' => 'Invalid email or password'];
    }

    if (!$user['active']) {
        return ['ok' => false, 'error' => 'Account is disabled'];
    }

    authStartSession();
    session_regenerate_id(true);

    $_SESSION['user_id'] = $user['id'];
    $_SESSION['user_name'] = $user['name'];
    $_SESSION['user_email'] = $user['email'];
    $_SESSION['user_role'] = $user['role'];
    $_SESSION['created_at'] = time();

    // Generate initial CSRF token
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

    return [
        'ok' => true,
        'user' => [
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
        ]
    ];
}

/**
 * Logout current user.
 */
function authLogout(): void
{
    authStartSession();
    $_SESSION = [];
    session_destroy();

    // Clear cookie
    $params = session_get_cookie_params();
    setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
}

/**
 * Get current CSRF token (generates if needed).
 *
 * @return string
 */
function authGetCsrfToken(): string
{
    authStartSession();
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

/**
 * Verify CSRF token from request.
 *
 * @param string|null $token Token from request header or body
 * @return bool
 */
function authVerifyCsrf(?string $token): bool
{
    authStartSession();
    $expected = $_SESSION['csrf_token'] ?? '';
    return $token !== null && hash_equals($expected, $token);
}

/**
 * Require valid CSRF token - exits with 403 if invalid.
 */
function authRequireCsrf(): void
{
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $_POST['csrf_token'] ?? null;
    if (!authVerifyCsrf($token)) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Invalid CSRF token']);
        exit;
    }
}

/**
 * Hash a password using PHP's password_hash.
 *
 * @param string $password
 * @return string
 */
function authHashPassword(string $password): string
{
    return password_hash($password, PASSWORD_BCRYPT, ['cost' => PASSWORD_HASH_COST]);
}

/**
 * Check if current user has a specific role.
 *
 * @param string $role
 * @return bool
 */
function authHasRole(string $role): bool
{
    $user = authGetUser();
    return $user && $user['role'] === $role;
}