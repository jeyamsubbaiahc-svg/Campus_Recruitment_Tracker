<?php
/**
 * Consistency Test Script
 * Validates that all calculations in metrics.php match direct SQL queries
 * Run: php tests/consistency.php
 */

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/metrics.php';

echo "========================================\n";
echo "  IMS Campus Recruitment - Consistency Test\n";
echo "========================================\n\n";

try {
    $pdo = getDbConnection();
    echo "✓ Database connection established\n\n";

    $errors = 0;
    $warnings = 0;
    $passed = 0;

    function assertEquals($label, $expected, $actual, $tolerance = 0) {
        global $errors, $passed;
        $diff = abs($expected - $actual);
        if ($diff <= $tolerance) {
            echo "  ✓ $label\n";
            $passed++;
            return true;
        } else {
            echo "  ✗ $label\n";
            echo "      Expected: $expected\n";
            echo "      Actual:   $actual\n";
            echo "      Diff:     $diff\n";
            $errors++;
            return false;
        }
    }

    function assertEqualArrays($label, $expected, $actual, $keyFields = []) {
        global $errors, $passed;
        if (count($expected) !== count($actual)) {
            echo "  ✗ $label (count mismatch: " . count($expected) . " vs " . count($actual) . ")\n";
            $errors++;
            return false;
        }

        // Sort by key fields for comparison
        $sortKey = $keyFields[0] ?? 'id';
        usort($expected, fn($a, $b) => ($a[$sortKey] ?? 0) <=> ($b[$sortKey] ?? 0));
        usort($actual, fn($a, $b) => ($a[$sortKey] ?? 0) <=> ($b[$sortKey] ?? 0));

        for ($i = 0; $i < count($expected); $i++) {
            foreach ($expected[$i] as $key => $value) {
                if (!isset($actual[$i][$key]) || $actual[$i][$key] != $value) {
                    echo "  ✗ $label [$i].$key mismatch\n";
                    echo "      Expected: " . json_encode($value) . "\n";
                    echo "      Actual:   " . json_encode($actual[$i][$key] ?? 'MISSING') . "\n";
                    $errors++;
                    return false;
                }
            }
        }
        echo "  ✓ $label\n";
        $passed++;
        return true;
    }

    // ========================================
    // Test 1: Stage Funnel Counts
    // ========================================
    echo "Test 1: Stage Funnel Counts\n";
    echo "----------------------------\n";

    // Direct SQL query
    $stmt = $pdo->query("SELECT stage, COUNT(*) as count FROM candidates GROUP BY stage");
    $directFunnel = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $directFunnel[$row['stage']] = (int)$row['count'];
    }

    // Metrics function
    $metricsFunnel = getStageFunnel();

    $allStages = array_merge(array_keys($directFunnel), array_keys($metricsFunnel));
    $allStages = array_unique($allStages);

    foreach ($allStages as $stage) {
        $expected = $directFunnel[$stage] ?? 0;
        $actual = $metricsFunnel[$stage] ?? 0;
        assertEquals("Stage: $stage", $expected, $actual);
    }

    echo "\n";

    // ========================================
    // Test 2: College Performance
    // ========================================
    echo "Test 2: College Performance\n";
    echo "---------------------------\n";

    $stmt = $pdo->query("
        SELECT
            c.id as college_id,
            c.name as college_name,
            c.code as college_code,
            c.tier as college_tier,
            COUNT(ca.id) as total_candidates,
            SUM(CASE WHEN ca.stage IN ('selected', 'offer_sent', 'joined') THEN 1 ELSE 0 END) as selected_count,
            SUM(CASE WHEN ca.stage = 'joined' THEN 1 ELSE 0 END) as joined_count,
            AVG(ca.ai_score) as avg_ai_score
        FROM colleges c
        LEFT JOIN candidates ca ON c.id = ca.college_id
        WHERE c.is_active = 1
        GROUP BY c.id
        ORDER BY total_candidates DESC
    ");
    $directColleges = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $metricsColleges = getCollegePerformance();

    assertEqualArrays("College Performance", $directColleges, $metricsColleges, ['college_id']);

    echo "\n";

    // ========================================
    // Test 3: Role Performance
    // ========================================
    echo "Test 3: Role Performance\n";
    echo "------------------------\n";

    $stmt = $pdo->query("
        SELECT
            r.id as role_id,
            r.title as role_title,
            r.department as role_department,
            COUNT(ca.id) as total_candidates,
            SUM(CASE WHEN ca.stage IN ('selected', 'offer_sent', 'joined') THEN 1 ELSE 0 END) as selected_count,
            SUM(CASE WHEN ca.stage = 'joined' THEN 1 ELSE 0 END) as joined_count,
            AVG(ca.ai_score) as avg_ai_score,
            AVG(ca.percentage) as avg_percentage,
            AVG(ca.cgpa) as avg_cgpa
        FROM roles r
        LEFT JOIN candidates ca ON r.id = ca.role_id
        WHERE r.is_active = 1
        GROUP BY r.id
        ORDER BY total_candidates DESC
    ");
    $directRoles = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $metricsRoles = getRolePerformance();

    assertEqualArrays("Role Performance", $directRoles, $metricsRoles, ['role_id']);

    echo "\n";

    // ========================================
    // Test 4: Source Distribution
    // ========================================
    echo "Test 4: Source Distribution\n";
    echo "---------------------------\n";

    $stmt = $pdo->query("
        SELECT
            source,
            COUNT(*) as count,
            SUM(CASE WHEN stage IN ('selected', 'offer_sent', 'joined') THEN 1 ELSE 0 END) as selected_count
        FROM candidates
        WHERE source IS NOT NULL AND source != ''
        GROUP BY source
        ORDER BY count DESC
    ");
    $directSources = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $metricsSources = getSourceDistribution();

    assertEqualArrays("Source Distribution", $directSources, $metricsSources, ['source']);

    echo "\n";

    // ========================================
    // Test 5: Conversion Funnel
    // ========================================
    echo "Test 5: Conversion Funnel\n";
    echo "-------------------------\n";

    // Direct calculation
    $stages = ['applied', 'screened', 'test_sent', 'test_completed', 'interview_scheduled', 'interviewed', 'selected', 'offer_sent', 'joined'];
    $directConversion = [];

    foreach ($stages as $stage) {
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM candidates WHERE stage = ?");
        $stmt->execute([$stage]);
        $count = (int)$stmt->fetchColumn();

        $prevCount = 0;
        if ($stage !== 'applied') {
            $prevStage = $stages[array_search($stage, $stages) - 1];
            $stmt = $pdo->prepare("SELECT COUNT(*) FROM candidates WHERE stage = ?");
            $stmt->execute([$prevStage]);
            $prevCount = (int)$stmt->fetchColumn();
        }

        $conversionRate = $prevCount > 0 ? round(($count / $prevCount) * 100, 2) : 0;

        $directConversion[] = [
            'stage' => $stage,
            'count' => $count,
            'prev_count' => $prevCount,
            'conversion_rate' => $conversionRate,
        ];
    }

    $metricsConversion = getConversionFunnel();

    assertEqualArrays("Conversion Funnel", $directConversion, $metricsConversion, ['stage']);

    echo "\n";

    // ========================================
    // Test 6: Monthly Trends
    // ========================================
    echo "Test 6: Monthly Trends (Last 12 months)\n";
    echo "----------------------------------------\n";

    $stmt = $pdo->query("
        SELECT
            DATE_FORMAT(applied_at, '%Y-%m') as month,
            COUNT(*) as applications,
            SUM(CASE WHEN stage IN ('selected', 'offer_sent', 'joined') THEN 1 ELSE 0 END) as selected,
            SUM(CASE WHEN stage = 'joined' THEN 1 ELSE 0 END) as joined
        FROM candidates
        WHERE applied_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
        GROUP BY DATE_FORMAT(applied_at, '%Y-%m')
        ORDER BY month
    ");
    $directMonthly = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $metricsMonthly = getMonthlyTrends(12);

    assertEqualArrays("Monthly Trends", $directMonthly, $metricsMonthly, ['month']);

    echo "\n";

    // ========================================
    // Test 7: AI Score Distribution
    // ========================================
    echo "Test 7: AI Score Distribution\n";
    echo "-----------------------------\n";

    $bins = [
        ['min' => 0, 'max' => 19, 'label' => '0-19'],
        ['min' => 20, 'max' => 39, 'label' => '20-39'],
        ['min' => 40, 'max' => 59, 'label' => '40-59'],
        ['min' => 60, 'max' => 79, 'label' => '60-79'],
        ['min' => 80, 'max' => 100, 'label' => '80-100'],
    ];

    $directAIDist = [];
    foreach ($bins as $bin) {
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM candidates WHERE ai_score BETWEEN ? AND ?");
        $stmt->execute([$bin['min'], $bin['max']]);
        $count = (int)$stmt->fetchColumn();
        $directAIDist[] = ['range' => $bin['label'], 'count' => $count];
    }

    $metricsAIDist = getAIDistribution();

    assertEqualArrays("AI Score Distribution", $directAIDist, $metricsAIDist, ['range']);

    echo "\n";

    // ========================================
    // Test 8: Screening Pass Rates
    // ========================================
    echo "Test 8: Screening Pass Rates\n";
    echo "----------------------------\n";

    $stmt = $pdo->query("
        SELECT
            screening_status,
            COUNT(*) as count
        FROM candidates
        WHERE screening_status IS NOT NULL
        GROUP BY screening_status
    ");
    $directScreening = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $directScreening[$row['screening_status']] = (int)$row['count'];
    }

    $metricsScreening = getScreeningStats();

    foreach (['passed', 'failed', 'pending'] as $status) {
        $expected = $directScreening[$status] ?? 0;
        $actual = $metricsScreening[$status] ?? 0;
        assertEquals("Screening: $status", $expected, $actual);
    }

    echo "\n";

    // ========================================
    // Test 9: Summary Stats
    // ========================================
    echo "Test 9: Summary Statistics\n";
    echo "--------------------------\n";

    $directSummary = [];
    $stmt = $pdo->query("SELECT COUNT(*) FROM candidates");
    $directSummary['total_candidates'] = (int)$stmt->fetchColumn();

    $stmt = $pdo->query("SELECT COUNT(*) FROM candidates WHERE stage IN ('selected', 'offer_sent', 'joined')");
    $directSummary['selected_candidates'] = (int)$stmt->fetchColumn();

    $stmt = $pdo->query("SELECT COUNT(*) FROM candidates WHERE stage = 'joined'");
    $directSummary['joined_candidates'] = (int)$stmt->fetchColumn();

    $stmt = $pdo->query("SELECT COUNT(*) FROM candidates WHERE stage = 'dropped'");
    $directSummary['dropped_candidates'] = (int)$stmt->fetchColumn();

    $stmt = $pdo->query("SELECT AVG(ai_score) FROM candidates WHERE ai_score IS NOT NULL");
    $directSummary['avg_ai_score'] = round((float)$stmt->fetchColumn(), 2);

    $stmt = $pdo->query("SELECT AVG(percentage) FROM candidates WHERE percentage IS NOT NULL");
    $directSummary['avg_percentage'] = round((float)$stmt->fetchColumn(), 2);

    $stmt = $pdo->query("SELECT AVG(cgpa) FROM candidates WHERE cgpa IS NOT NULL");
    $directSummary['avg_cgpa'] = round((float)$stmt->fetchColumn(), 2);

    $metricsSummary = getSummaryStats();

    foreach ($directSummary as $key => $value) {
        $tolerance = in_array($key, ['avg_ai_score', 'avg_percentage', 'avg_cgpa']) ? 0.01 : 0;
        assertEquals("Summary: $key", $value, $metricsSummary[$key] ?? 0, $tolerance);
    }

    echo "\n";

    // ========================================
    // Test 10: Pipeline Velocity (Time in Stage)
    // ========================================
    echo "Test 10: Pipeline Velocity (Avg Days in Stage)\n";
    echo "-----------------------------------------------\n";

    $stmt = $pdo->query("
        SELECT
            sh.to_stage as stage,
            AVG(DATEDIFF(sh.created_at,
                (SELECT MAX(sh2.created_at) FROM stage_history sh2
                 WHERE sh2.candidate_id = sh.candidate_id
                 AND sh2.created_at < sh.created_at)
            )) as avg_days
        FROM stage_history sh
        WHERE sh.to_stage != 'dropped'
        GROUP BY sh.to_stage
    ");
    $directVelocity = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $directVelocity[$row['stage']] = $row['avg_days'] ? round((float)$row['avg_days'], 2) : 0;
    }

    $metricsVelocity = getPipelineVelocity();

    foreach (array_merge(array_keys($directVelocity), array_keys($metricsVelocity)) as $stage) {
        $expected = $directVelocity[$stage] ?? 0;
        $actual = $metricsVelocity[$stage] ?? 0;
        assertEquals("Velocity: $stage", $expected, $actual, 0.5); // Allow 0.5 day tolerance
    }

    echo "\n";

    // ========================================
    // Test 11: ChangeStage() Consistency
    // ========================================
    echo "Test 11: ChangeStage() Function Test\n";
    echo "-------------------------------------\n";

    // Create a test candidate
    $stmt = $pdo->prepare("
        INSERT INTO candidates (full_name, email, phone, college_id, role_id, graduation_year, branch, percentage, cgpa, stage, applied_at, created_at, updated_at)
        VALUES ('Test Candidate', 'test_consistency_' . UNIX_TIMESTAMP() . '@example.com', '+91-9999999999', 1, 1, 2024, 'Computer Science', 80, 8.5, 'applied', NOW(), NOW(), NOW())
    ");
    $stmt->execute();
    $testCandidateId = $pdo->lastInsertId();

    // Test changeStage function
    require_once __DIR__ . '/../lib/stage.php';

    $result = changeStage($pdo, $testCandidateId, 'screened', 1, 'Test User', 'Consistency test');
    assertEquals("changeStage: applied->screened", true, $result);

    // Verify stage updated
    $stmt = $pdo->prepare("SELECT stage FROM candidates WHERE id = ?");
    $stmt->execute([$testCandidateId]);
    $stage = $stmt->fetchColumn();
    assertEquals("Candidate stage updated", 'screened', $stage);

    // Verify history recorded
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM stage_history WHERE candidate_id = ? AND to_stage = 'screened'");
    $stmt->execute([$testCandidateId]);
    $historyCount = (int)$stmt->fetchColumn();
    assertEquals("Stage history recorded", 1, $historyCount);

    // Test invalid transition
    $result = @changeStage($pdo, $testCandidateId, 'joined', 1, 'Test User', 'Invalid transition');
    assertEquals("changeStage: invalid transition rejected", false, $result);

    // Cleanup
    $pdo->prepare("DELETE FROM stage_history WHERE candidate_id = ?")->execute([$testCandidateId]);
    $pdo->prepare("DELETE FROM candidates WHERE id = ?")->execute([$testCandidateId]);

    echo "\n";

    // ========================================
    // Final Summary
    // ========================================
    echo "========================================\n";
    echo "  Test Summary\n";
    echo "========================================\n";
    echo "  Passed:  $passed\n";
    echo "  Errors:  $errors\n";
    echo "  Warnings: $warnings\n";
    echo "\n";

    if ($errors > 0) {
        echo "✗ CONSISTENCY CHECK FAILED\n";
        exit(1);
    } else {
        echo "✓ ALL CONSISTENCY CHECKS PASSED\n";
        exit(0);
    }

} catch (Exception $e) {
    echo "\n✗ Test execution failed: " . $e->getMessage() . "\n";
    echo "Stack trace:\n" . $e->getTraceAsString() . "\n";
    exit(1);
}