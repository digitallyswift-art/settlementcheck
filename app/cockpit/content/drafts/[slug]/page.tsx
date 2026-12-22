import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function ContentDraftPage({ params }: { params: { slug: string } }) {
  return (
    <SegmentPlaceholder
      segmentLabel={`Content · Draft "${params.slug}"`}
      pathname={`/cockpit/content/drafts/${params.slug}/`}
      phase="Phase 2"
      ownsIn="Replaces /cockpit/guides/draft/[slug]/ — see components/GuideDraftWorkspaceClient.tsx"
    />
  );
}
