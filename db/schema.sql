-- PostgreSQL schema generated from docs/database-schema.md

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE plans (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_code   TEXT NOT NULL,
    title       TEXT NOT NULL,
    description TEXT,
    start_date  DATE,
    end_date    DATE,
    published   BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT chk_plans_date_range CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
    CONSTRAINT uq_plans_plan_code UNIQUE (plan_code)
);

CREATE TABLE blocks (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id     UUID NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
    block_code  TEXT NOT NULL,
    title       TEXT NOT NULL,
    description TEXT,
    start_date  DATE,
    end_date    DATE,
    published   BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT chk_blocks_date_range CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
    CONSTRAINT uq_blocks_plan_id_block_code UNIQUE (plan_id, block_code)
);

CREATE TABLE workouts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    block_id        UUID NOT NULL REFERENCES blocks (id) ON DELETE CASCADE,
    wk_type         TEXT,
    workout_code    TEXT NOT NULL,
    week_commencing DATE,
    description     TEXT,
    sort_order      INTEGER,
    level           TEXT,
    ergdata_url     TEXT,
    CONSTRAINT uq_workouts_block_id_workout_code UNIQUE (block_id, workout_code)
);

CREATE TABLE intervals (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workout_id      UUID NOT NULL REFERENCES workouts (id) ON DELETE CASCADE,
    interval_code   TEXT NOT NULL,
    interval_order  INTEGER NOT NULL,
    repeat_count    INTEGER NOT NULL,
    work_kind       TEXT,
    work_value      INTEGER,
    spm             INTEGER,
    recovery_kind   TEXT,
    recovery_value  REAL,
    target_mode     TEXT,
    target_value    REAL,
    CONSTRAINT uq_intervals_workout_id_interval_code UNIQUE (workout_id, interval_code),
    CONSTRAINT uq_intervals_workout_id_interval_order UNIQUE (workout_id, interval_order)
);

CREATE INDEX idx_blocks_plan_id ON blocks (plan_id);
CREATE INDEX idx_workouts_block_id ON workouts (block_id);
CREATE INDEX idx_intervals_workout_id ON intervals (workout_id);

CREATE TABLE drills (
    drill_code  TEXT PRIMARY KEY CHECK (drill_code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    category    TEXT NOT NULL CHECK (category IN ('ergo', 'on-the-water')),
    title       TEXT NOT NULL CHECK (length(trim(title)) > 0),
    description TEXT NOT NULL DEFAULT '',
    video_url   TEXT NOT NULL CHECK (video_url ~ '^https?://'),
    sort_order  INTEGER NOT NULL DEFAULT 0
);

INSERT INTO drills (drill_code, category, title, description, video_url, sort_order) VALUES
('rowing-machine-technique', 'ergo', 'Rowing Machine Technique', '2 min introduction to good technique on rowing machine', 'http://www.youtube.com/watch?v=4zWu1yuJ0_g', 10),
('pick-drill', 'ergo', 'Pick Drill', $md$Teaches the correct sequence of the recovery phase hands away->body pivot->bend legs. This sequence is as critical in a boat as on the machine, with the added complexity that for the boat to be efficient and fast, the whole crew must coordinate these movements together. When you are on the rowing machine in company, and rowing pieces at a fixed stroke rate take the opportunity to get into the same rythym as the rowers on the other machines - it will help to reinforce the need for crew rythym on the water.

#### From Finish Position
- Arms Only x10
- Arms and Body x10
- Half Slide x 10
- Full Slide x10$md$, 'https://youtu.be/-iRbfsCPXVE?si=58FGlT-Xy3ziqaXB', 20),
('reverse-pick-drill', 'ergo', 'Reverse Pick Drill', $md$Teaches the correct sequence of the drive phase, legs->body->arms. This is critical on the rowing machine, but also on the water where we want to keep our back in the same strong position shown in the video, with our head in line with the spine (not throwing the head back to heave the oar)

#### From Catch Position
- Legs Only x10
- Legs and Body x 10
- Legs Body and Arms (full stroke) x10$md$, 'https://youtu.be/MFbD8JuD9No?si=PiRmvxZ1hNqezLuF', 30),
('fixed-seat-introduction', 'on-the-water', 'SCRA Fixed-Seat Rowing Technique - Introduction (1/6)', '', 'https://www.youtube.com/watch?v=217r_ondpr8', 10),
('fixed-seat-personal-setup', 'on-the-water', 'SCRA Fixed-Seat Rowing Technique - Personal Set Up (2/6)', '', 'https://www.youtube.com/watch?v=bNHa3I_92s8', 20),
('fixed-seat-catch', 'on-the-water', 'SCRA Fixed-Seat Rowing Technique - The Catch (3/6)', '', 'https://www.youtube.com/watch?v=9Ri-GFyPYgU', 30),
('fixed-seat-drive', 'on-the-water', 'SCRA Fixed-Seat Rowing Technique - The Drive (4/6)', '', 'https://www.youtube.com/watch?v=IlS1SMxdAgs', 40),
('fixed-seat-recovery', 'on-the-water', 'SCRA Fixed-Seat Rowing Technique - The Recovery (5/6)', '', 'https://www.youtube.com/watch?v=V8SVD3mlgrU', 50),
('fixed-seat-pointers', 'on-the-water', 'SCRA Fixed-Seat Rowing Technique - Handy Pointers (6/6)', '', 'https://www.youtube.com/watch?v=GkqHluJ-Ik8', 60);

CREATE TABLE concept2_tokens (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id         UUID NOT NULL,
    concept2_environment TEXT NOT NULL,
    concept2_user_id  TEXT NOT NULL,
    concept2_user_name TEXT,
    access_token      TEXT NOT NULL,
    refresh_token     TEXT NOT NULL,
    expires_at        TIMESTAMPTZ NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_concept2_tokens_device_id UNIQUE (device_id)
);

CREATE TABLE strava_tokens (
    device_id UUID PRIMARY KEY,
    athlete_id TEXT NOT NULL,
    athlete_name TEXT,
    access_token TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE strava_uploads (
    athlete_id TEXT NOT NULL,
    session_id UUID NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('sending', 'processing', 'uploaded', 'failed', 'uncertain')),
    upload_id TEXT,
    activity_id TEXT,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (athlete_id, session_id)
);
