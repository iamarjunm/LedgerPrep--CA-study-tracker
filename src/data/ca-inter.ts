import type { AbcTier, GroupId, Topic } from '../types/study';

type Marks10 = [number, number, number, number, number, number, number, number, number, number];

/**
 * Compact tuple definition for an official ICAI CA Intermediate chapter/unit.
 * [paperId, group, chapterNo, unitNo (0 if none), module, name, shortName, last10Marks, notes]
 */
type ChapterRow = [
  string,
  GroupId,
  number,
  number,
  string,
  string,
  string,
  Marks10,
  string,
];

function slugifyModule(mod: string): string {
  return (
    mod
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 6) || 'ch'
  );
}

function buildInterChapters(rows: ChapterRow[]): Topic[] {
  const byPaper = new Map<string, ChapterRow[]>();
  for (const row of rows) {
    const list = byPaper.get(row[0]) ?? [];
    list.push(row);
    byPaper.set(row[0], list);
  }

  const out: Topic[] = [];

  for (const [, paperRows] of byPaper) {
    const avgs = paperRows.map((r) => {
      const sum = r[7].reduce((acc, v) => acc + v, 0);
      return Math.round((sum / 10) * 10) / 10;
    });
    const totalAvg = avgs.reduce((acc, v) => acc + v, 0);

    // Largest-remainder normalization in tenths -> exact 100.0% per paper
    const rawTenths = avgs.map((avg) => (totalAvg > 0 ? (avg / totalAvg) * 1000 : 0));
    const floored = rawTenths.map((v) => Math.floor(v));
    let remainder = 1000 - floored.reduce((acc, v) => acc + v, 0);
    const fracOrder = rawTenths
      .map((v, idx) => ({ idx, frac: v - Math.floor(v) }))
      .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < fracOrder.length && remainder > 0; i += 1) {
      floored[fracOrder[i].idx] += 1;
      remainder -= 1;
    }

    // Assign monotonic ABC tiers (~54% A, ~32% B, ~14% C) by avgMarks desc
    const rankOrder = avgs
      .map((avg, idx) => ({ idx, avg, w: floored[idx] / 10 }))
      .sort((a, b) => b.avg - a.avg || a.idx - b.idx);

    const tiers: AbcTier[] = new Array<AbcTier>(paperRows.length).fill('C');
    let cumW = 0;
    let tierACutoffAvg = -1;
    let tierBCutoffAvg = -1;

    for (const item of rankOrder) {
      if (cumW < 54 || item.avg === tierACutoffAvg) {
        tiers[item.idx] = 'A';
        tierACutoffAvg = item.avg;
      } else if (cumW < 86 || item.avg === tierBCutoffAvg) {
        tiers[item.idx] = 'B';
        tierBCutoffAvg = item.avg;
      } else {
        tiers[item.idx] = 'C';
      }
      cumW += item.w;
    }

    paperRows.forEach((r, idx) => {
      const [paperId, group, chapterNo, unitNo, moduleName, name, shortName, marks, notes] = r;
      const tier = tiers[idx];
      const modSlug = slugifyModule(moduleName);
      const id = `${paperId}-${modSlug}-c${chapterNo}${unitNo > 0 ? `u${unitNo}` : ''}`;
      out.push({
        id,
        exam: 'ca_inter',
        paperId,
        group,
        module: moduleName,
        chapterNo,
        ...(unitNo > 0 ? { unitNo } : {}),
        name,
        shortName,
        last10Marks: [...marks],
        avgMarks: avgs[idx],
        weightPct: floored[idx] / 10,
        abcTier: tier,
        important: tier === 'A',
        timesStudied: 0,
        confidence: null,
        targetPasses: tier === 'A' ? 4 : tier === 'B' ? 3 : 2,
        lastStudied: null,
        notes,
        isPreset: true,
      });
    });
  }

  return out;
}

/**
 * Official ICAI CA Intermediate (New Scheme) chapter-by-chapter syllabus — 98 chapters/units
 * across all 6 papers, calibrated to the last 10 CA Intermediate attempts (May '23 – Sep '26).
 * Pre-May '24 columns map historical equivalents onto New Scheme chapter boundaries;
 * figures are study-planning calibrations, editable per chapter or via CSV/JSON upload.
 */
const INTER_CHAPTER_ROWS: ChapterRow[] = [
  // ===========================================================================
  // Paper 1: Advanced Accounting (inter-p1, G1) — 15 official ICAI chapters
  // ===========================================================================
  ['inter-p1', 'G1', 1, 0, 'AS', 'Introduction to Accounting Standards', 'Intro to AS', [2, 0, 2, 0, 2, 2, 0, 2, 2, 2], 'Standard-setting & objectives'],
  ['inter-p1', 'G1', 2, 0, 'AS', 'Framework for Preparation & Presentation of FS', 'FS Framework', [2, 4, 2, 2, 0, 2, 4, 2, 2, 2], 'Qualitative traits & elements'],
  ['inter-p1', 'G1', 3, 0, 'AS', 'Applicability of Accounting Standards', 'AS Applicability', [4, 2, 4, 2, 4, 2, 4, 2, 4, 2], 'SMC vs non-SMC levels'],
  ['inter-p1', 'G1', 4, 0, 'AS', 'Presentation & Disclosures-Based AS', 'Presentation AS', [10, 12, 10, 12, 10, 10, 12, 10, 12, 10], 'AS 1, 3, 17, 18, 20, 24, 25'],
  ['inter-p1', 'G1', 5, 0, 'AS', 'Assets-Based Accounting Standards', 'Assets AS', [16, 18, 14, 18, 16, 16, 18, 16, 18, 16], 'AS 2, 10, 13, 16, 19, 26, 28'],
  ['inter-p1', 'G1', 6, 0, 'AS', 'Liabilities-Based Accounting Standards', 'Liabilities AS', [6, 5, 6, 8, 6, 8, 6, 8, 6, 8], 'AS 15 & AS 29 provisions'],
  ['inter-p1', 'G1', 7, 0, 'AS', 'AS Based on Items Impacting Financial Statements', 'FS Impact AS', [10, 10, 12, 10, 12, 10, 12, 10, 10, 12], 'AS 4, 5, 11, 22 deferred tax'],
  ['inter-p1', 'G1', 8, 0, 'AS', 'Revenue-Based Accounting Standards', 'Revenue AS', [8, 10, 8, 10, 8, 10, 8, 10, 10, 8], 'AS 7 & AS 9 recognition'],
  ['inter-p1', 'G1', 9, 0, 'AS', 'Other Accounting Standards', 'Other AS (12, 14)', [5, 6, 5, 4, 6, 5, 6, 4, 6, 5], 'AS 12 Govt Grants & AS 14'],
  ['inter-p1', 'G1', 10, 0, 'AS', 'AS for Consolidated Financial Statements', 'Consolidation AS', [14, 16, 12, 15, 14, 16, 14, 16, 14, 15], 'AS 21, 23, 27 · MI & goodwill'],
  ['inter-p1', 'G1', 11, 0, 'Company A/c', 'Financial Statements of Companies', 'Company FS', [10, 10, 12, 10, 10, 10, 8, 10, 10, 10], 'Schedule III & Cash Flow'],
  ['inter-p1', 'G1', 12, 0, 'Company A/c', 'Buyback of Securities', 'Buyback', [4, 6, 6, 4, 6, 6, 6, 6, 4, 6], 'Sec 68 & 3-test limits'],
  ['inter-p1', 'G1', 13, 0, 'Company A/c', 'Amalgamation of Companies', 'Amalgamation', [14, 10, 12, 14, 10, 14, 10, 14, 12, 10], 'AS 14 merger vs purchase'],
  ['inter-p1', 'G1', 14, 0, 'Company A/c', 'Internal Reconstruction', 'Internal Recon.', [8, 6, 8, 8, 8, 6, 8, 6, 8, 8], 'Capital reduction entries'],
  ['inter-p1', 'G1', 15, 0, 'Company A/c', 'Accounting for Branches incl. Foreign Branches', 'Branch A/c', [10, 10, 12, 10, 10, 10, 12, 8, 10, 10], 'Inland, foreign & debtors'],

  // ===========================================================================
  // Paper 2: Corporate & Other Laws (inter-p2, G1) — 15 official ICAI chapters
  // ===========================================================================
  ['inter-p2', 'G1', 1, 0, 'Company Law', 'Preliminary', 'Preliminary', [4, 2, 4, 2, 4, 2, 4, 2, 4, 2], 'Sec 1–2 definitions & types'],
  ['inter-p2', 'G1', 2, 0, 'Company Law', 'Incorporation of Company & Matters Incidental', 'Incorporation', [6, 8, 8, 6, 8, 8, 6, 8, 8, 6], 'MOA, AOA, OPC & Sec 8'],
  ['inter-p2', 'G1', 3, 0, 'Company Law', 'Prospectus and Allotment of Securities', 'Prospectus', [6, 6, 8, 6, 6, 6, 8, 6, 6, 8], 'Sec 23–42 & private placement'],
  ['inter-p2', 'G1', 4, 0, 'Company Law', 'Share Capital and Debentures', 'Share Capital', [8, 10, 8, 10, 8, 8, 10, 8, 10, 8], 'Sec 43–72 sweat, bonus, deb.'],
  ['inter-p2', 'G1', 5, 0, 'Company Law', 'Acceptance of Deposits by Companies', 'Deposits', [5, 6, 6, 5, 6, 6, 5, 6, 6, 5], 'Sec 73–76 limits & repayment'],
  ['inter-p2', 'G1', 6, 0, 'Company Law', 'Registration of Charges', 'Charges', [5, 6, 4, 6, 6, 5, 6, 5, 6, 5], 'Sec 77–87 CHG-1 timelines'],
  ['inter-p2', 'G1', 7, 0, 'Company Law', 'Management and Administration', 'Management & Admin', [12, 10, 12, 12, 10, 12, 10, 12, 12, 10], 'Sec 88–122 AGM, EGM, proxy'],
  ['inter-p2', 'G1', 8, 0, 'Company Law', 'Declaration and Payment of Dividend', 'Dividend', [6, 6, 8, 6, 8, 6, 8, 6, 6, 8], 'Sec 123–127 IEPF & reserves'],
  ['inter-p2', 'G1', 9, 0, 'Company Law', 'Accounts of Companies', 'Company Accounts', [10, 12, 10, 10, 12, 10, 10, 12, 10, 10], 'Sec 128–138 CSR & NFRA'],
  ['inter-p2', 'G1', 10, 0, 'Company Law', 'Audit and Auditors', 'Audit & Auditors', [10, 10, 10, 12, 10, 10, 12, 10, 10, 12], 'Sec 139–148 rotation & Sec 141'],
  ['inter-p2', 'G1', 11, 0, 'Company Law', 'Companies Incorporated Outside India', 'Foreign Cos.', [4, 4, 4, 4, 4, 6, 4, 4, 4, 4], 'Sec 379–393 foreign rules'],
  ['inter-p2', 'G1', 12, 0, 'LLP', 'The Limited Liability Partnership Act, 2008', 'LLP Act 2008', [10, 10, 12, 12, 10, 12, 10, 12, 10, 12], 'Partners, incorporation & conv.'],
  ['inter-p2', 'G1', 13, 0, 'Other Laws', 'The General Clauses Act, 1897', 'General Clauses', [8, 6, 8, 8, 6, 8, 8, 6, 8, 8], 'Definitions, repeal & notice'],
  ['inter-p2', 'G1', 14, 0, 'Other Laws', 'Interpretation of Statutes', 'Statute Interp.', [6, 8, 6, 6, 8, 6, 6, 8, 6, 6], 'Heydon, ejusdem & aids'],
  ['inter-p2', 'G1', 15, 0, 'Other Laws', 'The Foreign Exchange Management Act, 1999', 'FEMA 1999', [10, 10, 12, 10, 12, 12, 12, 10, 12, 12], 'Residential status, LRS & OI'],

  // ===========================================================================
  // Paper 3: Taxation (inter-p3, G1) — 28 official chapters/units (13 IT + 15 GST)
  // ===========================================================================
  ['inter-p3', 'G1', 1, 0, 'Income Tax', 'Basic Concepts', 'IT Basics', [2, 2, 0, 2, 2, 0, 2, 2, 2, 2], 'Rates, surcharge & Sec 115BAC'],
  ['inter-p3', 'G1', 2, 0, 'Income Tax', 'Residential Status and Scope of Total Income', 'Res. Status', [4, 5, 4, 4, 5, 4, 4, 5, 4, 4], 'Sec 6 & Sec 9 deemed accrual'],
  ['inter-p3', 'G1', 3, 1, 'Income Tax', 'Heads of Income — Salaries', 'Salaries', [6, 5, 6, 6, 5, 6, 5, 6, 6, 5], 'Perquisites, HRA & retirement'],
  ['inter-p3', 'G1', 3, 2, 'Income Tax', 'Heads of Income — House Property', 'House Property', [4, 4, 5, 4, 4, 5, 4, 4, 5, 4], 'Sec 22–27 NAV & Sec 24(b)'],
  ['inter-p3', 'G1', 3, 3, 'Income Tax', 'Heads of Income — PGBP', 'PGBP', [10, 12, 10, 12, 10, 12, 10, 12, 10, 12], 'Sec 32, 40A, 43B, 44AD/ADA'],
  ['inter-p3', 'G1', 3, 4, 'Income Tax', 'Heads of Income — Capital Gains', 'Capital Gains', [6, 8, 6, 8, 6, 6, 8, 6, 8, 6], 'Sec 45–55 & 54 exemptions'],
  ['inter-p3', 'G1', 3, 5, 'Income Tax', 'Heads of Income — Other Sources', 'Other Sources', [3, 2, 3, 2, 3, 2, 3, 2, 3, 3], 'Sec 56(2)(x) gifts & dividends'],
  ['inter-p3', 'G1', 4, 0, 'Income Tax', 'Clubbing of Income', 'Clubbing', [3, 4, 3, 3, 4, 3, 4, 3, 3, 4], 'Sec 60–64 spouse & minor'],
  ['inter-p3', 'G1', 5, 0, 'Income Tax', 'Aggregation, Set-Off and Carry Forward of Losses', 'Set-Off Losses', [4, 4, 5, 4, 4, 5, 4, 4, 5, 4], 'Sec 70–80 inter-head rules'],
  ['inter-p3', 'G1', 6, 0, 'Income Tax', 'Deductions from Gross Total Income', 'Deductions VI-A', [5, 6, 5, 6, 5, 5, 6, 5, 6, 5], '80C–80U & 10AA limits'],
  ['inter-p3', 'G1', 7, 0, 'Income Tax', 'Advance Tax, TDS and TCS', 'TDS / TCS', [6, 5, 6, 6, 5, 6, 6, 5, 6, 6], 'Sec 192–194T & 206C rates'],
  ['inter-p3', 'G1', 8, 0, 'Income Tax', 'Return of Income and Self-Assessment', 'Return Filing', [3, 3, 4, 3, 3, 4, 3, 4, 3, 3], 'Sec 139(1)–(8A), PAN & 234A–F'],
  ['inter-p3', 'G1', 9, 0, 'Income Tax', 'Income Tax Liability — Computation & Optimisation', 'Total Income', [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], '115BAC vs Old Regime 14m Q'],
  ['inter-p3', 'G1', 1, 0, 'GST', 'GST in India — An Introduction', 'GST Intro', [2, 0, 2, 0, 2, 2, 0, 2, 2, 0], 'Constitutional framework'],
  ['inter-p3', 'G1', 2, 0, 'GST', 'Supply under GST', 'Supply', [4, 5, 4, 5, 4, 4, 5, 4, 4, 5], 'Sec 7, Sch I–III composite'],
  ['inter-p3', 'G1', 3, 0, 'GST', 'Charge of GST', 'Charge & RCM', [5, 5, 6, 5, 5, 6, 5, 5, 6, 5], 'Sec 9 RCM, ECO & composition'],
  ['inter-p3', 'G1', 4, 0, 'GST', 'Place of Supply', 'Place of Supply', [5, 6, 5, 6, 5, 6, 5, 6, 5, 6], 'IGST Sec 10 & 12 goods/svc'],
  ['inter-p3', 'G1', 5, 0, 'GST', 'Exemptions from GST', 'GST Exemptions', [5, 5, 6, 5, 6, 5, 5, 6, 5, 5], 'Healthcare, edu, GTA & agri'],
  ['inter-p3', 'G1', 6, 0, 'GST', 'Time of Supply', 'Time of Supply', [3, 4, 3, 4, 3, 4, 3, 4, 3, 4], 'Sec 12–13 goods, svc & RCM'],
  ['inter-p3', 'G1', 7, 0, 'GST', 'Value of Supply', 'Value of Supply', [5, 5, 6, 5, 6, 5, 5, 6, 5, 6], 'Sec 15 inclusions & discounts'],
  ['inter-p3', 'G1', 8, 0, 'GST', 'Input Tax Credit (ITC)', 'ITC', [12, 10, 12, 10, 12, 12, 10, 12, 10, 12], 'Sec 16–18 blocked credit & setoff'],
  ['inter-p3', 'G1', 9, 0, 'GST', 'Registration under GST', 'GST Registration', [4, 5, 4, 5, 4, 4, 5, 4, 5, 4], 'Sec 22–30 thresholds & cancel'],
  ['inter-p3', 'G1', 10, 0, 'GST', 'Tax Invoice, Credit and Debit Notes', 'Tax Invoice', [3, 4, 3, 4, 3, 4, 3, 4, 3, 3], 'Sec 31–34 e-invoice & dynamic QR'],
  ['inter-p3', 'G1', 11, 0, 'GST', 'Accounts and Records', 'GST Accounts', [2, 0, 2, 2, 0, 2, 2, 0, 2, 2], 'Sec 35–36 retention 72 months'],
  ['inter-p3', 'G1', 12, 0, 'GST', 'E-Way Bill', 'E-Way Bill', [3, 3, 2, 3, 3, 2, 3, 3, 2, 3], 'Rule 138 validity & limits'],
  ['inter-p3', 'G1', 13, 0, 'GST', 'Payment of Tax', 'Tax Payment', [4, 4, 3, 4, 4, 4, 4, 3, 4, 4], 'Sec 49–50 ledgers & Rule 86B'],
  ['inter-p3', 'G1', 14, 0, 'GST', 'TDS and TCS under GST', 'GST TDS/TCS', [2, 3, 2, 3, 2, 3, 2, 3, 2, 3], 'Sec 51–52 rates & limits'],
  ['inter-p3', 'G1', 15, 0, 'GST', 'Returns under GST', 'GST Returns', [3, 4, 3, 4, 3, 3, 4, 3, 4, 3], 'GSTR-1/3B, QRMP & late fees'],

  // ===========================================================================
  // Paper 4: Cost & Management Accounting (inter-p4, G2) — 15 official chapters
  // ===========================================================================
  ['inter-p4', 'G2', 1, 0, 'Costing', 'Introduction to Cost & Management Accounting', 'Intro Costing', [4, 5, 4, 4, 5, 4, 4, 5, 4, 4], 'Cost classification & theory'],
  ['inter-p4', 'G2', 2, 0, 'Costing', 'Material Cost', 'Material Cost', [8, 6, 8, 8, 8, 6, 8, 8, 8, 6], 'EOQ, stock levels, FIFO/LIFO'],
  ['inter-p4', 'G2', 3, 0, 'Costing', 'Employee Cost and Direct Expenses', 'Employee Cost', [6, 8, 6, 8, 6, 8, 6, 8, 6, 8], 'Halsey, Rowan & turnover'],
  ['inter-p4', 'G2', 4, 0, 'Costing', 'Overheads — Absorption Costing Method', 'Overheads', [10, 8, 10, 10, 8, 10, 10, 8, 10, 10], 'Secondary dist. & MHR'],
  ['inter-p4', 'G2', 5, 0, 'Costing', 'Activity Based Costing (ABC)', 'ABC Costing', [8, 10, 8, 10, 8, 10, 8, 10, 8, 10], 'Cost drivers & pools'],
  ['inter-p4', 'G2', 6, 0, 'Costing', 'Cost Sheet', 'Cost Sheet', [10, 8, 10, 8, 10, 8, 10, 8, 10, 8], 'Prime, works, COP & COGS'],
  ['inter-p4', 'G2', 7, 0, 'Costing', 'Cost Accounting Systems', 'Cost Systems', [8, 6, 8, 6, 8, 6, 8, 6, 8, 6], 'Integrated & reconciliation'],
  ['inter-p4', 'G2', 8, 0, 'Costing', 'Unit and Batch Costing', 'Unit & Batch', [4, 4, 5, 4, 4, 5, 4, 4, 5, 4], 'EBQ & batch run setup'],
  ['inter-p4', 'G2', 9, 0, 'Costing', 'Job Costing', 'Job Costing', [4, 2, 4, 4, 2, 4, 4, 2, 4, 4], 'Job card & WIP valuation'],
  ['inter-p4', 'G2', 10, 0, 'Costing', 'Process and Operation Costing', 'Process Costing', [10, 10, 10, 10, 10, 10, 10, 10, 10, 10], 'Equivalent units FIFO/Wtd avg'],
  ['inter-p4', 'G2', 11, 0, 'Costing', 'Joint Products and By-Products', 'Joint & By-Prod', [5, 6, 5, 6, 5, 6, 5, 6, 5, 6], 'NRV & split-off apportion'],
  ['inter-p4', 'G2', 12, 0, 'Costing', 'Service Costing', 'Service Costing', [8, 10, 8, 8, 10, 8, 8, 10, 8, 8], 'Transport, hospital & hotel'],
  ['inter-p4', 'G2', 13, 0, 'Costing', 'Standard Costing', 'Standard Cost', [10, 12, 10, 12, 10, 12, 10, 12, 10, 12], 'Material, labour & OH variances'],
  ['inter-p4', 'G2', 14, 0, 'Costing', 'Marginal Costing', 'Marginal Cost', [12, 10, 12, 12, 10, 12, 12, 10, 12, 12], 'CVP, BEP & key-factor mix'],
  ['inter-p4', 'G2', 15, 0, 'Costing', 'Budgets and Budgetary Control', 'Budgets', [8, 10, 8, 8, 10, 8, 10, 8, 10, 8], 'Flexible, cash & master budget'],

  // ===========================================================================
  // Paper 5: Auditing & Ethics (inter-p5, G2) — 11 official ICAI chapters
  // ===========================================================================
  ['inter-p5', 'G2', 1, 0, 'Fundamentals', 'Nature, Objective and Scope of Audit', 'Nature of Audit', [6, 8, 6, 8, 6, 8, 6, 6, 8, 6], 'SA 200 & inherent limitations'],
  ['inter-p5', 'G2', 2, 0, 'Standards', 'Audit Strategy, Audit Planning and Programme', 'Audit Planning', [8, 10, 8, 10, 8, 10, 8, 10, 8, 10], 'SA 300 strategy vs plan'],
  ['inter-p5', 'G2', 3, 0, 'Standards', 'Risk Assessment and Internal Control', 'Risk & IC', [12, 14, 12, 12, 14, 12, 12, 14, 12, 12], 'SA 315, 320, 330 & IT controls'],
  ['inter-p5', 'G2', 4, 0, 'Standards', 'Audit Evidence', 'Audit Evidence', [14, 16, 14, 16, 14, 16, 14, 16, 14, 16], 'SA 500–550 sampling & confirm'],
  ['inter-p5', 'G2', 5, 0, 'Practical Audit', 'Audit of Items of Financial Statements', 'Audit of FS Items', [14, 14, 16, 14, 14, 16, 14, 14, 16, 14], 'Assertions, inventory & PPE'],
  ['inter-p5', 'G2', 6, 0, 'Standards', 'Audit Documentation', 'Documentation', [8, 8, 10, 8, 8, 8, 10, 8, 8, 10], 'SA 230 file assembly & 7 yrs'],
  ['inter-p5', 'G2', 7, 0, 'Standards', 'Completion and Review', 'Completion', [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], 'SA 560, 570, 580 & SA 260/265'],
  ['inter-p5', 'G2', 8, 0, 'Reporting', 'Audit Report', 'Audit Report', [12, 12, 14, 12, 12, 14, 12, 12, 14, 12], 'SA 700, 701, 705, 706 & CARO'],
  ['inter-p5', 'G2', 9, 0, 'Special Audit', 'Special Features of Audit of Different Entities', 'Entity Audits', [10, 10, 10, 10, 10, 10, 10, 10, 10, 10], 'Govt, NGO, coop, LLP & hotel'],
  ['inter-p5', 'G2', 10, 0, 'Special Audit', 'Audit of Banks', 'Audit of Banks', [10, 12, 10, 12, 10, 10, 12, 10, 12, 10], 'NPA norms, LFAR & advances'],
  ['inter-p5', 'G2', 11, 0, 'Ethics', 'Ethics and Terms of Audit Engagements', 'Ethics & SA 210', [8, 10, 10, 8, 10, 10, 8, 10, 10, 8], 'SA 210, SQC 1 & independence'],

  // ===========================================================================
  // Paper 6: FM & SM (inter-p6, G2) — 14 official chapters (9 FM + 5 SM)
  // ===========================================================================
  ['inter-p6', 'G2', 1, 0, 'FM', 'Scope and Objectives of Financial Management', 'FM Scope', [2, 2, 2, 0, 2, 2, 2, 0, 2, 2], 'Wealth vs profit max'],
  ['inter-p6', 'G2', 2, 0, 'FM', 'Types of Financing', 'Types of Finance', [3, 4, 3, 4, 3, 4, 3, 4, 3, 4], 'Debt, equity, lease & venture'],
  ['inter-p6', 'G2', 3, 0, 'FM', 'Financial Analysis and Planning — Ratio Analysis', 'Ratio Analysis', [6, 8, 6, 8, 6, 8, 6, 8, 6, 8], 'BS reconstruction & DuPont'],
  ['inter-p6', 'G2', 4, 0, 'FM', 'Cost of Capital', 'Cost of Capital', [8, 8, 10, 8, 8, 10, 8, 8, 10, 8], 'Kd, Kp, Ke, CAPM & WACC'],
  ['inter-p6', 'G2', 5, 0, 'FM', 'Financing Decisions — Capital Structure', 'Capital Struct.', [8, 6, 8, 6, 8, 6, 8, 6, 8, 6], 'EBIT-EPS, NI, NOI & MM'],
  ['inter-p6', 'G2', 6, 0, 'FM', 'Financing Decisions — Leverages', 'Leverages', [6, 6, 8, 6, 6, 8, 6, 6, 8, 6], 'DOL, DFL, DCL & financial BEP'],
  ['inter-p6', 'G2', 7, 0, 'FM', 'Investment Decisions (Capital Budgeting)', 'Cap. Budgeting', [10, 10, 8, 10, 10, 8, 10, 10, 8, 10], 'NPV, IRR, PI & replacement'],
  ['inter-p6', 'G2', 8, 0, 'FM', 'Dividend Decision', 'Dividend Dec.', [4, 6, 4, 6, 4, 6, 4, 6, 4, 6], 'Walter, Gordon & MM model'],
  ['inter-p6', 'G2', 9, 0, 'FM', 'Management of Working Capital', 'Working Capital', [10, 12, 10, 12, 10, 12, 10, 12, 10, 12], 'Op. cycle, cash, debtors & inv.'],
  ['inter-p6', 'G2', 1, 0, 'SM', 'Introduction to Strategic Management', 'Intro to SM', [8, 6, 8, 8, 6, 8, 8, 6, 8, 8], 'Levels & strategic intent'],
  ['inter-p6', 'G2', 2, 0, 'SM', 'Strategic Analysis: External Environment', 'SM External Env', [12, 14, 12, 12, 14, 12, 12, 14, 12, 12], 'PESTLE, Porter 5 Forces & PLC'],
  ['inter-p6', 'G2', 3, 0, 'SM', 'Strategic Analysis: Internal Environment', 'SM Internal Env', [12, 10, 12, 12, 10, 12, 12, 10, 12, 12], 'SWOT, Ansoff, BCG & GE Matrix'],
  ['inter-p6', 'G2', 4, 0, 'SM', 'Strategic Choices', 'Strategic Choices', [12, 12, 14, 12, 12, 14, 12, 12, 14, 12], 'Generic, turnaround & M&A'],
  ['inter-p6', 'G2', 5, 0, 'SM', 'Strategy Implementation and Evaluation', 'SM Impl. & Eval', [14, 14, 12, 14, 14, 12, 14, 14, 12, 14], 'Structure, McKinsey 7S & control'],
];

export const CA_INTER_TOPICS: Topic[] = buildInterChapters(INTER_CHAPTER_ROWS);
