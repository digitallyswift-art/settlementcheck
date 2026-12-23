import React from 'react';
import SegmentTabBar from '@/app/cockpit/components/SegmentTabBar';

export default function SeoBucketLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <SegmentTabBar bucketId="seo" />
      {children}
    </div>
  );
}
