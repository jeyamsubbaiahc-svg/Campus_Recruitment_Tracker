<?php
/**
 * Stage Management
 * The ONLY function that changes candidate stages.
 * Handles candidate table update, stage_history insert, validation.
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/constants.php';

/**
 * Change a candidate's stage.
 *
 * This is the SINGLE function that modifies stages. All stage changes
 * (apply flow, rules engine, quick-advance, HR card, Excel import)
 * MUST go through this function.
 *
 * In one transaction:
 * 1. Validates the transition
 * 2. Updates candidates table (stage, last_stage_change, drop_reason, dropped_from_stage)
 * 3. Inserts stage_history row
 * 4. Rejects 'dropped' without a reason
 *
 * @param PDO $pdo Database connection (from dbTransaction)
 * @param int $candidateId
 * @param string $newStage One of STAGES
 * @param string $by Who made the change (user name or 'system')
 * @param string|null $note Optional note
 * @param string|null $reason Required if newStage === 'dropped'
 * @return array ['ok' => true] or ['ok' => false, 'error' => ...]
 */
function changeStage(PDO $pdo, int $candidateId, string $newStage, string $by, ?string $note = null, ?string $reason = null): array
{
    // Validate stage
    if (!isValidStage($newStage)) {
        return ['ok' => false, 'error' => "Invalid stage: $newStage"];
    }

    // Dropped requires a reason
    if ($newStage === 'dropped' && empty($reason)) {
        return ['ok' => false, 'error' => 'Drop reason is required when moving to Dropped'];
    }

    if ($newStage === 'dropped' && !isValidDropReason($reason)) {
        return ['ok' => false, 'error' => "Invalid drop reason: $reason"];
    }

    // Get current candidate
    $stmt = $pdo->prepare('SELECT id, name, stage, last_stage_change FROM candidates WHERE id = ?');
    $stmt->execute([$candidateId]);
    $candidate = $stmt->fetch();

    if (!$candidate) {
        return ['ok' => false, 'error' => 'Candidate not found'];
    }

    $oldStage = $candidate['stage'];

    // No change needed
    if ($oldStage === $newStage) {
        return ['ok' => true, 'message' => 'Already in that stage'];
    }

    // Prevent moving from joined (terminal success state)
    if ($oldStage === 'joined' && $newStage !== 'joined') {
        return ['ok' => false, 'error' => 'Cannot move a Joined candidate to another stage'];
    }

    // Prepare update data
    $now = date('Y-m-d H:i:s');
    $dropReason = ($newStage === 'dropped') ? $reason : null;
    $droppedFrom = ($newStage === 'dropped') ? $oldStage : null;

    // Update candidate
    $stmt = $pdo->prepare('
        UPDATE candidates
        SET stage = ?, last_stage_change = ?, drop_reason = ?, dropped_from_stage = ?
        WHERE id = ?
    ');
    $stmt->execute([$newStage, $now, $dropReason, $droppedFrom, $candidateId]);

    // Insert history
    $stmt = $pdo->prepare('
        INSERT INTO stage_history (candidate_id, from_stage, to_stage, changed_at, changed_by, note)
        VALUES (?, ?, ?, ?, ?, ?)
    ');
    $stmt->execute([$candidateId, $oldStage, $newStage, $now, $by, $note]);

    return ['ok' => true];
}

/**
 * Convenience wrapper that runs changeStage in a transaction.
 * Use this from API endpoints (not from within another transaction).
 *
 * @param int $candidateId
 * @param string $newStage
 * @param string $by
 * @param string|null $note
 * @param string|null $reason
 * @return array
 */
function changeStageTxn(int $candidateId, string $newStage, string $by, ?string $note = null, ?string $reason = null): array
{
    return dbTransaction(function (PDO $pdo) use ($candidateId, $newStage, $by, $note, $reason) {
        return changeStage($pdo, $candidateId, $newStage, $by, $note, $reason);
    });
}

/**
 * Get stage history for a candidate.
 *
 * @param int $candidateId
 * @return array
 */
function getStageHistory(int $candidateId): array
{
    return dbSelect('
        SELECT from_stage, to_stage, changed_at, changed_by, note
        FROM stage_history
        WHERE candidate_id = ?
        ORDER BY changed_at ASC
    ', [$candidateId]);
}

/**
 * Get the furthest main stage a candidate has reached (based on history).
 * Used for funnel "reached" calculations.
 *
 * @param int $candidateId
 * @return string Stage name (one of STAGES, never 'dropped' unless never progressed)
 */
function getFurthestStageReached(int $candidateId): string
{
    $history = getStageHistory($candidateId);

    $maxRank = 0;
    $furthest = 'contacted';

    foreach ($history as $row) {
        $stage = $row['to_stage'];
        $rank = STAGE_RANK[$stage] ?? 0;
        if ($rank > $maxRank) {
            $maxRank = $rank;
            $furthest = $stage;
        }
    }

    // Also consider current stage if it's further
    $candidate = dbSelectOne('SELECT stage FROM candidates WHERE id = ?', [$candidateId]);
    if ($candidate) {
        $currentRank = STAGE_RANK[$candidate['stage']] ?? 0;
        if ($currentRank > $maxRank) {
            $furthest = $candidate['stage'];
        }
    }

    return $furthest;
}

/**
 * Calculate days spent in each completed stage for a candidate.
 * Returns array of [stage => days] for completed stays only.
 * Current (open) stage is NOT included in averages.
 *
 * @param int $candidateId
 * @return array
 */
function getStageDurations(int $candidateId): array
{
    $history = getStageHistory($candidateId);
    $durations = [];

    for ($i = 0; $i < count($history) - 1; $i++) {
        $from = new DateTime($history[$i]['changed_at']);
        $to = new DateTime($history[$i + 1]['changed_at']);
        $days = $from->diff($to)->days;
        $stage = $history[$i]['to_stage'];
        $durations[$stage] = ($durations[$stage] ?? 0) + $days;
    }

    return $durations;
}

/**
 * Get days in current stage (open stay).
 *
 * @param int $candidateId
 * @return int|null Days or null if no history
 */
function getDaysInCurrentStage(int $candidateId): ?int
{
    $candidate = dbSelectOne('SELECT last_stage_change FROM candidates WHERE id = ?', [$candidateId]);
    if (!$candidate) return null;

    $start = new DateTime($candidate['last_stage_change']);
    $now = new DateTime();
    return $start->diff($now)->days;
}

/**
 * Bulk stage change (for Excel import, etc.).
 * Runs each change in the same transaction.
 *
 * @param PDO $pdo
 * @param array $changes Array of [candidate_id, new_stage, by, note, reason]
 * @return array ['ok' => true, 'results' => [...]] or ['ok' => false, 'error' => ...]
 */
function bulkChangeStage(PDO $pdo, array $changes): array
{
    $results = [];

    foreach ($changes as $change) {
        $result = changeStage(
            $pdo,
            $change['candidate_id'],
            $change['new_stage'],
            $change['by'],
            $change['note'] ?? null,
            $change['reason'] ?? null
        );
        $results[] = $result;
        if (!$result['ok']) {
            return ['ok' => false, 'error' => 'Bulk change failed', 'results' => $results];
        }
    }

    return ['ok' => true, 'results' => $results];
}