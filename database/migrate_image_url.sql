-- ════════════════════════════════════════════════════════
--  LibraryHub — Migration: Add image_url column to books
--  Run this ONCE against your library_management database.
-- ════════════════════════════════════════════════════════

USE library_management;

-- Add image_url column if it doesn't already exist
ALTER TABLE books
    ADD COLUMN IF NOT EXISTS image_url VARCHAR(500) NULL DEFAULT NULL
    COMMENT 'Cover image: full URL (https://...) or local path (/uploads/filename.jpg)';

-- Verify
SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, COLUMN_DEFAULT, COLUMN_COMMENT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'library_management'
  AND TABLE_NAME   = 'books'
  AND COLUMN_NAME  = 'image_url';
