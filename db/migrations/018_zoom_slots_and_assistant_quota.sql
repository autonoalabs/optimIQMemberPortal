-- Incremental migration: Zoom weekend booking slots + persistent AI assistant daily quota.
-- Safe on existing databases (`CREATE TABLE IF NOT EXISTS`).

CREATE TABLE IF NOT EXISTS `zoom_slots` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slot_date` DATE NOT NULL,
  `start_time` TIME NOT NULL,
  `end_time` TIME NOT NULL,
  `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Dubai',
  `capacity` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `booked_count` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `label` VARCHAR(120) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_zoom_slot_datetime` (`slot_date`, `start_time`),
  INDEX `idx_zoom_slot_active_date` (`is_active`, `slot_date`, `start_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `zoom_bookings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slot_id` BIGINT UNSIGNED NOT NULL,
  `full_name` VARCHAR(160) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `phone` VARCHAR(64) NULL,
  `organization` VARCHAR(190) NULL,
  `audience` ENUM('Client', 'Consultant', 'Firm', 'Other') NOT NULL DEFAULT 'Client',
  `topic` VARCHAR(240) NULL,
  `language` ENUM('en', 'ar') NOT NULL DEFAULT 'en',
  `status` ENUM('confirmed', 'cancelled') NOT NULL DEFAULT 'confirmed',
  `zoom_meeting_id` VARCHAR(64) NULL,
  `zoom_join_url` VARCHAR(512) NULL,
  `zoom_start_url` VARCHAR(1024) NULL,
  `zoom_password` VARCHAR(64) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_zoom_booking_slot` (`slot_id`),
  INDEX `idx_zoom_booking_email` (`email`),
  CONSTRAINT `fk_zoom_bookings_slot`
    FOREIGN KEY (`slot_id`) REFERENCES `zoom_slots` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ai_assistant_daily_usage` (
  `usage_date` DATE NOT NULL,
  `request_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`usage_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
