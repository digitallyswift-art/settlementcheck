# Outreach Email Templates (draft for approval)

**Status:** draft, 19 Dec 2026. Nothing here is sent yet.  
**Before first use:** owner approval, then one pass each by the `legal-reviewer` agent and the `conversion-copywriter` skill.  
**How they're used:** see [solicitor-outreach-plan.md](solicitor-outreach-plan.md), section "How a lead finds a firm". Text in `{curly brackets}` is filled in automatically from real data. The agent never rewrites the wording.

**Rules for every template:**
- No em dashes.
- No figures we can't prove.
- No promise of a solicitor's response time.
- The employee's name and contact details only go to the one firm that accepts, after its SRA check and conflict confirmation. Other firms only see a general description with no name, employer or contact details.

| # | Template | To | When |
|---|---|---|---|
| 1 | We've received your request | Employee | Straight after the email code is confirmed |
| 2 | Your solicitor | Employee | When a firm accepts and passes the SRA check |
| 3 | We couldn't find a solicitor this time | Employee | Day 5, if no firm has accepted |
| 4 | Enquiry available in {region} | Firm | Each offer round (warm and new firms) |
| 5 | Enquiry details and welcome to the panel | Firm | After the firm accepts and passes the SRA check |

---

## 1. Employee: we've received your request

*Already built on branch `fix/honest-solicitor-wording`, in `buildEmployeeConfirmationEmail`.*

**Subject:** We have received your request - SettlementCheck

> Hi {first name}.
>
> We have received your request. We will pass your figures to one SRA-regulated employment solicitor who covers your area, and email you within 5 working days, either with your solicitor's details or to let you know if we could not find one in your area. Once a solicitor accepts, we ask them to contact you {by phone (your preferred time: {time}) | by private email}.
>
> If your employer has given you a deadline, reply to this email with the date so we can prioritise your request. You are free to contact any solicitor yourself in the meantime.
>
> - One firm only: only one firm receives your name and contact details. To find it, we may describe your situation in general terms (no name, employer or contact details) to a few firms.
> - Solicitor firms may pay SettlementCheck a fee for introductions. The solicitor will tell you about this arrangement.
>
> *(Then the existing sections: what to have handy, your calculation link, guides, how legal fees work, footer.)*

---

## 2. Employee: your solicitor

**Subject:** Your solicitor: {firm name}

> Hi {first name},
>
> {Firm name} has accepted your request. They are an SRA-regulated firm (SRA number {sra number}) covering {region}. They have your figures, and we have asked them to contact you {by phone at your preferred time ({time}) | by email}.
>
> **What happens next**
> - {Firm name} will explain how their fees work before starting. Employers usually contribute a capped amount (typically £350 to £500 + VAT or higher) directly to your solicitor when the agreement completes. If you do not sign, or the work goes beyond the cap, you may have to pay under their terms.
> - {Paid enquiry: SettlementCheck receives a fee from {firm name} for this introduction. | Free first enquiry: {firm name} has a commercial arrangement with SettlementCheck.} Your solicitor must also tell you about it.
> - Have your draft agreement or offer letter ready, and any deadline your employer has given you.
>
> If you don't hear from {firm name} within 2 working days, reply to this email and we'll follow it up.
>
> You can check any solicitor on the SRA register: {SRA register link}
>
> *(Footer: SettlementCheck is an introduction service, not a law firm. We do not provide legal advice. Your employer is never contacted.)*

*Notes:*
- Keep a disclosure line even for a free first enquiry. A free lead given to recruit a paying panel firm is still an interest under SRA Code of Conduct para 5.1 (legal-reviewer, 19 Dec 2026).
- The 2-working-day follow-up is a promise **we** keep, using the firm's claim record. It is not a promise from the firm.

---

## 3. Employee: we couldn't find a solicitor this time

**Subject:** An update on your request

> Hi {first name},
>
> We're sorry, but we couldn't find an SRA-regulated employment solicitor covering {region} to take your request this time. We have not passed your name or contact details to any firm.
>
> Here are other ways to get help:
> - **Law Society, Find a Solicitor:** search for employment solicitors near you. https://solicitors.lawsociety.org.uk/
> - **Acas helpline** (England, Scotland and Wales): free, impartial information about your rights at work. 0300 123 1100.
> - **Citizens Advice:** free, confidential advice. https://www.citizensadvice.org.uk/work/problems-at-work/settlement-agreements/ {Scotland: https://www.citizensadvice.org.uk/scotland/}
> - {Northern Ireland postcodes instead: Labour Relations Agency and Advice NI.}
>
> For a settlement agreement to stop you bringing most employment tribunal claims, you must first get advice on it from an independent adviser, such as a qualified solicitor (s.203(3) ERA 1996). If your employer has set a deadline, you can ask them for more time while you find a solicitor. Time limits for employment tribunal claims keep running during settlement talks.
>
> {If they opted into the waitlist:} We'll keep your request on file and email you if a solicitor covering {region} joins in the next {30} days. Reply "remove me" and we'll delete your details.
>
> Your figures are still here: {calculation link}

*Notes:*
- "You can ask them for more time" describes an option. It doesn't tell them what to do.
- **Check before launch:** the Acas helpline number (acas.org.uk/contact), the Law Society link, and the Northern Ireland signposts. The Citizens Advice link matches the one already used in the guides.

---

## 4. Firm: enquiry available in {region}

**From:** {owner name} <{name}@partners.settlementcheck.co.uk>  
**Subject:** Settlement agreement enquiry in {region}: {reason}

> Hi {firm name} employment team,
>
> An employee in {wider region, e.g. Yorkshire} has asked for an employment solicitor to review their settlement agreement figures. Is this one for you?
>
> - **Situation:** {reason, e.g. redundancy}, {service band, e.g. 5 to 10 years} service
> - **Offer:** {offer band, e.g. £10,000 to £15,000}
> - **Stage:** {offer received | offer expected}{, short employer deadline: yes}
> - **Contact preference:** {phone | email}, verified email address
>
> I pass the employee's details to **one** firm only. The first to accept gets them.
>
> **[Accept this enquiry]({claim link})**: you'll confirm your SRA number, our panel terms, and that you don't act for the employer in this matter, then see the full details and calculation. {For a new firm: Your first enquiry is free.} This link closes on {date}.
>
> {owner name}  
> SettlementCheck, {postal address}
>
> *We found {firm name} through SRA public data and its website, which lists employment law services. Reply "no thanks" or use {opt-out link} and we won't contact you again. How we handle your details: {privacy link}. SettlementCheck includes data supplied by the Solicitors Regulation Authority.*

*Notes:*
- **Privacy:** bands only, never exact figures, no verdict and no exact deadline. No name, employer, email or phone. Use a wider region by default (for example Yorkshire, not Leeds). Never send to firms flagged as acting mainly for employers. Even so, this may still count as personal data to a firm that knows the employer, so the privacy notice must describe this sharing (legal-reviewer, 19 Dec 2026).
- **PECR:** the sender must check the SRA organisation type and skip sole practices and unincorporated partnerships automatically. Record the basis for each firm: corporate subscriber, or soft opt-in for firms that took a lead before.
- **Warm and panel firms** get the same email without the opt-out explanation line. The opt-out link stays.
- **The opening is the case itself.** A solicitor deciding in 10 seconds needs the facts first, and a real enquiry is the strongest reason to reply.

---

## 5. Firm: enquiry details and welcome to the panel

**Subject:** Enquiry {reference}: contact details and calculation

> Hi {contact name},
>
> Thank you for accepting this enquiry. {For a new firm: Welcome to the SettlementCheck panel. This first enquiry is free.}
>
> **Client:** {first name}, {email}{, {phone}, prefers {time}}  
> **Region:** {region}  
> **Figures:** {full calculation summary and link to the solicitor dossier}  
> **Deadline:** {employer deadline, or "None given"}
>
> **Please:**
> - Contact {first name} within 2 working days. We tell them to expect you, and we'll check in if they haven't heard from you.
> - Tell them about the referral arrangement with SettlementCheck, as your SRA obligations require.
> - If a conflict arises later, reply "not taking this" and delete the details, and we'll offer it elsewhere.
>
> **Your next enquiries:** {pricing line from panel terms}. Manage your coverage and capacity here: {portal link}.
>
> {owner name}  
> SettlementCheck, {postal address}

*Notes:*
- The 2-working-day contact request is a panel term the firm agreed to on the accept page. Late contact is tracked in `lead_claims` and feeds the routing weight.
- The client's details appear only in this email and the portal, never in template 4.
- **Conflict check first:** the accept page shows the employer's name and asks the firm to confirm "We do not act for {employer} in this matter" **before** any contact details are released.

---

## Decisions needed before the build

1. **Postal address** for firm email footers. B2B marketing emails must say who you are.
2. **Pricing line** for template 5 (from the second enquiry onwards).
3. **Waitlist period** in template 3. I've suggested 30 days.
4. **Sender name** for firm emails: your own name works best for cold emails.

5. **FCA view:** templates 4 and 5 automate offering enquiry details to firms. Get the written regulatory view (RAO art. 89G) before paid automatic routing starts. Use "introduction" and "figures" in wording, never "claim".
6. **Until template 3 is automated:** set a day-5 reminder for each lead you pass by hand, so the 5-working-day promise is always kept.
