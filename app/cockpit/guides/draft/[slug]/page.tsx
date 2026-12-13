import { Suspense } from 'react';
import GuideDraftWorkspaceClient from '../../../components/GuideDraftWorkspaceClient';

export default function GuideDraftWorkspacePage({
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
