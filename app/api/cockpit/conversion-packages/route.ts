import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import { supabase } from '@/lib/supabase';
import { SafeFs } from '@/lib/agentic-engine/services/safe-fs';
import { TelemetryReconciliationBridge } from '@/lib/agentic-engine/services/telemetry-reconciliation';
import { ga4OpportunityWorker } from '@/lib/agentic-engine/workers/ga4-opportunity-worker';
import { ConversionImprovementPackage } from '@/lib/agentic-engine/types';
import { verifyAdminRequest, verifyCockpitReader } from '@/lib/security/admin-auth';

export const dynamic = 'force-dynamic';

const DISK_FALLBACK_PATH = path.resolve('data/cro/conversion-packages.json');
let inMemoryPackages: ConversionImprovementPackage[] = [];

async function loadPersistedPackages(): Promise<ConversionImprovementPackage[]> {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const { data, error } = await supabase
        .from('cro_conversion_packages')
        .select('id, status, payload, applied_at')
        .order('staged_at', { ascending: false })
        .limit(50);

      if (!error && Array.isArray(data)) {
        const loaded: ConversionImprovementPackage[] = data
          .map((row: any) => {
            const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
            return {
              ...payload,
              id: row.id,
              status: row.status,
              appliedAt: row.applied_at || payload.appliedAt,
            } as ConversionImprovementPackage;
          })
          .filter((p) => Boolean(p?.id));
        inMemoryPackages = loaded;
        return loaded;
      }
    } catch {
      // Fallback to SafeFs or in-memory cache if table is not yet migrated
    }
  }

  const raw = SafeFs.readFileSyncSafe(DISK_FALLBACK_PATH, 'utf-8');
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        inMemoryPackages = parsed;
        return parsed;
      }
    } catch {
      // Ignore parse error and return memory cache
    }
  }

  return inMemoryPackages;
}

async function persistPackageList(packages: ConversionImprovementPackage[]): Promise<void> {
  inMemoryPackages = packages;

  try {
    SafeFs.writeFileSyncSafe(DISK_FALLBACK_PATH, JSON.stringify(packages, null, 2), 'utf-8');
  } catch {
    // Non-fatal on read-only serverless file systems
  }

  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && packages.length > 0) {
    try {
      const rows = packages.map((pkg) => ({
        id: pkg.id,
        target_route: pkg.targetRoute,
        target_component: pkg.targetComponent,
        category: pkg.category,
        status: pkg.status,
        payload: pkg,
        staged_at: pkg.stagedAt || new Date().toISOString(),
        applied_at: pkg.appliedAt || null,
        updated_at: new Date().toISOString(),
      }));
      await supabase.from('cro_conversion_packages').upsert(rows, { onConflict: 'id' });
    } catch {
      // Non-fatal fallback if table has not yet been applied
    }
  }
}

export async function GET(req: NextRequest) {
  const { error: authError, role } = await verifyCockpitReader(req);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(req.url);
    const now = new Date();
    const endDate = searchParams.get('endDate') || now.toISOString().split('T')[0];
    const startDate =
      searchParams.get('startDate') ||
      new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const forceRefresh = searchParams.get('refresh') === 'true';

    const existing = await loadPersistedPackages();

    // Viewers see what is saved. Generating packages writes them, and the reconciliation counts enquiries.
    if (role !== 'admin') {
      return NextResponse.json({ success: true, packages: existing, timestamp: new Date().toISOString() });
    }

    if (forceRefresh || existing.length === 0) {
      const report = await ga4OpportunityWorker.execute({ startDate, endDate });
      const existingById = new Map(existing.map((p) => [p.id, p]));
      for (const pkg of report.stagedPackages) {
        if (!existingById.has(pkg.id)) {
          existingById.set(pkg.id, pkg);
        }
      }
      const merged = Array.from(existingById.values());
      if (merged.length > 0) {
        await persistPackageList(merged);
      }

      return NextResponse.json({
        success: true,
        reconciliation: report.reconciliation,
        packages: merged,
        dataSourcesUsed: report.dataSourcesUsed || [],
        timestamp: new Date().toISOString(),
      });
    }

    const reconciliation = await TelemetryReconciliationBridge.reconcile(startDate, endDate);

    return NextResponse.json({
      success: true,
      reconciliation,
      packages: existing,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Error in /api/cockpit/conversion-packages GET:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  try {
    const body = await req.json();
    const { action, packageId } = body;

    if (action === 'RESET' || action === 'REFRESH') {
      const now = new Date();
      const endDate = now.toISOString().split('T')[0];
      const startDate = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0];
      const report = await ga4OpportunityWorker.execute({ startDate, endDate });
      await persistPackageList(report.stagedPackages);
      return NextResponse.json({
        success: true,
        message: 'Conversion packages refreshed from live telemetry.',
        reconciliation: report.reconciliation,
        packages: report.stagedPackages,
      });
    }

    const packages = await loadPersistedPackages();
    const pkgIndex = packages.findIndex((p) => p.id === packageId);
    if (pkgIndex === -1) {
      return NextResponse.json(
        { success: false, error: `Package ${packageId} not found` },
        { status: 404 }
      );
    }

    if (action === 'APPROVE') {
      packages[pkgIndex].status = 'APPLIED';
      packages[pkgIndex].appliedAt = new Date().toISOString();
      await persistPackageList(packages);
      return NextResponse.json({
        success: true,
        message: `Conversion Package ${packageId} approved and recorded.`,
        package: packages[pkgIndex],
      });
    }

    if (action === 'REJECT') {
      packages[pkgIndex].status = 'REJECTED';
      await persistPackageList(packages);
      return NextResponse.json({
        success: true,
        message: `Conversion Package ${packageId} rejected.`,
        package: packages[pkgIndex],
      });
    }

    if (action === 'ROLLBACK') {
      packages[pkgIndex].status = 'STAGED';
      delete packages[pkgIndex].appliedAt;
      await persistPackageList(packages);
      return NextResponse.json({
        success: true,
        message: `Conversion Package ${packageId} rolled back safely.`,
        package: packages[pkgIndex],
      });
    }

    return NextResponse.json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    );
  } catch (err: any) {
    console.error('Error in /api/cockpit/conversion-packages POST:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
