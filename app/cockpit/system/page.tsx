import SystemHealthClient from './SystemHealthClient';

export const metadata = { robots: { index: false, follow: false } };

export default function SystemHomePage() {
  return <SystemHealthClient />;
}
