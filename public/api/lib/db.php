<?php
/**
 * Database connection (PDO singleton)
 * Used by all API endpoints and library functions.
 */

require_once __DIR__ . '/../../../../config.php';

/**
 * Get the PDO instance (singleton).
 * Creates connection on first call, reuses thereafter.
 *
 * @return PDO
 * @throws Exception if connection fails
 */
function getPDO(): PDO
{
    static $pdo = null;

    if ($pdo !== null) {
        return $pdo;
    }

    // Check for SQLite fallback
    if (defined('DB_SQLITE_PATH') && DB_SQLITE_PATH) {
        $dsn = 'sqlite:' . DB_SQLITE_PATH;
        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ];
        try {
            $pdo = new PDO($dsn, null, null, $options);
            // Enable foreign keys for SQLite
            $pdo->exec('PRAGMA foreign_keys = ON;');
            return $pdo;
        } catch (PDOException $e) {
            error_log('SQLite connection failed: ' . $e->getMessage());
            throw new Exception('Database connection failed');
        }
    }

    // MySQL/MariaDB connection
    $dsn = sprintf(
        'mysql:host=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_NAME,
        DB_CHARSET
    );

    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES " . DB_CHARSET,
    ];

    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
        return $pdo;
    } catch (PDOException $e) {
        error_log('MySQL connection failed: ' . $e->getMessage());
        throw new Exception('Database connection failed');
    }
}

/**
 * Execute a SELECT query and return all rows.
 *
 * @param string $sql
 * @param array $params
 * @return array
 */
function dbSelect(string $sql, array $params = []): array
{
    $stmt = getPDO()->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll();
}

/**
 * Execute a SELECT query and return one row.
 *
 * @param string $sql
 * @param array $params
 * @return array|false
 */
function dbSelectOne(string $sql, array $params = [])
{
    $stmt = getPDO()->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetch() ?: false;
}

/**
 * Execute an INSERT query and return the last insert ID.
 *
 * @param string $sql
 * @param array $params
 * @return int
 */
function dbInsert(string $sql, array $params = []): int
{
    $pdo = getPDO();
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    return (int)$pdo->lastInsertId();
}

/**
 * Execute an UPDATE or DELETE query and return affected rows.
 *
 * @param string $sql
 * @param array $params
 * @return int
 */
function dbExecute(string $sql, array $params = []): int
{
    $stmt = getPDO()->prepare($sql);
    $stmt->execute($params);
    return $stmt->rowCount();
}

/**
 * Run a callback inside a database transaction.
 * Automatically commits on success, rolls back on exception.
 *
 * @param callable $callback
 * @return mixed
 * @throws Exception
 */
function dbTransaction(callable $callback)
{
    $pdo = getPDO();
    $pdo->beginTransaction();
    try {
        $result = $callback($pdo);
        $pdo->commit();
        return $result;
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}