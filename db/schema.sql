-- IMS Campus Recruitment Pipeline Tracker + AI Screening
-- MySQL / MariaDB schema (utf8mb4, InnoDB)
-- Run this via tools/install.php (preferred) or manually

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- Users (staff: admin + recruiters)
DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(150) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('admin','recruiter') NOT NULL DEFAULT 'recruiter',
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Colleges
DROP TABLE IF EXISTS `colleges`;
CREATE TABLE `colleges` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(150) NOT NULL UNIQUE,
  `city` VARCHAR(80) NOT NULL,
  `contact_name` VARCHAR(100),
  `contact_email` VARCHAR(150),
  `contact_phone` VARCHAR(30),
  `drive_date` DATE,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Roles (job roles)
DROP TABLE IF EXISTS `roles`;
CREATE TABLE `roles` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL UNIQUE,
  `area` VARCHAR(60),
  `planned_headcount` INT NOT NULL DEFAULT 0,
  `keywords` TEXT,  -- comma-separated requirement keywords for AI check
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Candidates
DROP TABLE IF EXISTS `candidates`;
CREATE TABLE `candidates` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `college_id` INT NOT NULL,
  `role_id` INT NOT NULL,
  `email` VARCHAR(150),
  `phone` VARCHAR(30),
  `source` VARCHAR(40),  -- Google Form, Campus drive, Placement cell, Walk-in
  `recruiter_id` INT NULL,
  `stage` ENUM('contacted','applied','shortlisted','interviewed','offered','joined','dropped') NOT NULL,
  `last_stage_change` DATETIME NOT NULL,
  `notes` TEXT,
  `drop_reason` VARCHAR(80) NULL,
  `dropped_from_stage` VARCHAR(20) NULL,
  `consent_given` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL,
  FOREIGN KEY (`college_id`) REFERENCES `colleges`(`id`),
  FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`),
  FOREIGN KEY (`recruiter_id`) REFERENCES `users`(`id`),
  INDEX `idx_college` (`college_id`),
  INDEX `idx_role` (`role_id`),
  INDEX `idx_stage` (`stage`),
  INDEX `idx_recruiter` (`recruiter_id`),
  INDEX `idx_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Screenings (one row per candidate)
DROP TABLE IF EXISTS `screenings`;
CREATE TABLE `screenings` (
  `candidate_id` INT PRIMARY KEY,
  `tenth_pct` DECIMAL(5,2),
  `twelfth_pct` DECIMAL(5,2),
  `ug_cgpa` DECIMAL(4,2),
  `has_pg` TINYINT(1) DEFAULT 0,
  `pg_score` DECIMAL(5,2) NULL,
  `active_backlog` TINYINT(1) DEFAULT 0,
  `past_backlog` TINYINT(1) DEFAULT 0,
  `about_you` TEXT,
  `gate_result` ENUM('pending','pass','fail') DEFAULT 'pending',
  `failed_gate` VARCHAR(20) NULL,
  `ai_score` TINYINT NULL,
  `ai_verdict` ENUM('pending','fit','not_fit') DEFAULT 'pending',
  `ai_reasons` TEXT NULL,  -- JSON array
  `test1` ENUM('not_sent','sent','passed','failed') DEFAULT 'not_sent',
  `test2` ENUM('not_sent','sent','passed','failed') DEFAULT 'not_sent',
  `hr_result` ENUM('pending','recommended','rejected') DEFAULT 'pending',
  `hr_notes` TEXT NULL,
  FOREIGN KEY (`candidate_id`) REFERENCES `candidates`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Stage History (audit trail for waiting times)
DROP TABLE IF EXISTS `stage_history`;
CREATE TABLE `stage_history` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `candidate_id` INT NOT NULL,
  `from_stage` VARCHAR(20) NULL,
  `to_stage` VARCHAR(20) NOT NULL,
  `changed_at` DATETIME NOT NULL,
  `changed_by` VARCHAR(100) NOT NULL,  -- user name, or 'system'
  `note` VARCHAR(255) NULL,
  FOREIGN KEY (`candidate_id`) REFERENCES `candidates`(`id`) ON DELETE CASCADE,
  INDEX `idx_candidate` (`candidate_id`),
  INDEX `idx_changed_at` (`changed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Settings (eligibility cutoffs, AI threshold, test URLs, etc.)
DROP TABLE IF EXISTS `settings`;
CREATE TABLE `settings` (
  `k` VARCHAR(60) PRIMARY KEY,
  `v` VARCHAR(500) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Rate limiting for public apply endpoint
DROP TABLE IF EXISTS `rate_limit`;
CREATE TABLE `rate_limit` (
  `ip` VARCHAR(45) NOT NULL,
  `hit_at` DATETIME NOT NULL,
  INDEX `idx_ip_hit` (`ip`, `hit_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;

-- Default settings (inserted by install.php)
-- INSERT INTO `settings` (`k`, `v`) VALUES
-- ('min_tenth_pct', '80'),
-- ('min_twelfth_pct', '80'),
-- ('min_ug_cgpa', '8.0'),
-- ('min_pg_score', '8.0'),
-- ('reject_active_backlog', '1'),
-- ('reject_past_backlog', '1'),
-- ('ai_threshold', '60'),
-- ('ai_provider', 'mock'),
-- ('test1_url', ''),
-- ('test2_url', ''),
-- ('retention_months', '12');