/**
 * Tool 2: Employer steering check
 * Spots draft agreements that tie the legal fee contribution to a firm the employer picks, and
 * prepares a short letter for the instructed solicitor to check and send. It is never written for
 * the employee to send, and it states no fee that was not recorded or found in the agreement.
 */

import { AIToolDefinition } from '@/lib/ai/types';
import { CaptiveThreatReport } from '../types';

export const detectAndCounterCaptiveSteeringTool: AIToolDefinition = {
  name: 'detect_and_counter_captive_steering',
  description: 'Detects employer captive steering (nominated solicitors, fee penalties for independent choice) and drafts a fee letter for the instructed solicitor to check.',
  parameters: {
    type: 'object',
    properties: {
      agreementText: { type: 'string', description: 'Raw settlement agreement text or employer email excerpt' },
      employerOfferedFee: { type: 'number', description: 'Legal fee offered by employer if using panel firm (GBP)' },
      independentOfferedFee: { type: 'number', description: 'Legal fee offered if employee chooses independent firm (GBP)' },
      nominatedFirm: { type: 'string', description: 'Name of the firm nominated by employer, if any' },
      employeeName: { type: 'string', description: 'Employee full name' },
      employerName: { type: 'string', description: 'Employer company name' },
    },
    required: ['agreementText'],
  },
  execute: (args) => {
    const rawText = String(args.agreementText || '');
    const text = rawText.toLowerCase();
    const nominatedFirm = args.nominatedFirm ? String(args.nominatedFirm) : undefined;
    const employeeName = args.employeeName ? String(args.employeeName) : 'Employee';
    const employerName = args.employerName ? String(args.employerName) : 'the Employer';

    // Undefined means nobody recorded a fee: never assume the customary amount.
    let panelFee: number | undefined = args.employerOfferedFee != null ? Number(args.employerOfferedFee) : undefined;
    let independentFee = args.independentOfferedFee !== undefined && args.independentOfferedFee !== null
      ? Number(args.independentOfferedFee)
      : undefined;

    // Check if the text specifies an independent fee disparity e.g. "if using independent solicitor, contribution is £200"
    if (independentFee === undefined) {
      const independentMatch = rawText.match(/(?:independent|own|alternative|other)\s+(?:solicitor|adviser|firm)?[^£\d]*£?\s*(\d{2,4})/i)
        || rawText.match(/£\s*(\d{2,4})[^.]*(?:if|for|using)?\s*(?:independent|own|other)/i);
      if (independentMatch) {
        independentFee = Number(independentMatch[1]);
      }
    }

    // Also check if panel/nominated fee is explicitly stated in text e.g. "pay £500 legal fees ONLY IF using our nominated solicitor"
    const panelMatch = rawText.match(/£\s*(\d{2,4})[^.]*(?:only if|nominated|preferred|panel)/i)
      || rawText.match(/(?:nominated|preferred|panel)[^£\d]*£?\s*(\d{2,4})/i);
    if (panelMatch && (args.employerOfferedFee === undefined || args.employerOfferedFee === 500)) {
      panelFee = Number(panelMatch[1]);
    }

    if (independentFee === undefined) {
      independentFee = panelFee;
    }

    // Regex heuristics for employer steering
    const steeringKeywords = [
      'nominated solicitor',
      'nominated adviser',
      'company adviser',
      'preferred solicitor',
      'company panel',
      'exclusive adviser',
      'reduced contribution if',
      'only if using',
      'solely if instructed',
    ];

    let foundKeyword: string | undefined = undefined;
    for (const kw of steeringKeywords) {
      if (text.includes(kw)) {
        foundKeyword = kw;
        break;
      }
    }

    const feePenalty =
      panelFee !== undefined && independentFee !== undefined && panelFee > independentFee ? panelFee - independentFee : 0;
    const isSteeringDetected = Boolean(foundKeyword || feePenalty > 0 || (nominatedFirm && text.includes(nominatedFirm.toLowerCase())));

    if (!isSteeringDetected) {
      const benignReport: CaptiveThreatReport = {
        hasCaptiveSteering: false,
        severity: 'none',
        counterNoticeRequired: false,
        legalGrounds: [
          'No employer steering or fee penalty detected. ERA 1996 s.203(3)(c) requires advice from a relevant independent adviser.',
        ],
      };
      return benignReport as unknown as Record<string, unknown>;
    }

    const excerpt = feePenalty > 0
      ? `The draft offers £${panelFee} with a firm the employer nominates, and £${independentFee} with any other adviser.`
      : foundKeyword
      ? `Identified restrictive term: "${foundKeyword}" within draft agreement.`
      : 'Employer restricts independent solicitor selection.';

    const termsSentence =
      feePenalty > 0
        ? `We understand that the draft offers a contribution to legal fees of £${panelFee} if our client uses a firm you nominate, and £${independentFee} otherwise [solicitor to confirm whether these amounts include VAT].`
        : 'We understand that the draft refers to a nominated or preferred firm. [Solicitor to confirm whether the fee contribution depends on using it.]';
    const requestSentence =
      panelFee !== undefined
        ? `We ask you to confirm that a contribution of £${panelFee} [plus or including VAT, as stated in the draft] will be available on completion, whichever independent adviser our client uses.`
        : 'We ask you to confirm that any contribution will be available on completion, whichever independent adviser our client uses.';

    const counterNoticeDraft = `
DRAFT FOR THE INSTRUCTED SOLICITOR. Check it against the agreement and your client's instructions before use.

Subject: Legal fee contribution under the draft settlement agreement

Dear ${employerName === 'the Employer' ? '[Employer name]' : employerName},

We act for ${employeeName} in connection with the draft settlement agreement.

For the agreement to settle our client's statutory employment claims, our client must receive advice on it from a relevant independent adviser. Our client has chosen to instruct this firm.

${termsSentence}

We recognise that an employer has no statutory duty to contribute to these costs. ${requestSentence}

Yours faithfully,

[Firm name]
`.trim();

    const report: CaptiveThreatReport = {
      hasCaptiveSteering: true,
      severity: feePenalty > 0 || foundKeyword ? 'critical' : 'moderate',
      captiveClauseExcerpt: excerpt,
      nominatedFirmName: nominatedFirm,
      feePenaltyAmount: feePenalty,
      counterNoticeRequired: true,
      counterNoticeDraft,
      legalGrounds: [
        'ERA 1996 s.203(3)(c): the employee must have received advice from a relevant independent adviser on the terms and effect of the proposed agreement, in particular its effect on their ability to pursue their rights before an employment tribunal.',
        'ERA 1996 s.203(3B)(a): an adviser who is, is employed by, or is acting in the matter for the employer or an associated employer is not a relevant independent adviser.',
        'Employers commonly contribute to the cost of advice, but no statute requires them to.',
      ],
    };

    return report as unknown as Record<string, unknown>;
  },
};
