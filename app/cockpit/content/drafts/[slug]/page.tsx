import { Suspense } from 'react';
import GuideDraftWorkspaceClient from '@/app/cockpit/components/GuideDraftWorkspaceClient';

export const metadata = { robots: { index: false, follow: false } };

export default function ContentDraftWorkspacePage({
  params,
}: {
  params: { slug: string };
}) {
  return (
    <Suspense
      fallback={
        <div className="h-64 rounded-2xl bg-white border border-[#E5DFD3] animate-pulse" />
      }
    >
      <GuideDraftWorkspaceClient slug={params.slug} />
    </Suspense>
  );
}
