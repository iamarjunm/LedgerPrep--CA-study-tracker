import type { AbcTier, GroupId, Topic } from '../types/study';

type Marks10 = [number, number, number, number, number, number, number, number, number, number];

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

function buildFinalChapters(rows: ChapterRow[]): Topic[] {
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
        exam: 'ca_final',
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
 * Official ICAI CA Final (New Scheme) chapter-by-chapter syllabus — 119 chapters/clusters
 * across all 6 papers, calibrated to the last 10 CA Final attempts (Nov '22 – Nov '26).
 */
const FINAL_CHAPTER_ROWS: ChapterRow[] = [
  // Paper 1: Financial Reporting (final-p1, G1) — 17 official ICAI chapters
  ['final-p1', 'G1', 1, 0, 'Ind AS', 'Introduction to Indian Accounting Standards', 'Intro Ind AS', [2, 0, 2, 0, 2, 2, 0, 2, 0, 2], 'Roadmap & applicability'],
  ['final-p1', 'G1', 2, 0, 'Ind AS', 'Conceptual Framework for FR under Ind AS', 'Framework', [2, 4, 2, 2, 4, 2, 2, 4, 2, 2], 'Recognition & measurement'],
  ['final-p1', 'G1', 3, 0, 'Ind AS', 'Ind AS on Presentation of General Purpose FS', 'Presentation Ind AS', [6, 8, 6, 8, 6, 8, 6, 8, 6, 8], 'Ind AS 1, 34, 7'],
  ['final-p1', 'G1', 4, 0, 'Ind AS', 'Ind AS on Measurement Based on Accounting Policies', 'Measurement Ind AS', [6, 6, 8, 6, 6, 8, 6, 6, 8, 6], 'Ind AS 8, 10, 113'],
  ['final-p1', 'G1', 5, 0, 'Ind AS', 'Ind AS 115 — Revenue from Contracts with Customers', 'Ind AS 115 Rev.', [12, 10, 12, 10, 12, 10, 12, 10, 12, 10], '5-step model & Sch III'],
  ['final-p1', 'G1', 6, 0, 'Ind AS', 'Ind AS on Assets of the Financial Statements', 'Assets Ind AS', [14, 16, 14, 16, 14, 16, 14, 16, 14, 16], 'Ind AS 2, 16, 23, 36, 38, 40, 105, 116'],
  ['final-p1', 'G1', 7, 0, 'Ind AS', 'Other Indian Accounting Standards', 'Other Ind AS', [8, 6, 8, 6, 8, 6, 8, 6, 8, 6], 'Ind AS 20, 102 SBP & 41'],
  ['final-p1', 'G1', 8, 0, 'Ind AS', 'Ind AS on Liabilities of the Financial Statements', 'Liabilities Ind AS', [6, 8, 6, 8, 6, 8, 6, 8, 6, 8], 'Ind AS 19 & Ind AS 37'],
  ['final-p1', 'G1', 9, 0, 'Ind AS', 'Ind AS on Items Impacting Financial Statements', 'Tax & FX Ind AS', [8, 10, 8, 10, 8, 10, 8, 10, 8, 10], 'Ind AS 12 & Ind AS 21'],
  ['final-p1', 'G1', 10, 0, 'Ind AS', 'Ind AS on Disclosures in Financial Statements', 'Disclosures Ind AS', [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], 'Ind AS 24, 33 EPS, 108'],
  ['final-p1', 'G1', 11, 0, 'Group & FI', 'Accounting and Reporting of Financial Instruments', 'Financial Inst.', [16, 14, 16, 14, 16, 14, 16, 14, 16, 14], 'Ind AS 32, 109, 107'],
  ['final-p1', 'G1', 12, 0, 'Group & FI', 'Ind AS 103 — Business Combinations', 'Ind AS 103 Bus. Comb.', [12, 14, 12, 14, 12, 14, 12, 14, 12, 14], 'Acquisition, goodwill & NCI'],
  ['final-p1', 'G1', 13, 0, 'Group & FI', 'Consolidated and Separate FS of Group Entities', 'Consolidation', [14, 16, 14, 16, 14, 16, 14, 16, 14, 16], 'Ind AS 110, 111, 27, 28, 112'],
  ['final-p1', 'G1', 14, 0, 'Special FR', 'Ind AS 101 — First-time Adoption of Ind AS', 'Ind AS 101', [4, 4, 6, 4, 4, 6, 4, 4, 6, 4], 'Transition exemptions'],
  ['final-p1', 'G1', 15, 0, 'Special FR', 'Analysis of Financial Statements', 'FS Analysis', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Case-based Ind AS ratios'],
  ['final-p1', 'G1', 16, 0, 'Special FR', 'Professional and Ethical Duty of a CA', 'FR Ethics', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Ethics in reporting'],
  ['final-p1', 'G1', 17, 0, 'Special FR', 'Accounting and Technology', 'Accounting & Tech', [2, 4, 2, 4, 2, 4, 2, 4, 2, 4], 'Automation & ERP controls'],

  // Paper 2: Advanced Financial Management (final-p2, G1) — 15 official chapters
  ['final-p2', 'G1', 1, 0, 'Core FM', 'Financial Policy and Corporate Strategy', 'Fin. Policy', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Strategic finance theory'],
  ['final-p2', 'G1', 2, 0, 'Core FM', 'Risk Management', 'Risk Mgmt.', [4, 6, 4, 6, 4, 6, 4, 6, 4, 6], 'VaR & risk types'],
  ['final-p2', 'G1', 3, 0, 'Core FM', 'Advanced Capital Budgeting Decisions', 'Adv. Cap. Bud.', [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], 'Inflation, RADR & sensitivity'],
  ['final-p2', 'G1', 4, 0, 'Valuation', 'Security Analysis', 'Sec. Analysis', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'EMH, EIC & technical'],
  ['final-p2', 'G1', 5, 0, 'Valuation', 'Security Valuation', 'Sec. Valuation', [10, 12, 10, 12, 10, 12, 10, 12, 10, 12], 'Bonds, duration & equity DDM'],
  ['final-p2', 'G1', 6, 0, 'Valuation', 'Portfolio Management', 'Portfolio Mgmt', [12, 14, 12, 14, 12, 14, 12, 14, 12, 14], 'Markowitz, CAPM, Sharpe & beta'],
  ['final-p2', 'G1', 7, 0, 'Markets', 'Securitization', 'Securitization', [4, 2, 4, 4, 2, 4, 4, 2, 4, 4], 'SPV, PTC & credit enhance'],
  ['final-p2', 'G1', 8, 0, 'Markets', 'Mutual Funds', 'Mutual Funds', [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], 'NAV, Sharpe, Treynor & Jensen'],
  ['final-p2', 'G1', 9, 0, 'Derivatives', 'Derivatives Analysis and Valuation', 'Derivatives', [14, 14, 16, 14, 14, 16, 14, 14, 16, 14], 'Futures, options, BSM & binomial'],
  ['final-p2', 'G1', 10, 0, 'Derivatives', 'Foreign Exchange Exposure and Risk Management', 'Forex', [16, 14, 16, 14, 16, 14, 16, 14, 16, 14], 'Forwards, money market & netting'],
  ['final-p2', 'G1', 11, 0, 'Derivatives', 'International Financial Management', 'Intl. FM', [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], 'Cross-border NPV & APV'],
  ['final-p2', 'G1', 12, 0, 'Derivatives', 'Interest Rate Risk Management', 'Interest Rate', [6, 8, 6, 8, 6, 8, 6, 8, 6, 8], 'FRA, swaps, caps & floors'],
  ['final-p2', 'G1', 13, 0, 'Restruct.', 'Business Valuation', 'Bus. Valuation', [10, 10, 10, 10, 10, 10, 10, 10, 10, 10], 'FCFF, FCFE, EVA & multiples'],
  ['final-p2', 'G1', 14, 0, 'Restruct.', 'Mergers, Acquisitions and Corporate Restructuring', 'M&A', [12, 10, 12, 10, 12, 10, 12, 10, 12, 10], 'Swap ratio, synergy & post-EPS'],
  ['final-p2', 'G1', 15, 0, 'Core FM', 'Startup Finance', 'Startup Finance', [4, 2, 4, 2, 4, 4, 2, 4, 2, 4], 'Bootstrapping, VC & pitch'],

  // Paper 3: Advanced Auditing & Ethics (final-p3, G1) — 19 official chapters
  ['final-p3', 'G1', 1, 0, 'Standards', 'Quality Control', 'Quality Control', [8, 8, 10, 8, 8, 10, 8, 8, 10, 8], 'SQC 1 & SA 220 EQCR'],
  ['final-p3', 'G1', 2, 0, 'Standards', 'General Auditing Principles & Auditor Resp.', 'SA 240/250/260', [8, 10, 8, 10, 8, 10, 8, 10, 8, 10], 'Fraud SA 240, 250, 260, 299'],
  ['final-p3', 'G1', 3, 0, 'Standards', 'Audit Planning, Strategy and Execution', 'Planning & Exec', [6, 8, 6, 8, 6, 8, 6, 8, 6, 8], 'SA 300, 450, 520, 540, 610, 620'],
  ['final-p3', 'G1', 4, 0, 'Standards', 'Materiality, Risk Assessment & Internal Control', 'Risk & IC', [6, 6, 8, 6, 6, 8, 6, 6, 8, 6], 'SA 265, 315, 320, 330'],
  ['final-p3', 'G1', 5, 0, 'Standards', 'Audit Evidence', 'Audit Evidence', [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], 'SA 500, 501, 505, 510, 530, 550'],
  ['final-p3', 'G1', 6, 0, 'Standards', 'Completion and Review', 'Completion', [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], 'SA 560, 570, 580'],
  ['final-p3', 'G1', 7, 0, 'Reporting', 'Reporting (incl. CARO)', 'Reporting & CARO', [10, 12, 10, 12, 10, 12, 10, 12, 10, 12], 'SA 700–720 & CARO 2020'],
  ['final-p3', 'G1', 8, 0, 'Assurance', 'Specialised Areas', 'SA 800 Series', [4, 6, 4, 6, 4, 6, 4, 6, 4, 6], 'SA 800, 805, 810'],
  ['final-p3', 'G1', 9, 0, 'Assurance', 'Related Services', 'SRS 4400/4410', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'SRS 4400 & SRS 4410'],
  ['final-p3', 'G1', 10, 0, 'Assurance', 'Review of Financial Information', 'SRE 2400/2410', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'SRE 2400 & SRE 2410'],
  ['final-p3', 'G1', 11, 0, 'Assurance', 'Prospective Financial Info & Other Assurance', 'SAE 3400/3402', [4, 4, 6, 4, 4, 6, 4, 4, 6, 4], 'SAE 3400, 3402, 3420'],
  ['final-p3', 'G1', 12, 0, 'Emerging', 'Digital Auditing and Assurance', 'Digital Audit', [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], 'Cyber, RPA & ITGCs'],
  ['final-p3', 'G1', 13, 0, 'Special Audit', 'Group Audits', 'Group Audits', [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], 'SA 600 & CFS audit'],
  ['final-p3', 'G1', 14, 0, 'Special Audit', 'Audit of Banks and NBFCs', 'Banks & NBFCs', [10, 10, 10, 10, 10, 10, 10, 10, 10, 10], 'IRAC, LFAR & NBFC ratios'],
  ['final-p3', 'G1', 15, 0, 'Special Audit', 'Overview of Audit of PSUs', 'PSU Audit', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'C&AG, propriety & performance'],
  ['final-p3', 'G1', 16, 0, 'Special Audit', 'Internal Audit', 'Internal Audit', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Sec 138 & SIA standards'],
  ['final-p3', 'G1', 17, 0, 'Emerging', 'Due Diligence, Investigation & Forensic', 'DD & Forensic', [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], 'Red flags & FAIS'],
  ['final-p3', 'G1', 18, 0, 'Emerging', 'SDG and ESG Assurance', 'ESG & BRSR', [6, 4, 6, 4, 6, 4, 6, 4, 6, 4], 'BRSR Core & 9 principles'],
  ['final-p3', 'G1', 19, 0, 'Ethics', 'Professional Ethics & Liabilities of Auditors', 'Prof. Ethics', [16, 14, 16, 14, 16, 14, 16, 14, 16, 14], 'CA Act Schedules I & II'],

  // Paper 4: Direct Tax & Intl. Tax (final-p4, G2) — 28 official chapters
  ['final-p4', 'G2', 1, 0, 'Direct Tax', 'Basic Concepts', 'DT Basics', [2, 0, 2, 0, 2, 0, 2, 2, 0, 2], 'Rates, surcharge & Sec 115BAA'],
  ['final-p4', 'G2', 2, 0, 'Direct Tax', 'Incomes Not Forming Part of Total Income', 'Exemptions', [2, 2, 2, 0, 2, 2, 2, 0, 2, 2], 'Sec 10 & Sec 10AA'],
  ['final-p4', 'G2', 3, 0, 'Direct Tax', 'Profits and Gains of Business or Profession', 'PGBP', [12, 14, 12, 14, 12, 14, 12, 14, 12, 14], 'Sec 28–44DB · 14m comp. Q'],
  ['final-p4', 'G2', 4, 0, 'Direct Tax', 'Capital Gains', 'Capital Gains', [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], 'Slump sale, demerger & buyback'],
  ['final-p4', 'G2', 5, 0, 'Direct Tax', 'Income from Other Sources', 'Other Sources', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'Sec 56(2) & deemed dividend'],
  ['final-p4', 'G2', 6, 0, 'Direct Tax', 'Clubbing of Income', 'Clubbing', [2, 0, 2, 2, 0, 2, 2, 0, 2, 2], 'Sec 60–64 cross transfers'],
  ['final-p4', 'G2', 7, 0, 'Direct Tax', 'Aggregation, Set-Off & Carry Forward of Losses', 'Set-Off Losses', [2, 3, 2, 3, 2, 3, 2, 3, 2, 3], 'Sec 72A, 79 closely held'],
  ['final-p4', 'G2', 8, 0, 'Direct Tax', 'Deductions from Gross Total Income', 'Deductions', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], '80JJAA, 80M & 80IA–IE'],
  ['final-p4', 'G2', 9, 0, 'Direct Tax', 'Assessment of Various Entities', 'Entities & MAT', [10, 10, 10, 10, 10, 10, 10, 10, 10, 10], 'MAT 115JB, AMT, firms & REIT'],
  ['final-p4', 'G2', 10, 0, 'Direct Tax', 'Assessment of Trusts & Political Parties', 'Trusts & Exit Tax', [6, 8, 6, 8, 6, 8, 6, 8, 6, 8], 'Sec 11–13 & 115TD exit tax'],
  ['final-p4', 'G2', 11, 0, 'Direct Tax', 'Tax Planning, Tax Avoidance and Tax Evasion', 'Tax Planning', [2, 0, 2, 2, 0, 2, 0, 2, 2, 0], 'GAAR vs SAAR basics'],
  ['final-p4', 'G2', 12, 0, 'Direct Tax', 'Taxation of Digital Transactions', 'Digital Tax', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'VDA 115BBH & equalisation'],
  ['final-p4', 'G2', 13, 0, 'Direct Tax', 'Deduction, Collection and Recovery of Tax', 'TDS / TCS', [6, 8, 6, 8, 6, 8, 6, 8, 6, 8], 'Sec 194–195 & 206C'],
  ['final-p4', 'G2', 14, 0, 'Direct Tax', 'Income Tax Authorities', 'IT Authorities', [2, 2, 0, 2, 2, 0, 2, 2, 2, 0], 'Sec 116–136 jurisdiction'],
  ['final-p4', 'G2', 15, 0, 'Direct Tax', 'Assessment Procedure', 'Assessment Proc.', [6, 6, 8, 6, 6, 8, 6, 6, 8, 6], 'Sec 143(3), 147–151 & faceless'],
  ['final-p4', 'G2', 16, 0, 'Direct Tax', 'Appeals and Revision', 'Appeals & Rev.', [4, 6, 4, 6, 4, 6, 4, 6, 4, 6], 'CIT(A), ITAT, Sec 263/264'],
  ['final-p4', 'G2', 17, 0, 'Direct Tax', 'Dispute Resolution', 'Dispute Res.', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'DRC Sec 245MA & DRP 144C'],
  ['final-p4', 'G2', 18, 0, 'Direct Tax', 'Miscellaneous Provisions', 'Misc. DT', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'Sec 269SS/ST/T & 281B'],
  ['final-p4', 'G2', 19, 0, 'Direct Tax', 'GAAR, Penalties and Offences', 'GAAR & Penalties', [4, 4, 6, 4, 4, 6, 4, 4, 6, 4], 'Sec 95–102 & 270A'],
  ['final-p4', 'G2', 20, 0, 'Direct Tax', 'Tax Audit and Ethical Compliances', 'Tax Audit 44AB', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Form 3CD & ethical clauses'],
  ['final-p4', 'G2', 21, 0, 'Intl. Tax', 'Non-Resident Taxation', 'NR Taxation', [10, 10, 12, 10, 10, 12, 10, 10, 12, 10], 'Sec 9, 115A, 195 & POEM'],
  ['final-p4', 'G2', 22, 0, 'Intl. Tax', 'Double Taxation Relief (DTAA)', 'DTAA Relief', [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], 'Sec 90/91 & FTC Rule 128'],
  ['final-p4', 'G2', 23, 0, 'Intl. Tax', 'Advance Rulings', 'Advance Rulings', [2, 4, 2, 4, 2, 4, 2, 4, 2, 4], 'BAR Sec 245N–245W'],
  ['final-p4', 'G2', 24, 0, 'Intl. Tax', 'Transfer Pricing', 'Transfer Pricing', [10, 12, 10, 12, 10, 12, 10, 12, 10, 12], 'Sec 92–92F, ALP, APA & Sec 94B'],
  ['final-p4', 'G2', 25, 0, 'Intl. Tax', 'Fundamentals of BEPS', 'BEPS', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Action plans & MLI'],
  ['final-p4', 'G2', 26, 0, 'Intl. Tax', 'Application & Interpretation of Tax Treaties', 'Tax Treaties', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'Vienna Convention & PE'],
  ['final-p4', 'G2', 27, 0, 'Intl. Tax', 'Overview of Model Tax Conventions', 'Model Tax Conv.', [4, 2, 4, 2, 4, 2, 4, 2, 4, 2], 'OECD vs UN articles'],
  ['final-p4', 'G2', 28, 0, 'Intl. Tax', 'Latest Developments in International Taxation', 'Pillar 2 & Intl.', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'GloBE Pillar Two updates'],

  // Paper 5: Indirect Tax (final-p5, G2) — 32 official chapters (24 GST + 8 Customs/FTP)
  ['final-p5', 'G2', 1, 0, 'GST', 'Supply under GST', 'Supply', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Sec 7 & Sch I–III'],
  ['final-p5', 'G2', 2, 0, 'GST', 'Charge of GST (incl. Reverse Charge)', 'Charge & RCM', [5, 5, 5, 5, 5, 5, 5, 5, 5, 5], 'Sec 9(3)/9(5) & comp.'],
  ['final-p5', 'G2', 3, 0, 'GST', 'Place of Supply', 'Place of Supply', [8, 8, 10, 8, 8, 10, 8, 8, 10, 8], 'IGST Sec 10–13'],
  ['final-p5', 'G2', 4, 0, 'GST', 'Exemptions from GST', 'Exemptions', [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], 'Healthcare, edu & govt svc'],
  ['final-p5', 'G2', 5, 0, 'GST', 'Time of Supply', 'Time of Supply', [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], 'Sec 12–14 rate change'],
  ['final-p5', 'G2', 6, 0, 'GST', 'Value of Supply', 'Value of Supply', [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], 'Sec 15 & Rules 27–35'],
  ['final-p5', 'G2', 7, 0, 'GST', 'Input Tax Credit (ITC)', 'ITC Rules 42/43', [12, 12, 12, 12, 12, 12, 12, 12, 12, 12], 'Sec 16–21, Rule 42/43, ISD'],
  ['final-p5', 'G2', 8, 0, 'GST', 'Registration', 'Registration', [3, 4, 3, 4, 3, 4, 3, 4, 3, 4], 'Sec 22–30 & revocation'],
  ['final-p5', 'G2', 9, 0, 'GST', 'Tax Invoice, Credit and Debit Notes', 'Invoice & CN/DN', [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], 'Sec 31–34 & e-invoicing'],
  ['final-p5', 'G2', 10, 0, 'GST', 'Accounts and Records; E-Way Bill', 'Accounts & EWB', [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], 'Sec 35–36 & Rule 138'],
  ['final-p5', 'G2', 11, 0, 'GST', 'Payment of Tax', 'Tax Payment', [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], 'Sec 49–50 & Rule 86B'],
  ['final-p5', 'G2', 12, 0, 'GST', 'Electronic Commerce Transactions', 'E-Commerce', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'Sec 52 TCS & 9(5) ECO'],
  ['final-p5', 'G2', 13, 0, 'GST', 'Returns under GST', 'Returns', [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], 'GSTR-1/3B/9 & IMS'],
  ['final-p5', 'G2', 14, 0, 'GST', 'Import and Export under GST', 'Import / Export', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Zero-rated LUT & OIDAR'],
  ['final-p5', 'G2', 15, 0, 'GST', 'Refunds under GST', 'Refunds', [6, 6, 8, 6, 6, 8, 6, 6, 8, 6], 'Sec 54 & Rule 89(4)/(5)'],
  ['final-p5', 'G2', 16, 0, 'GST', 'Job Work', 'Job Work', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'Sec 143 time limits'],
  ['final-p5', 'G2', 17, 0, 'GST', 'Assessment and Audit', 'Assess. & Audit', [3, 4, 3, 4, 3, 4, 3, 4, 3, 4], 'Sec 59–66 provisional & audit'],
  ['final-p5', 'G2', 18, 0, 'GST', 'Inspection, Search, Seizure and Arrest', 'Search & Arrest', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'Sec 67–72 powers'],
  ['final-p5', 'G2', 19, 0, 'GST', 'Demands and Recovery', 'Demands (73/74)', [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], 'Sec 73, 74, 74A & 75'],
  ['final-p5', 'G2', 20, 0, 'GST', 'Liability to Pay in Certain Cases', 'Special Liab.', [2, 0, 2, 2, 0, 2, 2, 0, 2, 2], 'Sec 85–94 directors & firms'],
  ['final-p5', 'G2', 21, 0, 'GST', 'Offences, Penalties and Ethical Aspects', 'Offences & Pen.', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Sec 122–138 compounding'],
  ['final-p5', 'G2', 22, 0, 'GST', 'Appeals and Revision', 'GST Appeals', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Sec 107–121 pre-deposit'],
  ['final-p5', 'G2', 23, 0, 'GST', 'Advance Ruling', 'Advance Ruling', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'Sec 95–106 AAR & AAAR'],
  ['final-p5', 'G2', 24, 0, 'GST', 'Miscellaneous Provisions', 'Misc. GST', [2, 0, 2, 0, 2, 2, 0, 2, 2, 0], 'Sec 144–174 anti-profiteer'],
  ['final-p5', 'G2', 1, 0, 'Customs & FTP', 'Levy of and Exemptions from Customs Duty', 'Customs Levy', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Sec 12–25 remission & pilfer'],
  ['final-p5', 'G2', 2, 0, 'Customs & FTP', 'Types of Duty', 'Types of Duty', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'BCD, SWS, IGST, ADD & safeguard'],
  ['final-p5', 'G2', 3, 0, 'Customs & FTP', 'Classification of Imported & Export Goods', 'Classification', [2, 2, 0, 2, 2, 2, 0, 2, 2, 2], 'GIR Rules 1–6'],
  ['final-p5', 'G2', 4, 0, 'Customs & FTP', 'Valuation under the Customs Act, 1962', 'Customs Val.', [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], 'Sec 14 & CVR Rules 3–10'],
  ['final-p5', 'G2', 5, 0, 'Customs & FTP', 'Importation and Exportation Procedures', 'Import/Export Proc', [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], 'Baggage, postal & bill of entry'],
  ['final-p5', 'G2', 6, 0, 'Customs & FTP', 'Warehousing', 'Warehousing', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 'Sec 57–73 interest & removal'],
  ['final-p5', 'G2', 7, 0, 'Customs & FTP', 'Customs Refund & Duty Drawback', 'Customs Refund', [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], 'Sec 27, 74 & 75 drawback'],
  ['final-p5', 'G2', 8, 0, 'Customs & FTP', 'Foreign Trade Policy (FTP 2023)', 'FTP 2023', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4], 'Advance Auth, EPCG & RoDTEP'],

  // Paper 6: Integrated Business Solutions (final-p6, G2) — 8 case clusters
  ['final-p6', 'G2', 1, 0, 'Case Cluster', 'FR + Audit Integrated Cases', 'FR + Audit Cases', [20, 25, 25, 25, 20, 25, 25, 20, 25, 25], 'Ind AS + SA + CARO'],
  ['final-p6', 'G2', 2, 0, 'Case Cluster', 'DT + IDT Tax Planning Cases', 'DT + IDT Cases', [20, 20, 20, 25, 25, 20, 20, 25, 20, 20], 'Income Tax + GST + Customs'],
  ['final-p6', 'G2', 3, 0, 'Case Cluster', 'AFM, Valuation & M&A Cases', 'AFM + M&A Cases', [20, 20, 20, 15, 20, 20, 20, 20, 20, 20], 'M&A, Forex + Ind AS 103'],
  ['final-p6', 'G2', 4, 0, 'Case Cluster', 'Corp. Law, SEBI & IBC Cases', 'Law & IBC Cases', [15, 15, 15, 15, 15, 15, 15, 15, 15, 15], 'Cos Act, FEMA, IBC & SEBI'],
  ['final-p6', 'G2', 5, 0, 'Case Cluster', 'SCMPE, Pricing & KPI Cases', 'SCMPE Cases', [15, 10, 15, 15, 15, 15, 15, 15, 15, 15], 'Costing, transfer price & KPIs'],
  ['final-p6', 'G2', 6, 0, 'Case Cluster', 'Intl. Tax, TP & FEMA Cases', 'Intl. Tax Cases', [15, 15, 10, 15, 10, 10, 10, 15, 10, 10], 'DTAA, TP & cross-border'],
  ['final-p6', 'G2', 7, 0, 'Case Cluster', 'ESG, BRSR & Governance Cases', 'ESG & Gov Cases', [10, 10, 10, 10, 10, 10, 10, 10, 10, 10], 'BRSR Core & ethics'],
  ['final-p6', 'G2', 8, 0, 'Case Cluster', 'Strategy, Risk & Digital Cases', 'Strategy Cases', [10, 10, 10, 5, 10, 10, 10, 5, 10, 10], 'Strategic risk & digital'],
];

export const CA_FINAL_TOPICS: Topic[] = buildFinalChapters(FINAL_CHAPTER_ROWS);
