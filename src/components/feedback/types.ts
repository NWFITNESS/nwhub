export type FeedbackQuestionType = 'star' | 'nps' | 'single' | 'multi' | 'text' | 'textarea'

export interface FeedbackQuestion {
  id: string
  type: FeedbackQuestionType
  label: string
  help?: string
  required?: boolean
  options?: string[]
  maxStars?: number
  allowComment?: boolean
}

export type FeedbackStatus = 'new' | 'read' | 'actioned' | 'archived'

export interface FeedbackSubmission {
  id: string
  page_slug: string
  answers: Record<string, number | string | string[]>
  overall_rating: number | null
  name: string | null
  email: string | null
  status: FeedbackStatus
  created_at: string
  updated_at: string
}

export interface FeedbackForm {
  id: string
  slug: string
  title: string
  status: 'open' | 'closed'
  hero: HeroContent
  settings: SettingsContent
  questions: { items: FeedbackQuestion[] }
  thankyou: ThankyouContent
  created_at: string
  updated_at: string
}

export interface HeroContent {
  kicker?: string
  heading?: string
  subtext?: string
}
export interface SettingsContent {
  open?: boolean
  closedMessage?: string
}
export interface ThankyouContent {
  heading?: string
  body?: string
}
