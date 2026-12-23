import TopicQueueClient from '@/app/cockpit/components/TopicQueueClient';

export const metadata = { robots: { index: false, follow: false } };

export default function ContentQueuePage() {
  return <TopicQueueClient />;
}
