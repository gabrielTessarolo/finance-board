import { redirect } from 'next/navigation';
import { Sidebar } from '@/components/sidebar';
import { fetchProfile } from '@/lib/api/handlers/common';
import { createSessionClient } from '@/lib/supabase/clients';
import { ApiError } from '@/lib/api/errors';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createSessionClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/login');

  let profile;
  try {
    profile = await fetchProfile(supabase, data.user.id);
  } catch (e) {
    if (e instanceof ApiError) redirect('/login');
    throw e;
  }

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <Sidebar name={profile.name} isAdmin={profile.role === 'admin'} />
      <main className="flex-1 px-4 py-6 transition-[padding] duration-200 lg:py-8 lg:pr-8 lg:pl-[calc(var(--sidebar-width,15rem)+2rem)]">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
