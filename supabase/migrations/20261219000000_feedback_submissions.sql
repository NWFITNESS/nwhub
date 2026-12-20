-- ── 2026-2027 Member Feedback Questionnaire ──────────────────────────────────
-- Two parts:
--   1. feedback_submissions  — responses written by the public website, read in NWHub
--   2. page_content seed      — the questionnaire definition (hero/settings/questions/
--      thankyou) for slug 'feedback-2026-2027', edited in NWHub + read by the website.
--
-- Follows the sms_subscribers / contact_enquiries convention: uuid PK,
-- created_at/updated_at, status CHECK, public-insert + authenticated-manage RLS.

-- ── Shared updated_at trigger fn (safe no-op redefine if it already exists) ───
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE 'plpgsql';

-- ── Table ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.feedback_submissions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_slug      text NOT NULL DEFAULT 'feedback-2026-2027',
  answers        jsonb NOT NULL DEFAULT '{}'::jsonb,            -- keyed by question id
  overall_rating integer CHECK (overall_rating BETWEEN 1 AND 5),-- denormalised primary star q
  name           text,                                          -- optional (anonymous allowed)
  email          text,                                          -- optional
  status         text NOT NULL DEFAULT 'new'
                   CHECK (status IN ('new', 'read', 'actioned', 'archived')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feedback_submissions_created_at_idx
  ON public.feedback_submissions (created_at DESC);

ALTER TABLE public.feedback_submissions ENABLE ROW LEVEL SECURITY;

-- Public (website anon key) can submit, but not read
CREATE POLICY "Public can submit feedback"
  ON public.feedback_submissions
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Authenticated staff can read + manage everything
CREATE POLICY "Authenticated users can manage feedback"
  ON public.feedback_submissions
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE TRIGGER feedback_submissions_updated_at
  BEFORE UPDATE ON public.feedback_submissions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ── Seed: questionnaire definition in page_content ────────────────────────────
-- ON CONFLICT DO NOTHING keeps this re-runnable and never overwrites live NWHub edits.

INSERT INTO page_content (page_slug, section_key, content) VALUES

('feedback-2026-2027', 'hero', '{
  "kicker": "2026 → 2027",
  "heading": "Your year. Your voice.",
  "subtext": "As we head into 2027, we want to make sure Northern Warrior keeps moving in the right direction. Take two minutes to tell us how this year has been — what you loved and what we can do better. Every answer genuinely shapes what comes next."
}'::jsonb),

('feedback-2026-2027', 'settings', '{
  "open": true,
  "closedMessage": "Thanks for your interest — our 2026-2027 feedback survey is now closed. Keep an eye out for the next one!"
}'::jsonb),

('feedback-2026-2027', 'thankyou', '{
  "heading": "Thank you!",
  "body": "Your feedback has been received and will be read by the team. It really does help us build a better 2027 for the whole community."
}'::jsonb),

('feedback-2026-2027', 'questions', '{
  "items": [
    {
      "id": "q1_overall",
      "type": "star",
      "label": "Overall, how would you rate your Northern Warrior experience in 2026?",
      "help": "Your gut feeling about the year as a whole.",
      "required": true,
      "maxStars": 5,
      "allowComment": true
    },
    {
      "id": "q2_nps",
      "type": "nps",
      "label": "How likely are you to recommend Northern Warrior to a friend or family member?",
      "help": "0 = not at all likely, 10 = extremely likely.",
      "required": true,
      "allowComment": true
    },
    {
      "id": "q3_coaching",
      "type": "star",
      "label": "How would you rate the quality of our coaching?",
      "required": true,
      "maxStars": 5,
      "allowComment": true
    },
    {
      "id": "q4_facilities",
      "type": "star",
      "label": "How would you rate our facilities and equipment?",
      "required": true,
      "maxStars": 5,
      "allowComment": true
    },
    {
      "id": "q5_classes",
      "type": "star",
      "label": "How would you rate our class variety and timetable?",
      "required": true,
      "maxStars": 5,
      "allowComment": true
    },
    {
      "id": "q6_enjoyed",
      "type": "textarea",
      "label": "What did you enjoy most about training with us this year?",
      "required": false
    },
    {
      "id": "q7_improve",
      "type": "textarea",
      "label": "What is the one thing we could improve for 2027?",
      "help": "Be honest — this is the most useful answer of all.",
      "required": false
    },
    {
      "id": "q8_more_of",
      "type": "multi",
      "label": "Which of these would you like to see more of in 2027?",
      "help": "Select as many as you like.",
      "required": false,
      "options": [
        "More class times",
        "New class types",
        "Strength & Conditioning focus",
        "HYROX training",
        "Social & community events",
        "Nutrition guidance",
        "Extra open gym hours"
      ]
    },
    {
      "id": "q9_other",
      "type": "textarea",
      "label": "Anything else you would like to share, or any questions for the team?",
      "required": false
    }
  ]
}'::jsonb)

ON CONFLICT (page_slug, section_key) DO NOTHING;
