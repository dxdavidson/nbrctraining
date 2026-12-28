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
