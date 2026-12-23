import { redirect } from 'next/navigation';

export default function GuideDraftWorkspacePage({
  params,
}: {
  params: { slug: string };
}) {
  redirect(`/cockpit/content/drafts/${params.slug}/`);
}
