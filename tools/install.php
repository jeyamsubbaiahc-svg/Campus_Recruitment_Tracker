<?php
/**
 * Installation Script
 * Creates database tables, first admin user, and default settings.
 *
 * Run from anywhere:  php tools/install.php
 * Works with MySQL/MariaDB or the SQLite dev fallback (config.php).
 */

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../public/api/lib/db.php';

echo "========================================\n";
echo "  IMS Campus Recruitment - Installer\n";
echo "========================================\n\n";

try {
    $pdo = getPDO();
    echo "✓ Database connection established\n";

    // Read schema file (lives in db/ - older docs may say database/)
    $schemaFile = __DIR__ . '/../db/schema.sql';
    if (!file_exists($schemaFile)) {
        throw new Exception("Schema file not found: $schemaFile");
    }

    $schema = file_get_contents($schemaFile);

    // Split by semicolon and execute each statement
    $statements = array_filter(array_map('trim', explode(';', $schema)));

    echo "\nCreating tables...\n";
    foreach ($statements as $stmt) {
        if (empty($stmt) || str_starts_with($stmt, '--')) continue;
        try {
            $pdo->exec($stmt);
        } catch (PDOException $e) {
            // Ignore "already exists" errors
            if (!str_contains($e->getMessage(), 'already exists')) {
                throw $e;
            }
        }
    }
    echo "✓ Tables created\n";

    // Create default admin user
    // NOTE: schema column is `active` (TINYINT 1), not is_active.
    echo "\nCreating admin user...\n";
    $adminEmail = 'admin@ims.local';
    $adminPassword = 'admin123'; // Will be changed on first login
    $adminName = 'System Administrator';

    $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$adminEmail]);

    if (!$stmt->fetch()) {
        $hash = password_hash($adminPassword, PASSWORD_BCRYPT, ['cost' => 12]);
        $stmt = $pdo->prepare("
            INSERT INTO users (name, email, password_hash, role, active)
            VALUES (?, ?, ?, 'admin', 1)
        ");
        $stmt->execute([$adminName, $adminEmail, $hash]);
        echo "✓ Admin user created\n";
        echo "  Email: $adminEmail\n";
        echo "  Password: $adminPassword\n";
        echo "  ⚠️  CHANGE PASSWORD ON FIRST LOGIN!\n";
    } else {
        echo "✓ Admin user already exists\n";
    }

    // Insert default settings
    // NOTE: schema table is settings(k, v).
    echo "\nInserting default settings...\n";
    $defaults = [
        'min_tenth_pct'       => '80',
        'min_twelfth_pct'     => '80',
        'min_ug_cgpa'         => '8.0',
        'min_pg_score'        => '8.0',
        'reject_active_backlog' => '1',
        'reject_past_backlog' => '1',
        'ai_threshold'        => '60',
        'ai_provider'         => 'mock',
        'test1_url'           => '',
        'test2_url'           => '',
        'retention_months'    => '12',
    ];

    $stmt = $pdo->prepare("INSERT OR REPLACE INTO settings (k, v) VALUES (?, ?)");
    foreach ($defaults as $key => $value) {
        $stmt->execute([$key, $value]);
    }
    echo "✓ Default settings inserted\n";

    // Create uploads directory
    $uploadDir = __DIR__ . '/../public/uploads';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0755, true);
        echo "✓ Uploads directory created\n";
    }

    // Create logs directory
    $logsDir = __DIR__ . '/../logs';
    if (!is_dir($logsDir)) {
        mkdir($logsDir, 0755, true);
        echo "✓ Logs directory created\n";
    }

    echo "\n========================================\n";
    echo "  Installation Complete!\n";
    echo "========================================\n\n";
    echo "Next steps:\n";
    echo "1. Configure your web server to point to public/ directory\n";
    echo "2. Set up HTTPS (required for secure cookies)\n";
    echo "3. Login at /login with:\n";
    echo "   Email: admin@ims.local\n";
    echo "   Password: admin123\n";
    echo "4. IMMEDIATELY change the admin password\n";
    echo "5. Run seed script: php tools/seed.php\n";
    echo "\n";

} catch (Exception $e) {
    echo "\n✗ Installation failed: " . $e->getMessage() . "\n";
    echo "Stack trace:\n" . $e->getTraceAsString() . "\n";
    exit(1);
}
