# Setting up partners.settlementcheck.co.uk for solicitor emails

**Purpose:** send solicitor outreach from a subdomain, so your main domain (used for email codes and lead emails) stays protected.  
**Time needed:** about 15 minutes, plus up to an hour for DNS to take effect.  
**Who does what:** you do the Resend steps, because they need your login. The DNS records can be added by you in Cloudflare, or by Claude with the `cf` command-line tool once you approve it in that chat.

**Never paste API keys or passwords into a chat.** Put keys straight into Vercel's environment variables.

---

## Step 1: Add the subdomain in Resend

1. Log in at resend.com and open **Domains**.
2. Click **Add Domain**.
3. Enter `partners.settlementcheck.co.uk`.
4. For **Region**, pick **Ireland (eu-west-1)**. That matches your existing main-domain setup, which uses the `eu-west-1` region.
5. Click **Add**. Resend then shows a list of DNS records. Keep that page open.

## Step 2: Add the DNS records in Cloudflare

Resend usually shows 3 records. The values below are examples only, so **copy the exact values from your Resend page.**

| Type | Name (as Cloudflare wants it) | Value | Notes |
|---|---|---|---|
| MX | `send.partners` | `feedback-smtp.eu-west-1.amazonses.com` (priority 10) | Handles bounces |
| TXT | `send.partners` | `v=spf1 include:amazonses.com ~all` | SPF: says Resend may send for this subdomain |
| TXT | `resend._domainkey.partners` | the long `p=...` key from Resend | DKIM: signs your emails |

In Cloudflare:
1. Open **settlementcheck.co.uk → DNS → Records**.
2. Click **Add record** and enter each row. Cloudflare adds `.settlementcheck.co.uk` to the name for you.
3. Leave **Proxy status** as **DNS only**. MX and TXT records can't be proxied anyway.

If Resend offers an automatic **Cloudflare** setup button, you can use that instead.

**Also add a DMARC record** for the subdomain (Resend may not list this):

| Type | Name | Value |
|---|---|---|
| TXT | `_dmarc.partners` | `v=DMARC1; p=none; rua=mailto:team@settlementcheck.co.uk` |

This starts in monitoring mode. After 2 to 4 weeks of clean reports, change `p=none` to `p=quarantine`.

## Step 3: Verify in Resend

Back in Resend, click **Verify DNS Records**. It can take a few minutes, and occasionally up to an hour. All records should show **Verified**.

## Step 4: Turn off tracking for this domain

In the domain's settings in Resend, switch **Open tracking** and **Click tracking** **off**:
- tracked links and hidden pixels make cold emails look like bulk marketing and hurt delivery;
- solicitors' firms often block them;
- it avoids tracking people who haven't agreed to it.

Replies, bounces and opt-outs are still recorded.

## Step 5: Create a key that can only send from the subdomain

1. Open **API Keys** in Resend and click **Create API Key**.
2. Name: `partners-outreach`.
3. Permission: **Sending access**.
4. Domain: **partners.settlementcheck.co.uk** only.
5. Copy the key **directly into Vercel**: Project → Settings → Environment Variables. Name it `RESEND_PARTNERS_API_KEY` and add it for Production and Preview.
6. Don't put it in chat, email or a file in the repo.

If the outreach code ever had a bug, this key physically can't send as your main domain.

## Step 6: Google Postmaster Tools (optional, 2 minutes)

At postmaster.google.com, add `partners.settlementcheck.co.uk` and verify it with the TXT record Google gives you, added in Cloudflare the same way. This shows whether Gmail sees your outreach as spam.

## Step 7: Tell Claude it's done

In the separate chat, say "partners subdomain verified, key added to Vercel as RESEND_PARTNERS_API_KEY". Claude can then check the public DNS records and wire the outreach sender to the new key. It can also add any missing DNS records with the `cf` tool, but only after you approve each change.

---

## Connecting tools so Claude can help more

| Tool | What it allows | Recommendation |
|---|---|---|
| Cloudflare `cf` CLI | Claude can add or check DNS records, with your approval for each change | Useful. Already in your setup notes. |
| Resend MCP server or API | Claude could send test emails. Domain setup still needs your login for the first time. | Optional. Use a key restricted to the partners subdomain, never your main key. |
