import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SidebarProvider } from '@/components/layout/SidebarProvider'
import { EnquiryToast } from '@/components/enquiries/EnquiryToast'
import type { StaffProfile } from '@/lib/staff'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()

  const [
    { count: unreadCount },
    { data: { user } },
  ] = await Promise.all([
    supabase
      .from('contact_enquiries')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'new'),
    supabase.auth.getUser(),
  ])

  // Fetch staff profile for permissions and display name
  let staffProfile: StaffProfile | null = null
  if (user) {
    try {
      const { data } = await supabase
        .from('staff_profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()
      staffProfile = data as StaffProfile | null
    } catch (e) {
      console.error('[layout] staff_profiles query failed:', (e as Error).message)
    }

    // Coaches have their OWN session cookie (see lib/supabase/coach-*). A coach
    // sitting in the admin cookie is a stale pre-split session — sign it out and
    // send them to the admin login, rather than bouncing into the coach app
    // (which would make the admin login unreachable). The coach's independent
    // sb-coach session is untouched.
    if (!staffProfile) {
      const { data: coach } = await supabase
        .from('rota_coaches')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (coach) redirect('/auth/signout?next=/login')
    }
  }

  return (
    <SidebarProvider
      unreadCount={unreadCount ?? 0}
      userEmail={user?.email}
      staffProfile={staffProfile}
    >
      {children}
      <EnquiryToast />
    </SidebarProvider>
  )
}
