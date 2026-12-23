import React from 'react';
import SegmentTabBar from '@/app/cockpit/components/SegmentTabBar';

export default function LeadsBucketLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <SegmentTabBar bucketId="leads" />
      {children}
    </div>
  );
}
