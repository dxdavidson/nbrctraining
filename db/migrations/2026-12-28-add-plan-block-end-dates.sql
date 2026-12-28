BEGIN;

ALTER TABLE plans
    ADD COLUMN end_date DATE,
    ADD CONSTRAINT chk_plans_date_range CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date);

ALTER TABLE blocks
    ADD COLUMN end_date DATE,
    ADD CONSTRAINT chk_blocks_date_range CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date);

COMMIT;
