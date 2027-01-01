-- Incremental migration: Multi-provider meeting support (Zoom, Microsoft Teams, Calendly).
-- Safe on existing databases; applied once via schema_migrations.

ALTER TABLE `zoom_bookings`
  ADD COLUMN `provider` VARCHAR(24) NOT NULL DEFAULT 'zoom' AFTER `status`;

ALTER TABLE `prospects`
  MODIFY COLUMN `source`
    ENUM('zoom_booking', 'teams_booking', 'calendly_booking', 'concept_note')
    NOT NULL;
