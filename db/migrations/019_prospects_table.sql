-- Incremental migration: Leads / prospects table for Zoom bookings and Concept Note requests.
-- When a prospect later registers (client, consultant, or firm), status flips to 'inactive'
-- with inactive_reason = 'registered' and converted_user_id set to users.id.

CREATE TABLE IF NOT EXISTS `prospects` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(190) NOT NULL,
  `full_name` VARCHAR(160) NULL,
  `phone` VARCHAR(64) NULL,
  `organization` VARCHAR(190) NULL,
  `audience` ENUM('Client', 'Consultant', 'Firm', 'Other') NOT NULL DEFAULT 'Other',
  `source` ENUM('zoom_booking', 'concept_note') NOT NULL,
  `source_detail` VARCHAR(240) NULL,
  `language` ENUM('en', 'ar') NOT NULL DEFAULT 'en',
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `inactive_reason` VARCHAR(64) NULL,
  `converted_user_id` BIGINT UNSIGNED NULL,
  `converted_at` TIMESTAMP NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_prospect_email` (`email`),
  INDEX `idx_prospect_status` (`status`),
  INDEX `idx_prospect_source` (`source`),
  INDEX `idx_prospect_converted_user` (`converted_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
