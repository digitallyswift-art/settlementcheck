import React from 'react';
import SegmentTabBar from '@/app/cockpit/components/SegmentTabBar';

export default function CrmBucketLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <SegmentTabBar bucketId="crm" />
      {children}
    </div>
  );
}
