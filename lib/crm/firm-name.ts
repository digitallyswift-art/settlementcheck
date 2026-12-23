/** Firm name matching for the cockpit guards. Conservative: a different spelling counts as a different firm. */

export function normaliseFirmName(name: string): string {
  const cleaned = String(name || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  // Drop trailing company words, then remove spaces so "Smith & Co" and "smith and co" match.
  let base = cleaned
  for (let i = 0; i < 3; i++) {
    const next = base.replace(/\s+(solicitors|llp|ltd|limited)$/, '').trim()
    if (next === base) break
    base = next
  }
  return base.replace(/\s+/g, '')
}

export interface FirmRef {
  firmName: string | null
  panelFirmId: string | null
}

export function sameFirm(a: FirmRef, b: FirmRef): boolean {
  if (a.panelFirmId && b.panelFirmId && a.panelFirmId === b.panelFirmId) return true
  const na = normaliseFirmName(a.firmName || '')
  const nb = normaliseFirmName(b.firmName || '')
  return na !== '' && na === nb
}
