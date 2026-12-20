-- ── Reusable feedback questionnaires ─────────────────────────────────────────
-- Promotes feedback from a single hardcoded questionnaire (page_content slug
-- 'feedback-2026-2027') to a reusable registry. Each row is one questionnaire,
-- created + managed from NWHub and published to the website at /feedback/<slug>.
-- Responses continue to live in feedback_submissions, keyed by page_slug = slug.

CREATE TABLE IF NOT EXISTS public.feedback_forms (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug       text NOT NULL UNIQUE,
  title      text NOT NULL,
  status     text NOT NULL DEFAULT 'closed' CHECK (status IN ('open', 'closed')),
  hero       jsonb NOT NULL DEFAULT '{}'::jsonb,
  settings   jsonb NOT NULL DEFAULT '{}'::jsonb,
  questions  jsonb NOT NULL DEFAULT '{"items": []}'::jsonb,
  thankyou   jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.feedback_forms ENABLE ROW LEVEL SECURITY;

-- Public (website anon) may read only live forms; the site itself uses the
-- service-role key so it can still preview closed forms.
DROP POLICY IF EXISTS "Public can read open feedback forms" ON public.feedback_forms;
CREATE POLICY "Public can read open feedback forms"
  ON public.feedback_forms FOR SELECT TO anon
  USING (status = 'open');

DROP POLICY IF EXISTS "Authenticated users can manage feedback forms" ON public.feedback_forms;
CREATE POLICY "Authenticated users can manage feedback forms"
  ON public.feedback_forms FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP TRIGGER IF EXISTS feedback_forms_updated_at ON public.feedback_forms;
CREATE TRIGGER feedback_forms_updated_at
  BEFORE UPDATE ON public.feedback_forms
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ── Migrate the existing 2026/2027 questionnaire from page_content ────────────
INSERT INTO public.feedback_forms (slug, title, status, hero, settings, questions, thankyou)
SELECT
  'feedback-2026-2027',
  '2026 / 2027 Member Feedback',
  CASE WHEN COALESCE((s.content->>'open')::boolean, true) THEN 'open' ELSE 'closed' END,
  COALESCE(h.content, '{}'::jsonb),
  COALESCE(s.content, '{}'::jsonb),
  COALESCE(q.content, '{"items": []}'::jsonb),
  COALESCE(t.content, '{}'::jsonb)
FROM
       (SELECT content FROM page_content WHERE page_slug = 'feedback-2026-2027' AND section_key = 'hero')     h
  FULL JOIN (SELECT content FROM page_content WHERE page_slug = 'feedback-2026-2027' AND section_key = 'settings')  s ON true
  FULL JOIN (SELECT content FROM page_content WHERE page_slug = 'feedback-2026-2027' AND section_key = 'questions') q ON true
  FULL JOIN (SELECT content FROM page_content WHERE page_slug = 'feedback-2026-2027' AND section_key = 'thankyou')  t ON true
ON CONFLICT (slug) DO NOTHING;
