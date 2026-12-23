import React from 'react';
import SegmentTabBar from '@/app/cockpit/components/SegmentTabBar';

export default function OutreachBucketLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <SegmentTabBar bucketId="outreach" />
      {children}
    </div>
  );
}
