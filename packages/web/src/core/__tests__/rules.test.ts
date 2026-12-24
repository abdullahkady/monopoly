import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, RULE_DEFINITIONS, formatOfficialRuleValue, formatRuleValue, type RuleDefinition } from '../rules';

const def = (key: string): RuleDefinition => RULE_DEFINITIONS.find((d) => d.key === key)!;

describe('formatOfficialRuleValue', () => {
  it('drops a trailing "(official)" from select option labels', () => {
    expect(formatRuleValue(def('freeParking'), 'nothing')).toBe('Nothing happens (official)');
    expect(formatOfficialRuleValue(def('freeParking'))).toBe('Nothing happens');
    expect(formatOfficialRuleValue(def('bankruptcyToBank'))).toBe('Auction the property');
  });

  it('formats other rules like formatRuleValue', () => {
    expect(formatOfficialRuleValue(def('botDelayMs'))).toBe(formatRuleValue(def('botDelayMs'), DEFAULT_RULES.botDelayMs));
    expect(formatOfficialRuleValue(def('auctionsEnabled'))).toBe('On');
  });
});
