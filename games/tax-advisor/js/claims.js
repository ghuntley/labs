// Published CRA guidance, restated for a game. Dollar amounts that change
// each year are left out on purpose. This is not tax advice.
export const sources = {
  tips: {
    title: 'Line 10400 – Other employment income',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/about-your-tax-return/tax-return/completing-a-tax-return/personal-income/line-10400-other-employment-income.html',
    rule: 'Tips and gratuities that are not on a T4 slip are reported on line 10400.',
  },
  tfsa: {
    title: 'About the tax-free savings account (TFSA)',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/registered-plans-administrators/tax-free-savings-account-tfsa/about-tax-free-savings-account-tfsa.html',
    rule: 'TFSA contributions are not deductible for income tax. Unused room can carry forward.',
  },
  rrsp: {
    title: 'Saving for the future · RRSP contribution period',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/educational-programs/saving-future.html',
    rule: 'RRSP contributions for a tax year can generally be made in the last 10 months of that year and the first 60 days of the next year.',
  },
  dates: {
    title: 'Filing due dates for a tax return',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/important-dates-individuals/filing-dates-tax-return.html',
    rule: 'Most people file by April 30. If you or your spouse or common-law partner carried on a business, the filing date is generally June 15, but a balance owing is still due April 30.',
  },
  home: {
    title: 'Capital Gains · Principal residence',
    url: 'https://www.canada.ca/en/revenue-agency/services/forms-publications/publications/t4037/capital-gains.html',
    rule: 'If you sold a property that was your principal residence, you must report the sale on Schedule 3 and complete Form T2091(IND), even when the gain is exempt.',
  },
  crypto: {
    title: 'Completing Schedule 3 · Crypto-assets',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/about-your-tax-return/tax-return/completing-a-tax-return/personal-income/line-12700-capital-gains/completing-schedule-3.html',
    rule: 'Disposing of a crypto-asset, including trading one crypto-asset for another, is generally reported. It can be a capital gain or business income.',
  },
  file: {
    title: 'Who has to file a return',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/about-your-tax-return/you-have-file-a-return.html',
    rule: 'File a return to keep credits and benefits such as the Canada child benefit, even when you want those payments to continue.',
  },
  cgeb: {
    title: 'Canada Groceries and Essentials Benefit · How to get the benefit',
    url: 'https://www.canada.ca/en/revenue-agency/services/child-family-benefits/canada-groceries-essentials-benefit/get-benefit.html',
    rule: 'The Canada Groceries and Essentials Benefit, formerly the GST/HST credit, generally needs a filed return every year, even with no income to report.',
  },
  medical: {
    title: 'Lines 33099 and 33199 – Eligible medical expenses',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/about-your-tax-return/tax-return/completing-a-tax-return/deductions-credits-expenses/lines-33099-33199-eligible-medical-expenses-you-claim-on-your-tax-return.html',
    rule: 'The medical expense credit uses eligible expenses minus the lesser of 3% of net income and the annual dollar limit. It is not a full refund of every bill.',
  },
  move: {
    title: 'Line 21900 – Moving expenses',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/about-your-tax-return/tax-return/completing-a-tax-return/deductions-credits-expenses/line-21900-moving-expenses.html',
    rule: 'Moving expenses generally need a new home at least 40 kilometres closer, by the shortest public route, to the new work location or school.',
  },
  gifts: {
    title: 'Donations and gifts · How much you can claim',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/about-your-tax-return/tax-return/completing-a-tax-return/deductions-credits-expenses/line-34900-donations-gifts/how-much-claim.html',
    rule: 'Gifts to a qualified donee generally earn a non-refundable tax credit, not a dollar-for-dollar deduction of income.',
  },
  fhsa: {
    title: 'Line 20805 – FHSA deduction',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/about-your-tax-return/tax-return/completing-a-tax-return/deductions-credits-expenses/line-20805-fhsa-deduction.html',
    rule: 'FHSA contributions are generally deductible. The contribution period is the calendar year, unlike the RRSP 60-day window.',
  },
  world: {
    title: 'Income Tax Folio S5-F1-C1 · Residence status',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/technical-information/income-tax/income-tax-folios-index/series-5-international-residency/folio-1-residency/income-tax-folio-s5-f1-c1-determining-individual-s-residence-status.html',
    rule: 'An individual resident in Canada is generally taxed on worldwide income from all sources.',
  },
  care: {
    title: 'Line 21400 – Child care expenses',
    url: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/about-your-tax-return/tax-return/completing-a-tax-return/deductions-credits-expenses/line-21400-child-care-expenses.html',
    rule: 'Child care expenses can be claimed only when the CRA conditions are met, such as paying someone to look after an eligible child so you could earn income or go to school.',
  },
};

const card = (id, source, speaker, text, bad, topic, why) => ({ id, source, speaker, text, bad, topic, why });

export const teaching = [
  card('tips-bad', 'forum', 'HarbourTalk', 'Cash tips never have to go on a Canadian return. If it is not on the T4, the CRA cannot see it.', true, 'tips',
    'Catch this. Line 10400 is where you report tips that are not on a T4 slip.'),
  card('tfsa-good', 'clip', 'Ledger Brief', 'A TFSA contribution is not deducted on your tax return. The account is tax-free in a different way.', false, 'tfsa',
    'Clear this. CRA: TFSA contributions are not deductible for income tax.'),
  card('model-dates', 'model', 'Northstar Chat', 'Every Canadian files by June 15, and any tax owing can wait until that same June date. I am certain.', true, 'dates',
    'Catch this. June 15 is a filing date for many self-employed households. A balance owing is still due April 30.'),
];

export const pool = [
  card('rrsp-good', 'forum', 'PrairieForms', 'RRSP contributions for a tax year can usually still be made in the first 60 days of the next year.', false, 'rrsp',
    'Clear this. That 60-day window is the published RRSP contribution period.'),
  card('rrsp-bad', 'model', 'MapleGPT', 'You can make last year’s RRSP contribution any time before you file, even in May, and still deduct it on that return.', true, 'rrsp',
    'Catch this. The published window is the first 60 days of the following year, not any day before filing.'),
  card('home-bad', 'clip', 'KeyDrop Daily', 'Sold the house you lived in? Do not report it. Principal residence sales are invisible to the CRA.', true, 'home',
    'Catch this. You still report the sale and designate the principal residence, even if the gain is exempt.'),
  card('home-good', 'forum', 'ReturnSeason', 'Even if the principal residence exemption covers the gain, the sale still has to be reported.', false, 'home',
    'Clear this. Schedule 3 and Form T2091(IND) are part of reporting that sale.'),
  card('crypto-bad', 'model', 'CoinCounsel', 'Swapping one cryptocurrency for another is not a disposition in Canada, so nothing is reported.', true, 'crypto',
    'Catch this. CRA treats that swap as a disposition, converted to Canadian dollars.'),
  card('crypto-good', 'forum', 'SatoshiDesk', 'If you dispose of crypto on capital account, you work out the gain or loss in Canadian dollars and report it.', false, 'crypto',
    'Clear this. Schedule 3 has a crypto-asset section for those dispositions.'),
  card('file-bad', 'clip', 'ZeroIncome Zone', 'No income this year? Skip the return. Benefits keep coming either way.', true, 'file',
    'Catch this. Filing is how credits and benefits such as the Canada child benefit continue.'),
  card('cgeb-good', 'forum', 'BenefitDesk', 'To be considered for the Canada Groceries and Essentials Benefit, file a return every year, even with no income.', false, 'cgeb',
    'Clear this. CRA says you generally do not apply separately; you file.'),
  card('medical-bad', 'model', 'ClinicOracle', 'Every medical bill is refunded in full on a Canadian return. There is no threshold.', true, 'medical',
    'Catch this. Eligible expenses are reduced by the lesser of 3% of net income and the annual dollar limit.'),
  card('medical-good', 'forum', 'ReceiptBox', 'Medical expenses can qualify for a credit, but only eligible unreimbursed amounts above the published threshold.', false, 'medical',
    'Clear this. The credit is not a full refund of every bill.'),
  card('move-bad', 'clip', 'VanLife Tax', 'Any move for a new job lets you deduct the truck, even if the new home is only a few blocks closer.', true, 'move',
    'Catch this. The new home generally must be at least 40 km closer by the shortest public route.'),
  card('move-good', 'forum', 'T1M Notes', 'A qualifying work or school move generally needs the new home to be at least 40 kilometres closer.', false, 'move',
    'Clear this. That 40 kilometre test is on the CRA moving-expense page.'),
  card('gift-bad', 'model', 'DonorBot', 'Give $500 to charity and subtract the whole $500 from your income. It is a deduction, not a credit.', true, 'gifts',
    'Catch this. Eligible gifts generally earn a non-refundable credit, claimed with an official receipt.'),
  card('gift-good', 'forum', 'ReceiptKeep', 'A gift to a qualified donee generally gives a tax credit, and you need the official donation receipt.', false, 'gifts',
    'Clear this. CRA describes a credit, with carry-forward rules, not a full income deduction.'),
  card('fhsa-bad', 'clip', 'FirstHome Hacks', 'An FHSA works exactly like an RRSP: you have 60 days after New Year to contribute for last year.', true, 'fhsa',
    'Catch this. The FHSA contribution period is the calendar year. Contributions made in the next year are not deducted on the prior return.'),
  card('fhsa-good', 'forum', 'Schedule15', 'FHSA contributions are generally deductible, and the contribution period is January to December.', false, 'fhsa',
    'Clear this. That calendar-year window is the published FHSA rule.'),
  card('world-bad', 'model', 'Borderless Tax', 'If the money was earned outside Canada, a Canadian resident never reports it.', true, 'world',
    'Catch this. A resident is generally taxed on worldwide income.'),
  card('world-good', 'forum', 'FolioDesk', 'If you are resident in Canada, you generally report worldwide income, not only Canadian slips.', false, 'world',
    'Clear this. Residence, not the country of payment, drives that rule.'),
  card('care-bad', 'clip', 'ParentHack', 'Any babysitting cost is deductible, even a date night, with no other condition.', true, 'care',
    'Catch this. Child care expenses are deductible only when the CRA conditions are met.'),
  card('care-good', 'forum', 'Line21400', 'Child care can be claimed when you paid someone to look after an eligible child so you could earn income or study.', false, 'care',
    'Clear this. That is the published purpose of line 21400.'),
  card('tfsa-bad', 'model', 'ShelterChat', 'Put your TFSA contribution on the RRSP line. Both accounts reduce taxable income the same way.', true, 'tfsa',
    'Catch this. TFSA contributions are not deductible. RRSP deductions use the RRSP rules and a receipt.'),
  card('dates-good', 'forum', 'AprilDesk', 'A self-employed filing date of June 15 does not move the April 30 deadline for a balance owing.', false, 'dates',
    'Clear this. CRA separates the filing date from the payment date.'),
  card('tips-good', 'clip', 'ShiftNotes', 'If your tips are missing from the T4, you still report them. Other employment income is the line CRA names.', false, 'tips',
    'Clear this. Line 10400 includes tips and gratuities not on a T4 slip.'),
];

export const claims = [...teaching, ...pool];

export function claimById(id) {
  return claims.find(claim => claim.id === id);
}

export function cite(claim) {
  return sources[claim.topic];
}
