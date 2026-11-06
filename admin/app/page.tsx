import { headers } from 'next/headers';
import AdminPage from './admin/page';
import DoctorPage from './doctor/page';
import NursePage from './nurse/page';

/**
 * Admin ilovasi bir nechta domenda ishlaydi. Qaysi panel ochilishi domenga bog'liq:
 *   admin.bees.uz -> Founder, sir.bees.uz -> klinika egasi,
 *   my.bees.uz    -> shifokor, ham.bees.uz -> hamshira, ai.* -> AI panel (middleware).
 */
const DOMAIN_MAP = {
  admin: 'admin.bees.uz',
  owner: 'sir.bees.uz',
  doctor: 'my.bees.uz',
  nurse: 'ham.bees.uz',
} as const;

function detectPortal(hostname: string) {
  const host = hostname.toLowerCase().split(':')[0];
  if (host.startsWith('sir.')) return 'owner';
  if (host === 'my.bees.uz' || host.startsWith('mis.')) return 'doctor';
  if (host.startsWith('ham.')) return 'nurse';
  return 'admin';
}

export default function HomePage() {
  const requestHeaders = headers();
  const host = requestHeaders.get('x-forwarded-host') || requestHeaders.get('host') || '';
  const portal = detectPortal(host);

  if (portal === 'owner') return <AdminPage loginMode="owner" domainHint={DOMAIN_MAP.owner} />;
  if (portal === 'doctor') return <DoctorPage domainHint={DOMAIN_MAP.doctor} />;
  if (portal === 'nurse') return <NursePage domainHint={DOMAIN_MAP.nurse} />;
  return <AdminPage loginMode="founder" domainHint={DOMAIN_MAP.admin} />;
}
