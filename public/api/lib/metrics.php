<?php
/**
 * Metrics & Calculations
 * Single source of truth for all dashboard, pipeline, and export calculations.
 * All functions are pure (no side effects) and run on the server.
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/constants.php';
require_once __DIR__ . '/stages.php';

/**
 * Get all candidates with optional filters.
 * Used by pipeline, dashboard, and export.
 *
 * @param array $filters ['college_id', 'role_id', 'stage', 'recruiter_id', 'q']
 * @return array
 */
function getCandidates(array $filters = []): array
{
    $where = ['1=1'];
    $params = [];

    if (!empty($filters['college_id'])) {
        $where[] = 'c.college_id = ?';
        $params[] = $filters['college_id'];
    }
    if (!empty($filters['role_id'])) {
        $where[] = 'c.role_id = ?';
        $params[] = $filters['role_id'];
    }
    if (!empty($filters['stage']) && $filters['stage'] !== 'all') {
        $where[] = 'c.stage = ?';
        $params[] = $filters['stage'];
    }
    if (!empty($filters['recruiter_id'])) {
        $where[] = 'c.recruiter_id = ?';
        $params[] = $filters['recruiter_id'];
    }
    if (!empty($filters['q'])) {
        $where[] = '(c.name LIKE ? OR c.email LIKE ? OR c.phone LIKE ? OR c.notes LIKE ?)';
        $search = '%' . $filters['q'] . '%';
        $params = array_merge($params, [$search, $search, $search, $search]);
    }

    $sql = '
        SELECT c.*, col.name as college_name, col.city as college_city,
               r.name as role_name, r.area as role_area, r.planned_headcount,
               u.name as recruiter_name
        FROM candidates c
        JOIN colleges col ON c.college_id = col.id
        JOIN roles r ON c.role_id = r.id
        LEFT JOIN users u ON c.recruiter_id = u.id
        WHERE ' . implode(' AND ', $where) . '
        ORDER BY c.last_stage_change DESC
    ';

    return dbSelect($sql, $params);
}

/**
 * Get candidates with screening data for export/detail.
 *
 * @param array $filters
 * @return array
 */
function getCandidatesWithScreening(array $filters = []): array
{
    $where = ['1=1'];
    $params = [];

    if (!empty($filters['college_id'])) {
        $where[] = 'c.college_id = ?';
        $params[] = $filters['college_id'];
    }
    if (!empty($filters['role_id'])) {
        $where[] = 'c.role_id = ?';
        $params[] = $filters['role_id'];
    }
    if (!empty($filters['stage']) && $filters['stage'] !== 'all') {
        $where[] = 'c.stage = ?';
        $params[] = $filters['stage'];
    }
    if (!empty($filters['recruiter_id'])) {
        $where[] = 'c.recruiter_id = ?';
        $params[] = $filters['recruiter_id'];
    }
    if (!empty($filters['q'])) {
        $where[] = '(c.name LIKE ? OR c.email LIKE ? OR c.phone LIKE ? OR c.notes LIKE ?)';
        $search = '%' . $filters['q'] . '%';
        $params = array_merge($params, [$search, $search, $search, $search]);
    }

    $sql = '
        SELECT c.*, s.*, col.name as college_name, col.city as college_city,
               r.name as role_name, r.area as role_area, r.planned_headcount, r.keywords as role_keywords,
               u.name as recruiter_name
        FROM candidates c
        JOIN colleges col ON c.college_id = col.id
        JOIN roles r ON c.role_id = r.id
        LEFT JOIN users u ON c.recruiter_id = u.id
        LEFT JOIN screenings s ON c.id = s.candidate_id
        WHERE ' . implode(' AND ', $where) . '
        ORDER BY c.last_stage_change DESC
    ';

    return dbSelect($sql, $params);
}

/**
 * Get funnel data for a group of candidates (by college or role).
 * Returns reached counts and conversion % between stages.
 *
 * @param array $candidates Array of candidate rows (must have 'id' and 'stage')
 * @return array ['reached' => [], 'conversion' => [], 'current' => [], 'dropped' => []]
 */
function calculateFunnel(array $candidates): array
{
    $candidateIds = array_column($candidates, 'id');

    if (empty($candidateIds)) {
        $empty = array_fill_keys(STAGES, 0);
        return [
            'reached' => $empty,
            'conversion' => $empty,
            'current' => $empty,
            'dropped' => 0,
        ];
    }

    // Get furthest stage reached for each candidate (from history)
    $placeholders = implode(',', array_fill(0, count($candidateIds), '?'));
    $history = dbSelect("
        SELECT candidate_id, to_stage
        FROM stage_history
        WHERE candidate_id IN ($placeholders)
        ORDER BY candidate_id, changed_at
    ", $candidateIds);

    // Build furthest stage per candidate
    $furthest = [];
    foreach ($history as $row) {
        $rank = STAGE_RANK[$row['to_stage']] ?? 0;
        $currentRank = $furthest[$row['candidate_id']]['rank'] ?? 0;
        if ($rank > $currentRank) {
            $furthest[$row['candidate_id']] = ['stage' => $row['to_stage'], 'rank' => $rank];
        }
    }

    // Also check current stage
    foreach ($candidates as $c) {
        $currentRank = STAGE_RANK[$c['stage']] ?? 0;
        $existingRank = $furthest[$c['id']]['rank'] ?? 0;
        if ($currentRank > $existingRank) {
            $furthest[$c['id']] = ['stage' => $c['stage'], 'rank' => $currentRank];
        }
    }

    // Count reached per stage
    $reached = array_fill_keys(STAGES, 0);
    foreach ($furthest as $data) {
        $stage = $data['stage'];
        // A candidate who reached stage S also reached all earlier stages
        foreach (STAGES as $s) {
            if ((STAGE_RANK[$s] ?? 0) <= $data['rank']) {
                $reached[$s]++;
            }
        }
    }

    // Current stage counts
    $current = array_fill_keys(STAGES, 0);
    foreach ($candidates as $c) {
        $current[$c['stage']]++;
    }

    // Dropped count
    $dropped = $current['dropped'] ?? 0;

    // Conversion % between consecutive stages
    $conversion = [];
    $mainStages = ['contacted', 'applied', 'shortlisted', 'interviewed', 'offered', 'joined'];
    for ($i = 0; $i < count($mainStages) - 1; $i++) {
        $from = $mainStages[$i];
        $to = $mainStages[$i + 1];
        $denom = $reached[$from] ?? 0;
        $num = $reached[$to] ?? 0;
        $conversion["{$from}_to_{$to}"] = $denom > 0 ? round(($num / $denom) * 100, 1) : null;
    }
    // Overall conversion
    $overallDenom = $reached['contacted'] ?? 0;
    $overallNum = $reached['joined'] ?? 0;
    $conversion['overall'] = $overallDenom > 0 ? round(($overallNum / $overallDenom) * 100, 1) : null;

    return [
        'reached' => $reached,
        'conversion' => $conversion,
        'current' => $current,
        'dropped' => $dropped,
    ];
}

/**
 * Get funnel by college.
 *
 * @return array
 */
function getFunnelByCollege(): array
{
    $colleges = dbSelect('SELECT id, name, city FROM colleges ORDER BY name');
    $result = [];

    foreach ($colleges as $college) {
        $candidates = getCandidates(['college_id' => $college['id']]);
        $funnel = calculateFunnel($candidates);
        $funnel['college'] = $college;
        $funnel['total'] = count($candidates);
        $result[] = $funnel;
    }

    return $result;
}

/**
 * Get funnel by role.
 *
 * @return array
 */
function getFunnelByRole(): array
{
    $roles = dbSelect('SELECT id, name, area, planned_headcount FROM roles ORDER BY name');
    $result = [];

    foreach ($roles as $role) {
        $candidates = getCandidates(['role_id' => $role['id']]);
        $funnel = calculateFunnel($candidates);
        $funnel['role'] = $role;
        $funnel['total'] = count($candidates);
        $result[] = $funnel;
    }

    return $result;
}

/**
 * Get current stage counts (overall).
 *
 * @return array
 */
function getCurrentStageCounts(): array
{
    $counts = array_fill_keys(STAGES, 0);
    $rows = dbSelect('SELECT stage, COUNT(*) as cnt FROM candidates GROUP BY stage');
    foreach ($rows as $row) {
        $counts[$row['stage']] = (int)$row['cnt'];
    }
    return $counts;
}

/**
 * Get planned vs filled headcount per role.
 *
 * @return array
 */
function getHeadcountStatus(): array
{
    $roles = dbSelect('SELECT id, name, area, planned_headcount FROM roles ORDER BY name');
    $result = [];

    foreach ($roles as $role) {
        $filled = dbSelectOne("
            SELECT COUNT(*) as cnt FROM candidates
            WHERE role_id = ? AND stage = 'joined'
        ", [$role['id']]);

        $offered = dbSelectOne("
            SELECT COUNT(*) as cnt FROM candidates
            WHERE role_id = ? AND stage = 'offered'
        ", [$role['id']]);

        $filledCount = $filled['cnt'] ?? 0;
        $offeredCount = $offered['cnt'] ?? 0;
        $planned = (int)$role['planned_headcount'];
        $gap = $planned - $filledCount;

        $result[] = [
            'role' => $role,
            'planned' => $planned,
            'filled' => $filledCount,
            'gap' => max(0, $gap),
            'offered' => $offeredCount,
            'progress' => $planned > 0 ? round(($filledCount / $planned) * 100, 1) : 0,
        ];
    }

    return $result;
}

/**
 * Get average days in each stage by college.
 * Only completed stays count (not current open stage).
 *
 * @return array
 */
function getAvgDaysByCollege(): array
{
    $colleges = dbSelect('SELECT id, name FROM colleges ORDER BY name');
    $result = [];

    foreach ($colleges as $college) {
        $candidateIds = dbSelect('SELECT id FROM candidates WHERE college_id = ?', [$college['id']]);
        $ids = array_column($candidateIds, 'id');

        if (empty($ids)) {
            $result[] = ['college' => $college, 'stages' => []];
            continue;
        }

        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $history = dbSelect("
            SELECT candidate_id, to_stage, changed_at
            FROM stage_history
            WHERE candidate_id IN ($placeholders)
            ORDER BY candidate_id, changed_at
        ", $ids);

        // Group by candidate
        $byCandidate = [];
        foreach ($history as $row) {
            $byCandidate[$row['candidate_id']][] = $row;
        }

        // Calculate durations for completed stages
        $stageDurations = [];
        foreach ($byCandidate as $candHistory) {
            for ($i = 0; $i < count($candHistory) - 1; $i++) {
                $from = new DateTime($candHistory[$i]['changed_at']);
                $to = new DateTime($candHistory[$i + 1]['changed_at']);
                $days = $from->diff($to)->days;
                $stage = $candHistory[$i]['to_stage'];
                $stageDurations[$stage][] = $days;
            }
        }

        // Average per stage
        $averages = [];
        foreach ($stageDurations as $stage => $days) {
            $averages[$stage] = count($days) > 0 ? round(array_sum($days) / count($days), 1) : null;
        }

        $result[] = ['college' => $college, 'stages' => $averages];
    }

    return $result;
}

/**
 * Get drop reasons breakdown.
 *
 * @return array
 */
function getDropReasons(): array
{
    $byReason = dbSelect('
        SELECT drop_reason, COUNT(*) as cnt
        FROM candidates
        WHERE stage = "dropped" AND drop_reason IS NOT NULL
        GROUP BY drop_reason
        ORDER BY cnt DESC
    ');

    $byStage = dbSelect('
        SELECT dropped_from_stage, COUNT(*) as cnt
        FROM candidates
        WHERE stage = "dropped" AND dropped_from_stage IS NOT NULL
        GROUP BY dropped_from_stage
        ORDER BY cnt DESC
    ');

    return [
        'by_reason' => $byReason,
        'by_stage' => $byStage,
    ];
}

/**
 * Get summary cards for dashboard.
 *
 * @return array
 */
function getDashboardSummary(): array
{
    $total = dbSelectOne('SELECT COUNT(*) as cnt FROM candidates')['cnt'] ?? 0;
    $joined = dbSelectOne('SELECT COUNT(*) as cnt FROM candidates WHERE stage = "joined"')['cnt'] ?? 0;
    $offered = dbSelectOne('SELECT COUNT(*) as cnt FROM candidates WHERE stage = "offered"')['cnt'] ?? 0;
    $contacted = dbSelectOne('SELECT COUNT(*) as cnt FROM candidates WHERE stage IN ("contacted","applied","shortlisted","interviewed","offered","joined")')['cnt'] ?? 0;

    // Overall conversion
    $overallConv = $contacted > 0 ? round(($joined / $contacted) * 100, 1) : 0;

    // Best converting college (min 5 candidates)
    $colleges = dbSelect('
        SELECT c.id, c.name,
               COUNT(*) as total,
               SUM(CASE WHEN ca.stage = "joined" THEN 1 ELSE 0 END) as joined
        FROM colleges c
        JOIN candidates ca ON ca.college_id = c.id
        GROUP BY c.id
        HAVING total >= 5
    ');

    $bestCollege = null;
    $bestRate = 0;
    foreach ($colleges as $col) {
        $rate = $col['total'] > 0 ? ($col['joined'] / $col['total']) * 100 : 0;
        if ($rate > $bestRate) {
            $bestRate = $rate;
            $bestCollege = ['name' => $col['name'], 'rate' => round($rate, 1), 'joined' => $col['joined'], 'total' => $col['total']];
        }
    }

    // College with most hires
    $mostHires = dbSelectOne('
        SELECT c.name, COUNT(*) as cnt
        FROM colleges c
        JOIN candidates ca ON ca.college_id = c.id
        WHERE ca.stage = "joined"
        GROUP BY c.id
        ORDER BY cnt DESC
        LIMIT 1
    ');

    return [
        'total_candidates' => (int)$total,
        'joined' => (int)$joined,
        'offers_pending' => (int)$offered,
        'overall_conversion' => $overallConv,
        'best_converting_college' => $bestCollege,
        'most_hires_college' => $mostHires ? ['name' => $mostHires['name'], 'count' => (int)$mostHires['cnt']] : null,
    ];
}

/**
 * Get chart data for dashboard.
 *
 * @return array
 */
function getChartData(): array
{
    // Overall funnel bars
    $funnel = calculateFunnel(getCandidates());
    $funnelChart = [];
    foreach (['contacted','applied','shortlisted','interviewed','offered','joined'] as $stage) {
        $funnelChart[] = [
            'stage' => getStageLabel($stage),
            'reached' => $funnel['reached'][$stage] ?? 0,
            'current' => $funnel['current'][$stage] ?? 0,
        ];
    }

    // Hires by college
    $hiresByCollege = dbSelect('
        SELECT c.name, COUNT(*) as cnt
        FROM colleges c
        JOIN candidates ca ON ca.college_id = c.id
        WHERE ca.stage = "joined"
        GROUP BY c.id
        ORDER BY cnt DESC
    ');

    // Conversion % by college
    $convByCollege = dbSelect('
        SELECT c.name,
               COUNT(*) as total,
               SUM(CASE WHEN ca.stage = "joined" THEN 1 ELSE 0 END) as joined
        FROM colleges c
        JOIN candidates ca ON ca.college_id = c.id
        GROUP BY c.id
        HAVING total >= 3
        ORDER BY (joined/total) DESC
    ');

    return [
        'funnel' => $funnelChart,
        'hires_by_college' => $hiresByCollege,
        'conversion_by_college' => array_map(function($r) {
            return [
                'name' => $r['name'],
                'rate' => $r['total'] > 0 ? round(($r['joined'] / $r['total']) * 100, 1) : 0,
                'joined' => (int)$r['joined'],
                'total' => (int)$r['total'],
            ];
        }, $convByCollege),
    ];
}

/**
 * Get all data for dashboard in one call.
 *
 * @return array
 */
function getDashboardData(): array
{
    return [
        'summary' => getDashboardSummary(),
        'funnel_by_college' => getFunnelByCollege(),
        'funnel_by_role' => getFunnelByRole(),
        'current_stage_counts' => getCurrentStageCounts(),
        'headcount' => getHeadcountStatus(),
        'avg_days' => getAvgDaysByCollege(),
        'drop_reasons' => getDropReasons(),
        'charts' => getChartData(),
    ];
}

/**
 * Get candidate detail with full history and screening.
 *
 * @param int $candidateId
 * @return array|null
 */
function getCandidateDetail(int $candidateId): ?array
{
    $candidate = dbSelectOne('
        SELECT c.*, col.name as college_name, col.city as college_city,
               r.name as role_name, r.area as role_area, r.planned_headcount, r.keywords as role_keywords,
               u.name as recruiter_name
        FROM candidates c
        JOIN colleges col ON c.college_id = col.id
        JOIN roles r ON c.role_id = r.id
        LEFT JOIN users u ON c.recruiter_id = u.id
        WHERE c.id = ?
    ', [$candidateId]);

    if (!$candidate) return null;

    $screening = dbSelectOne('SELECT * FROM screenings WHERE candidate_id = ?', [$candidateId]);
    $history = getStageHistory($candidateId);
    $durations = getStageDurations($candidateId);
    $daysInCurrent = getDaysInCurrentStage($candidateId);

    return [
        'candidate' => $candidate,
        'screening' => $screening,
        'history' => $history,
        'durations' => $durations,
        'days_in_current_stage' => $daysInCurrent,
    ];
}

/**
 * Export pipeline data (for Excel).
 *
 * @param array $filters
 * @return array
 */
function exportPipeline(array $filters = []): array
{
    $candidates = getCandidatesWithScreening($filters);

    return array_map(function($c) {
        return [
            'Name' => $c['name'],
            'College' => $c['college_name'],
            'Role' => $c['role_name'],
            'Stage' => getStageLabel($c['stage']),
            'Last Change' => $c['last_stage_change'],
            'Days in Stage' => getDaysInCurrentStage($c['id']) ?? '',
            'Recruiter' => $c['recruiter_name'] ?? '',
            'Source' => $c['source'] ?? '',
            'Drop Reason' => $c['drop_reason'] ? getDropReasonLabel($c['drop_reason']) : '',
            'Email' => $c['email'] ?? '',
            'Phone' => $c['phone'] ?? '',
            '10th %' => $c['tenth_pct'] ?? '',
            '12th %' => $c['twelfth_pct'] ?? '',
            'UG CGPA' => $c['ug_cgpa'] ?? '',
            'PG' => $c['has_pg'] ? ($c['pg_score'] ?? 'Yes') : 'No',
            'Active Backlog' => $c['active_backlog'] ? 'Yes' : 'No',
            'Past Backlog' => $c['past_backlog'] ? 'Yes' : 'No',
            'AI Score' => $c['ai_score'] ?? '',
            'AI Verdict' => $c['ai_verdict'] ?? '',
            'Test 1' => $c['test1'] ?? '',
            'Test 2' => $c['test2'] ?? '',
            'HR Result' => $c['hr_result'] ?? '',
            'Notes' => $c['notes'] ?? '',
        ];
    }, $candidates);
}

/**
 * Export dashboard data (multi-sheet for Excel).
 *
 * @return array
 */
function exportDashboard(): array
{
    $data = getDashboardData();

    // By College sheet
    $byCollege = [];
    foreach ($data['funnel_by_college'] as $fc) {
        $row = ['College' => $fc['college']['name'], 'City' => $fc['college']['city'], 'Total' => $fc['total']];
        foreach (STAGES as $stage) {
            $row[getStageLabel($stage) . ' Reached'] = $fc['reached'][$stage] ?? 0;
            $row[getStageLabel($stage) . ' Current'] = $fc['current'][$stage] ?? 0;
        }
        foreach ($fc['conversion'] as $k => $v) {
            $row['Conv: ' . $k] = $v !== null ? $v . '%' : '—';
        }
        $row['Dropped'] = $fc['dropped'];
        $byCollege[] = $row;
    }

    // By Role sheet
    $byRole = [];
    foreach ($data['funnel_by_role'] as $fr) {
        $row = ['Role' => $fr['role']['name'], 'Area' => $fr['role']['area'], 'Planned' => $fr['role']['planned_headcount'], 'Total' => $fr['total']];
        foreach (STAGES as $stage) {
            $row[getStageLabel($stage) . ' Reached'] = $fr['reached'][$stage] ?? 0;
            $row[getStageLabel($stage) . ' Current'] = $fr['current'][$stage] ?? 0;
        }
        foreach ($fr['conversion'] as $k => $v) {
            $row['Conv: ' . $k] = $v !== null ? $v . '%' : '—';
        }
        $row['Dropped'] = $fr['dropped'];
        $byRole[] = $row;
    }

    // Current Stage sheet
    $currentStage = [];
    foreach (STAGES as $stage) {
        $currentStage[] = ['Stage' => getStageLabel($stage), 'Count' => $data['current_stage_counts'][$stage] ?? 0];
    }

    // Headcount sheet
    $headcount = [];
    foreach ($data['headcount'] as $h) {
        $headcount[] = [
            'Role' => $h['role']['name'],
            'Area' => $h['role']['area'],
            'Planned' => $h['planned'],
            'Filled' => $h['filled'],
            'Gap' => $h['gap'],
            'Offers Outstanding' => $h['offered'],
            'Progress %' => $h['progress'] . '%',
        ];
    }

    // Avg Days sheet
    $avgDays = [];
    foreach ($data['avg_days'] as $ad) {
        $row = ['College' => $ad['college']['name']];
        foreach (STAGES as $stage) {
            $row[getStageLabel($stage)] = $ad['stages'][$stage] ?? '—';
        }
        $avgDays[] = $row;
    }

    // Drop Reasons sheet
    $dropReasons = [];
    foreach ($data['drop_reasons']['by_reason'] as $dr) {
        $dropReasons[] = ['Reason' => getDropReasonLabel($dr['drop_reason']), 'Count' => (int)$dr['cnt']];
    }
    $dropReasonsByStage = [];
    foreach ($data['drop_reasons']['by_stage'] as $ds) {
        $dropReasonsByStage[] = ['Dropped From' => getStageLabel($ds['dropped_from_stage']), 'Count' => (int)$ds['cnt']];
    }

    // Stage History sheet (full audit trail)
    $history = dbSelect('
        SELECT c.name as candidate, col.name as college, r.name as role,
               sh.from_stage, sh.to_stage, sh.changed_at, sh.changed_by, sh.note
        FROM stage_history sh
        JOIN candidates c ON sh.candidate_id = c.id
        JOIN colleges col ON c.college_id = col.id
        JOIN roles r ON c.role_id = r.id
        ORDER BY sh.changed_at DESC
    ');

    $stageHistory = array_map(function($h) {
        return [
            'Candidate' => $h['candidate'],
            'College' => $h['college'],
            'Role' => $h['role'],
            'From Stage' => $h['from_stage'] ? getStageLabel($h['from_stage']) : '(start)',
            'To Stage' => getStageLabel($h['to_stage']),
            'Date' => $h['changed_at'],
            'Changed By' => $h['changed_by'],
            'Note' => $h['note'] ?? '',
        ];
    }, $history);

    return [
        'By College' => $byCollege,
        'By Role' => $byRole,
        'Current Stage' => $currentStage,
        'Headcount' => $headcount,
        'Avg Days' => $avgDays,
        'Drop Reasons' => $dropReasons,
        'Drop Reasons By Stage' => $dropReasonsByStage,
        'Stage History' => $stageHistory,
    ];
}