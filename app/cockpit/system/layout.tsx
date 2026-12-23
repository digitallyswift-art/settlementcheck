import React from 'react';
import SegmentTabBar from '@/app/cockpit/components/SegmentTabBar';

export default function SystemBucketLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <SegmentTabBar bucketId="system" />
      {children}
    </div>
  );
}
