import React from 'react';
import SegmentTabBar from '@/app/cockpit/components/SegmentTabBar';

export default function ContentBucketLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <SegmentTabBar bucketId="content" />
      {children}
    </div>
  );
}
