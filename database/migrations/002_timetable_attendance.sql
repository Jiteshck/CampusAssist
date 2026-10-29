-- CampusAssist timetable-based attendance tracking
-- Run this migration in the Supabase SQL editor before using the new UI.
CREATE TABLE IF NOT EXISTS public.attendance_timetable (
    id BIGSERIAL PRIMARY KEY,
    student_email TEXT NOT NULL REFERENCES public.users(email) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 4), -- Monday=0 ... Friday=4
    start_time TIME NOT NULL,
    end_time TIME,
    room TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_time IS NULL OR end_time > start_time)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_timetable_student_slot
    ON public.attendance_timetable(student_email, weekday, subject, start_time);
CREATE INDEX IF NOT EXISTS idx_attendance_timetable_student_day
    ON public.attendance_timetable(student_email, weekday, start_time);

CREATE TABLE IF NOT EXISTS public.attendance_records (
    id BIGSERIAL PRIMARY KEY,
    student_email TEXT NOT NULL REFERENCES public.users(email) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES public.attendance_timetable(id) ON DELETE CASCADE,
    class_date DATE NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'not_conducted')),
    source TEXT NOT NULL DEFAULT 'student' CHECK (source IN ('student', 'auto')),
    marked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_email, class_id, class_date)
);
CREATE INDEX IF NOT EXISTS idx_attendance_records_student_date
    ON public.attendance_records(student_email, class_date DESC);


-- Upgrade an already-created attendance table to support cancelled/not-held lectures.
ALTER TABLE public.attendance_records DROP CONSTRAINT IF EXISTS attendance_records_status_check;
ALTER TABLE public.attendance_records ADD CONSTRAINT attendance_records_status_check
    CHECK (status IN ('present', 'absent', 'not_conducted'));
