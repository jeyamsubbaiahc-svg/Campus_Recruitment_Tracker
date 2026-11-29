<?php
/**
 * Controlled Lists & Constants
 * Single source of truth for stages, drop reasons, sources, etc.
 */

// Main funnel stages (in order)
const STAGES = [
    'contacted',
    'applied',
    'shortlisted',
    'interviewed',
    'offered',
    'joined',
    'dropped'
];

// Stage rank for calculations (higher = further in funnel)
const STAGE_RANK = [
    'contacted'    => 1,
    'applied'      => 2,
    'shortlisted'  => 3,
    'interviewed'  => 4,
    'offered'      => 5,
    'joined'       => 6,
    'dropped'      => 0,  // special: not in funnel progression
];

// Human-readable stage labels
const STAGE_LABELS = [
    'contacted'    => 'Contacted',
    'applied'      => 'Applied',
    'shortlisted'  => 'Shortlisted',
    'interviewed'  => 'Interviewed',
    'offered'      => 'Offered',
    'joined'       => 'Joined',
    'dropped'      => 'Dropped',
];

// Sub-stages of Shortlisted (for test tracking)
const SUB_STAGES = [
    'test1_not_sent' => 'Test 1: Not Sent',
    'test1_sent'     => 'Test 1: Sent',
    'test1_passed'   => 'Test 1: Passed',
    'test1_failed'   => 'Test 1: Failed',
    'test2_not_sent' => 'Test 2: Not Sent',
    'test2_sent'     => 'Test 2: Sent',
    'test2_passed'   => 'Test 2: Passed',
    'test2_failed'   => 'Test 2: Failed',
];

// Drop reasons (controlled vocabulary)
const DROP_REASONS = [
    '10th below cutoff'           => '10th % below cutoff',
    '12th below cutoff'           => '12th % below cutoff',
    'UG below cutoff'             => 'UG CGPA below cutoff',
    'PG below cutoff'             => 'PG marks below cutoff',
    'Backlog'                     => 'Active or past backlog',
    'AI: not a fit'               => 'AI screening: not a fit',
    'Failed aptitude test 1'      => 'Failed aptitude test 1',
    'Failed aptitude test 2'      => 'Failed aptitude test 2',
    'Rejected after HR interview' => 'Rejected after HR interview',
    'Not interested'              => 'Candidate not interested',
    'Declined offer'              => 'Declined offer',
    'Better offer elsewhere'      => 'Better offer elsewhere',
    'No response'                 => 'No response from candidate',
    'Other'                       => 'Other reason',
];

// Gate names (for screening logic, in order)
const GATES = [
    'gate_10th'     => '10th %',
    'gate_12th'     => '12th %',
    'gate_ug'       => 'UG CGPA',
    'gate_pg'       => 'PG marks',
    'gate_backlog'  => 'Backlog check',
];

// Gate to drop reason mapping
const GATE_DROP_REASON = [
    'gate_10th'    => '10th below cutoff',
    'gate_12th'    => '12th below cutoff',
    'gate_ug'      => 'UG below cutoff',
    'gate_pg'      => 'PG below cutoff',
    'gate_backlog' => 'Backlog',
];

// Candidate sources
const SOURCES = [
    'Google Form',
    'Campus drive',
    'Placement cell',
    'Walk-in',
];

// User roles
const USER_ROLES = ['admin', 'recruiter'];

// AI verdicts
const AI_VERDICTS = ['pending', 'fit', 'not_fit'];

// Test statuses
const TEST_STATUSES = ['not_sent', 'sent', 'passed', 'failed'];

// HR results
const HR_RESULTS = ['pending', 'recommended', 'rejected'];

// Settings keys with defaults
const SETTINGS_DEFAULTS = [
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

// Sample recruiters (for seeding)
const SAMPLE_RECRUITERS = [
    ['name' => 'Asha Nair',    'email' => 'asha.nair@ims.com',    'password' => 'Recruiter@123'],
    ['name' => 'Ravi Menon',   'email' => 'ravi.menon@ims.com',   'password' => 'Recruiter@123'],
    ['name' => 'Meera Iyer',   'email' => 'meera.iyer@ims.com',   'password' => 'Recruiter@123'],
];

// Sample admin (for seeding)
const SAMPLE_ADMIN = [
    'name' => 'Admin User',
    'email' => 'admin@ims.com',
    'password' => 'Admin@123',
];

/**
 * Get the next stage in the funnel.
 *
 * @param string $currentStage
 * @return string|null Next stage or null if at end
 */
function getNextStage(string $currentStage): ?string
{
    $rank = STAGE_RANK[$currentStage] ?? 0;
    foreach (STAGES as $stage) {
        if ((STAGE_RANK[$stage] ?? 0) === $rank + 1) {
            return $stage;
        }
    }
    return null;
}

/**
 * Check if stage A is before stage B in the funnel.
 *
 * @param string $stageA
 * @param string $stageB
 * @return bool
 */
function isStageBefore(string $stageA, string $stageB): bool
{
    return (STAGE_RANK[$stageA] ?? 0) < (STAGE_RANK[$stageB] ?? 0);
}

/**
 * Validate a stage value.
 *
 * @param string $stage
 * @return bool
 */
function isValidStage(string $stage): bool
{
    return in_array($stage, STAGES, true);
}

/**
 * Validate a drop reason.
 *
 * @param string $reason
 * @return bool
 */
function isValidDropReason(string $reason): bool
{
    return array_key_exists($reason, DROP_REASONS);
}

/**
 * Get human label for a stage.
 *
 * @param string $stage
 * @return string
 */
function getStageLabel(string $stage): string
{
    return STAGE_LABELS[$stage] ?? $stage;
}

/**
 * Get human label for a drop reason.
 *
 * @param string $reason
 * @return string
 */
function getDropReasonLabel(string $reason): string
{
    return DROP_REASONS[$reason] ?? $reason;
}