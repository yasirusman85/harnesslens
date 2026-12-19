import type { Finding, ScanResult } from '../types.js';

interface SarifRule {
  id: string;
  name: string;
  shortDescription: { text: string };
}

function sarifLevel(level: Finding['level']): string {
  if (level === 'error') {
    return 'error';
  }
  if (level === 'warning') {
    return 'warning';
  }
  return 'note';
}

export function renderSarif(result: ScanResult, findings: Finding[] = result.findings): string {
  const rules: SarifRule[] = [];
  const ruleIndex = new Map<string, number>();

  for (const item of findings) {
    if (!ruleIndex.has(item.id)) {
      ruleIndex.set(item.id, rules.length);
      rules.push({
        id: item.id,
        name: item.id.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        shortDescription: { text: item.title }
      });
    }
  }

  const sarif = {
    version: '2.1.0',
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    runs: [
      {
        tool: {
          driver: {
            name: 'HarnessLens',
            version: result.version,
            informationUri: 'https://github.com/yasirusman85/harnesslens',
            rules
          }
        },
        results: findings.map((item) => ({
          ruleId: item.id,
          ruleIndex: ruleIndex.get(item.id) ?? 0,
          level: sarifLevel(item.level),
          message: { text: `${item.title}: ${item.detail}` },
          properties: {
            category: item.category,
            verification: item.verification,
            agent: item.agent ?? null
          },
          locations: item.path
            ? [
                {
                  physicalLocation: {
                    artifactLocation: { uri: item.path },
                    region: { startLine: item.line ?? 1 }
                  }
                }
              ]
            : []
        }))
      }
    ]
  };

  return `${JSON.stringify(sarif, null, 2)}\n`;
}
