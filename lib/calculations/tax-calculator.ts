// ITEPA 2003 / Income Tax Act 2007: England/Wales/NI progressive tax bands
// Personal Allowance: £12,570 (tapered by £1 for every £2 of income above £100,000)
// Basic Rate: 20% on taxable income up to £37,700 (£12,571 to £50,270)
// Higher Rate: 40% on taxable income between £37,700 and £112,570 (£50,271 to £125,140)
// Personal Allowance Taper (60% effective marginal trap): £100,001 to £125,140
// Additional Rate: 45% on income above £125,140
export function calculateTotalIncomeTax(grossAnnual: number): number {
  if (grossAnnual <= 12570) return 0;
  if (grossAnnual <= 50270) {
    return (grossAnnual - 12570) * 0.20;
  }
  if (grossAnnual <= 100000) {
    const basicTax = (50270 - 12570) * 0.20; // £7,540
    return basicTax + (grossAnnual - 50270) * 0.40;
  }
  if (grossAnnual <= 125140) {
    const basicTax = (50270 - 12570) * 0.20; // £7,540
    const higherTax = (100000 - 50270) * 0.40; // £19,892
    // 60% effective marginal rate due to £1 allowance reduction per £2 earnings
    return basicTax + higherTax + (grossAnnual - 100000) * 0.60;
  }
  // Additional rate 45% (Personal allowance fully tapered to £0 at £125,140)
  const basicTax = (50270 - 12570) * 0.20; // £7,540
  const higherTax = (100000 - 50270) * 0.40; // £19,892
  const trapTax = (125140 - 100000) * 0.60; // £15,084
  return basicTax + higherTax + trapTax + (grossAnnual - 125140) * 0.45;
}

// ITEPA 2003: derive baseline marginal income tax rate from gross annual salary.
// Accounts for the UK Personal Allowance tapering (the 60% tax trap between £100,000 and £125,140).
// Uses England/Wales/NI bands as baseline (Scottish bands differ: flagged in UI).
export function getTaxRate(grossAnnual: number): number {
  if (grossAnnual <= 0) return 0;
  if (grossAnnual <= 50_270) return 0.20;  // basic rate
  if (grossAnnual <= 100_000) return 0.40; // higher rate (before personal allowance tapering)
  if (grossAnnual <= 125_140) return 0.60; // 60% tax trap (tapering of personal allowance by £1 for every £2 earned)
  return 0.45;                              // additional rate (personal allowance is already £0)
}

export interface PensionSacrificeResult {
  taxSaved: number;
  pensionGrowth: number;
  cashNetReduction: number;
  netWealthBenefit: number;
}

export function calcPensionSacrifice(
  taxableTermination: number,
  sacrificeAmount: number,
  salary: number,
): PensionSacrificeResult {
  const currentTaxable = salary + taxableTermination;
  const newTaxable = currentTaxable - sacrificeAmount;

  const currentTax = calculateTotalIncomeTax(currentTaxable);
  const newTax = calculateTotalIncomeTax(newTaxable);
  const taxSaved = Math.max(0, Math.round(currentTax - newTax));

  const pensionGrowth = sacrificeAmount;
  const cashNetReduction = Math.max(0, Math.round(sacrificeAmount - taxSaved));
  const netWealthBenefit = taxSaved;

  return {
    taxSaved,
    pensionGrowth,
    cashNetReduction,
    netWealthBenefit,
  };
}
