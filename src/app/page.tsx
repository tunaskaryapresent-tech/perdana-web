import { getSessionUser } from '@/lib/auth';
import PerdanaApp from '@/components/PerdanaApp';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getSessionUser();
  return <PerdanaApp initialSession={session} />;
}
