import type { CategoryScore, Finding, FindingCategory, FindingCounts, Scorecard } from './types.js';

const CATEGORIES: FindingCategory[] = [
  'config',
  'instructions',
  'skills',
  'hooks',
  'mcp',
  'security',
  'context'
];

export function countFindings(findings: Finding[]): FindingCounts {
  return findings.reduce<FindingCounts>(
    (counts, item) => {
      counts[item.level] += 1;
      counts.total += 1;
      return counts;
    },
    { error: 0, warning: 0, info: 0, total: 0 }
  );
}

export function computeScorecard(findings: Finding[]): Scorecard {
  const categories: CategoryScore[] = CATEGORIES.map((category) => {
    const deductions = findings.reduce((total, item) => {
      if (item.category !== category) {
        return total;
      }
      if (item.level === 'error') {
        return total + 12;
      }
      if (item.level === 'warning') {
        return total + 5;
      }
      return total;
    }, 0);

    return {
      category,
      deductions,
      score: Math.max(0, 100 - deductions)
    };
  });

  const overall = Math.round(
    categories.reduce((total, item) => total + item.score, 0) / categories.length
  );

  return { overall, categories };
}
