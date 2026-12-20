import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { AgenticOrchestrator } from '@/lib/agentic-engine';
import { getSandboxDossierFixture, SANDBOX_DEMO_TOKEN } from '@/lib/portal-sandbox';
import { verifyPortalFirmRequest } from '@/lib/security/portal-auth';
import {
  ACCEPTED_CLAIM_STATUSES,
  PREVIEW_CLAIM_STATUSES,
  previewLeaksIdentity,
  redactDossierForPreview,
} from '@/lib/leads/dossier-preview';

// Accepted firms see full details. Firms with an open hold or nationwide offer see an anonymised preview.

function extractClaimToken(req: NextRequest): string {
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const headerToken = req.headers.get('x-claim-token')?.trim();
  if (headerToken) return headerToken;
  return '';
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const dossierId = params.id;
    const token = extractClaimToken(req);

    // 0. Isolated Sandbox Mode: strictly allowlisted synthetic IDs only, zero DB access
    const sandboxFixture = token ? getSandboxDossierFixture(dossierId, token) : null;
    if (sandboxFixture) {
      const dossier = await AgenticOrchestrator.executeCaseDossier({
        ...sandboxFixture.matterContext,
        skipLockInsert: true,
      });
      return NextResponse.json({
        success: true,
        isDemo: true,
        dossierId,
        dossier,
        // Fictional sample data: the page hides contact details until the demo matter is accepted.
        detailsShared: sandboxFixture.status !== 'locked',
        conflictCheck: {
          employerName: sandboxFixture.employerName || null,
          employerNameSource: sandboxFixture.employerNameSource || null,
          signingDeadlineLabel: sandboxFixture.signingDeadlineLabel,
          hasDraftAgreement: sandboxFixture.hasDraftAgreement,
          clientGoal: sandboxFixture.clientGoal,
        },
        claimStatus: {
          isLocked: sandboxFixture.status === 'locked',
          isClaimed: sandboxFixture.status === 'claimed',
          // Sandbox only: an illustrative hold with about 3 hours left.
          expiresAt: new Date(Date.now() + (3 * 60 + 12) * 60 * 1000).toISOString(),
          token: SANDBOX_DEMO_TOKEN,
          panelFirm: dossier.territorialRouting?.matchedFirmName || 'SRA Designated Partner (Sandbox)',
        },
      });
    }

    // Dual-auth: accept cryptographic claim_token header OR verified active panel firm session.
    const portalFirm = !token ? await verifyPortalFirmRequest(req) : null;
    if (!token && !portalFirm) {
      return NextResponse.json(
        {
          success: false,
          error: 'Unauthorized: A valid claim token or active partner session is required to view case dossiers under SRA client confidentiality rules.',
        },
        { status: 401 }
      );
    }

    // 1. Live Production Mode: require a matching active claim record in Supabase
    const claimQuery = supabase
      .from('lead_claims')
      .select('*, solicitor_panel(*)')
      .eq('dossier_id', dossierId);

    const { data: claimRecord, error: claimError } = token
      ? await claimQuery.eq('claim_token', token).limit(1).maybeSingle()
      : await claimQuery.eq('panel_firm_id', portalFirm!.firmId).order('created_at', { ascending: false }).limit(1).maybeSingle();

    if (claimError) {
      console.error('Failed to query lead_claims for dossier:', claimError);
      return NextResponse.json(
        { success: false, error: 'Failed to verify matter claim.' },
        { status: 500 }
      );
    }

    // Reject unauthorized requests where no matching claim exists
    if (!claimRecord) {
      return NextResponse.json(
        {
          success: false,
          error: 'Forbidden: Invalid or expired claim token. This matter may have been claimed by another firm or your firm\'s hold has ended.',
        },
        { status: 403 }
      );
    }

    const isAccepted = ACCEPTED_CLAIM_STATUSES.has(claimRecord.status);
    const isPreview = PREVIEW_CLAIM_STATUSES.has(claimRecord.status);

    // Enforce active claim lifecycle status
    if (!isAccepted && !isPreview) {
      return NextResponse.json(
        {
          success: false,
          error: 'Forbidden: This matter reservation is no longer active.',
        },
        { status: 403 }
      );
    }

    // An open hold or offer must still be within its end time (lib/leads/claim-hold.ts for holds)
    if (isPreview) {
      const expiresAtMs = claimRecord.expires_at ? new Date(claimRecord.expires_at).getTime() : NaN;
      if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
        return NextResponse.json(
          {
            success: false,
            error:
              claimRecord.status === 'offered'
                ? 'EXPIRED: This offer has closed.'
                : 'EXPIRED: Your firm\'s hold on this matter has ended.',
          },
          { status: 410 }
        );
      }
    }

    // 2. Fail closed if linked lead record is missing or lookup fails
    if (!claimRecord.lead_id) {
      return NextResponse.json(
        { success: false, error: 'Matter lead record not found.' },
        { status: 404 }
      );
    }

    const { data: leadRecord, error: leadError } = await supabase
      .from('leads')
      .select('*')
      .eq('id', claimRecord.lead_id)
      .maybeSingle();

    if (leadError) {
      console.error('Failed to load lead for dossier:', leadError);
      return NextResponse.json(
        { success: false, error: 'Failed to retrieve matter lead record.' },
        { status: 500 }
      );
    }

    if (!leadRecord) {
      return NextResponse.json(
        { success: false, error: 'Matter lead record not found.' },
        { status: 404 }
      );
    }

    // Refuse access if the lead has been closed (including consent withdrawal or erasure)
    if (leadRecord.closed_at || leadRecord.no_match_email_sent_at) {
      return NextResponse.json(
        {
          success: false,
          error: 'EXPIRED: This matter has closed and is no longer available.',
        },
        { status: 410 }
      );
    }

    // 3. Generate high-fidelity dossier using Agentic Engine from verified lead fields only
    const salary = Number(leadRecord.salary || 0);
    const years = leadRecord.months_service ? Math.floor(Number(leadRecord.months_service) / 12) : 0;
    const offer = Number(leadRecord.offer_amount || 0);
    const postcode = leadRecord.postcode || undefined;
    const disputeReason = (leadRecord.dispute_category as any) || 'redundancy';

    // Before acceptance the employee's name, email and phone are never passed into the dossier.
    const builtDossier = await AgenticOrchestrator.executeCaseDossier({
      matterId: dossierId,
      leadId: leadRecord.id,
      skipLockInsert: true,
      firstName: isAccepted ? leadRecord.first_name || undefined : undefined,
      lastName: isAccepted ? leadRecord.last_name || undefined : undefined,
      email: isAccepted ? leadRecord.email || undefined : undefined,
      phone: isAccepted ? leadRecord.phone || undefined : undefined,
      postcode,
      salary,
      yearsOfService: years,
      age: leadRecord.age ? Number(leadRecord.age) : 40,
      employerOffer: offer,
      disputeReason,
      isDiscrimination: Boolean(leadRecord.is_discrimination || leadRecord.dispute_category === 'discrimination'),
      employerOfferedLegalFee: leadRecord.employer_legal_fee ? Number(leadRecord.employer_legal_fee) : undefined,
      rawAgreementText: leadRecord.raw_agreement_text || leadRecord.benchmark_data?.raw_agreement_text || undefined,
    });

    const identity = {
      firstName: leadRecord.first_name,
      lastName: leadRecord.last_name,
      email: leadRecord.email,
      phone: leadRecord.phone,
      postcode: leadRecord.postcode,
    };
    const dossier = isAccepted ? builtDossier : redactDossierForPreview(builtDossier, identity);

    // Fail closed: never send a preview that still contains the employee's identity.
    if (!isAccepted && previewLeaksIdentity(dossier, identity)) {
      console.error('Dossier preview still contained employee identity after redaction:', dossierId);
      return NextResponse.json(
        { success: false, error: 'This matter summary is temporarily unavailable. Please contact SettlementCheck.' },
        { status: 500 }
      );
    }

    const isLocked = claimRecord.status === 'locked';
    const isClaimed = isAccepted;
    const expiresAt = claimRecord.expires_at;

    const leadConflict = leadRecord.benchmark_data?.conflict_check;
    return NextResponse.json({
      success: true,
      isDemo: false,
      dossierId,
      dossier,
      // false until the firm accepts: contact details are withheld from the dossier.
      detailsShared: isAccepted,
      conflictCheck: {
        employerName: leadConflict?.employer_name || null,
        employerNameSource: leadConflict?.employer_name ? 'employee_provided' : null,
        signingDeadlineLabel: leadConflict?.signing_deadline || leadRecord.benchmark_data?.signing_urgency || null,
        hasDraftAgreement: Boolean(leadConflict?.has_draft_agreement),
        clientGoal: null,
      },
      claimStatus: {
        isLocked,
        isClaimed,
        expiresAt,
        panelFirm: claimRecord.solicitor_panel?.firm_name || dossier.territorialRouting?.matchedFirmName,
      },
    });
  } catch (error: any) {
    console.error('Failed to load dossier:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve dossier' },
      { status: 500 }
    );
  }
}
