/**
 * House rules. Every field defaults to the official US Monopoly rule (DEFAULT_RULES).
 * RULE_DEFINITIONS drives the rule editor UI in every theme, so any new rule must be
 * added to both HouseRules and RULE_DEFINITIONS.
 */

export type FreeParkingMode = 'nothing' | 'pot';
export type IncomeTaxMode = 'flat' | 'choice';
export type BankruptcyToBankMode = 'auction' | 'return-unowned';

export interface HouseRules {
  // --- Money ---
  startingCash: number;
  goSalary: number;
  /** Landing exactly on GO pays goSalary * 2 instead of goSalary. */
  doubleSalaryOnExactGo: boolean;
  /** 'pot': taxes, card fees and jail fines go to a pot collected by whoever lands on Free Parking. */
  freeParking: FreeParkingMode;
  /** Amount the bank puts into the Free Parking pot each time it is emptied (0 = none). Only used when freeParking = 'pot'. */
  freeParkingSeed: number;
  incomeTaxAmount: number;
  /** 'choice': player chooses incomeTaxAmount or incomeTaxPercent% of net worth (classic pre-2008 rule). */
  incomeTaxMode: IncomeTaxMode;
  incomeTaxPercent: number;
  luxuryTaxAmount: number;

  // --- Buying & auctions ---
  /** When a player declines to buy, the property is auctioned to all players (including the decliner). */
  auctionsEnabled: boolean;
  /** Players may not buy property (or bid in auctions) until they have passed GO once. */
  noBuyingFirstLap: boolean;

  // --- Rent ---
  doubleRentOnUnimprovedMonopoly: boolean;
  /** Players in jail still collect rent. */
  collectRentInJail: boolean;

  // --- Building ---
  /** Houses must be built (and sold) evenly across a colour group. */
  evenBuild: boolean;
  /** Bank has a finite supply of houses and hotels (housing shortage rule). */
  limitedBuildings: boolean;
  totalHouses: number;
  totalHotels: number;
  /** Fraction of the build cost returned when selling buildings back to the bank. */
  buildingSellRatio: number;
  /** Players must own the full colour group with no mortgaged lots to build. Always true officially; exposed for completeness. */
  requireUnmortgagedGroupToBuild: boolean;

  // --- Mortgages ---
  /** Interest charged when unmortgaging, e.g. 0.10 = 10%. */
  mortgageInterestRate: number;
  /** Receiving a mortgaged property (trade / bankruptcy) costs the interest immediately, as per official rules. */
  mortgageTransferFee: boolean;

  // --- Jail ---
  jailFine: number;
  /** Max turns in jail; after the last failed doubles roll the fine is paid automatically. */
  maxJailTurns: number;
  threeDoublesGoToJail: boolean;

  // --- Management ---
  /** If true, building / mortgaging / trading is only allowed on your own turn. Official: any time. */
  manageOnlyOnOwnTurn: boolean;
  tradingEnabled: boolean;

  // --- Bankruptcy & end of game ---
  /** What happens to a bankrupt player's property when the creditor is the bank. */
  bankruptcyToBank: BankruptcyToBankMode;
  /** 0 = no limit. When the limit is reached the player with the highest net worth wins. */
  gameTimeLimitMinutes: number;
  /** 0 = off. Per-decision timer; on expiry the server lets the bot act for that player. */
  turnTimerSeconds: number;

  // --- Room behaviour (enforced by the server, not the engine) ---
  autoPauseOnDisconnect: boolean;
  /** Delay between bot actions, in milliseconds. */
  botDelayMs: number;
}

export const DEFAULT_RULES: HouseRules = {
  startingCash: 1500,
  goSalary: 200,
  doubleSalaryOnExactGo: false,
  freeParking: 'nothing',
  freeParkingSeed: 0,
  incomeTaxAmount: 200,
  incomeTaxMode: 'flat',
  incomeTaxPercent: 10,
  luxuryTaxAmount: 100,

  auctionsEnabled: true,
  noBuyingFirstLap: false,

  doubleRentOnUnimprovedMonopoly: true,
  collectRentInJail: true,

  evenBuild: true,
  limitedBuildings: true,
  totalHouses: 32,
  totalHotels: 12,
  buildingSellRatio: 0.5,
  requireUnmortgagedGroupToBuild: true,

  mortgageInterestRate: 0.1,
  mortgageTransferFee: true,

  jailFine: 50,
  maxJailTurns: 3,
  threeDoublesGoToJail: true,

  manageOnlyOnOwnTurn: false,
  tradingEnabled: true,

  bankruptcyToBank: 'auction',
  gameTimeLimitMinutes: 0,
  turnTimerSeconds: 0,

  autoPauseOnDisconnect: true,
  botDelayMs: 900,
};

export type RuleCategory =
  | 'Money'
  | 'Buying & auctions'
  | 'Rent'
  | 'Building'
  | 'Mortgages'
  | 'Jail'
  | 'Management'
  | 'End of game'
  | 'Room';

interface RuleDefinitionBase<K extends keyof HouseRules> {
  key: K;
  label: string;
  description: string;
  category: RuleCategory;
  /** Rule only applies when this predicate is true (used to hide dependent fields in the editor). */
  visibleWhen?: (rules: HouseRules) => boolean;
  /** Cannot be changed once the game has started (only in the lobby). */
  lockedDuringGame?: boolean;
}

export type RuleDefinition =
  | (RuleDefinitionBase<keyof HouseRules> & { type: 'boolean' })
  | (RuleDefinitionBase<keyof HouseRules> & { type: 'number'; min: number; max: number; step: number; unit?: '$' | '%' | 'min' | 's' | 'ms' | 'x' })
  | (RuleDefinitionBase<keyof HouseRules> & { type: 'select'; options: { value: string; label: string }[] });

export const RULE_DEFINITIONS: RuleDefinition[] = [
  { key: 'startingCash', type: 'number', min: 0, max: 10000, step: 50, unit: '$', category: 'Money', label: 'Starting cash', description: 'Money each player starts with.', lockedDuringGame: true },
  { key: 'goSalary', type: 'number', min: 0, max: 2000, step: 50, unit: '$', category: 'Money', label: 'GO salary', description: 'Collected each time you pass or land on GO.' },
  { key: 'doubleSalaryOnExactGo', type: 'boolean', category: 'Money', label: 'Double salary on GO', description: 'Landing exactly on GO pays double salary.' },
  { key: 'freeParking', type: 'select', options: [{ value: 'nothing', label: 'Nothing happens (official)' }, { value: 'pot', label: 'Jackpot of taxes and fees' }], category: 'Money', label: 'Free Parking', description: 'What happens when you land on Free Parking.' },
  { key: 'freeParkingSeed', type: 'number', min: 0, max: 2000, step: 50, unit: '$', category: 'Money', label: 'Free Parking seed money', description: 'The bank adds this to the jackpot every time it is collected.', visibleWhen: (r) => r.freeParking === 'pot' },
  { key: 'incomeTaxAmount', type: 'number', min: 0, max: 1000, step: 10, unit: '$', category: 'Money', label: 'Income Tax', description: 'Flat Income Tax amount.' },
  { key: 'incomeTaxMode', type: 'select', options: [{ value: 'flat', label: 'Flat amount (official)' }, { value: 'choice', label: 'Choose flat or % of net worth (classic)' }], category: 'Money', label: 'Income Tax mode', description: 'Whether players may pay a percentage of their net worth instead.' },
  { key: 'incomeTaxPercent', type: 'number', min: 0, max: 50, step: 1, unit: '%', category: 'Money', label: 'Income Tax percentage', description: 'Percentage of net worth paid when choosing the percentage option.', visibleWhen: (r) => r.incomeTaxMode === 'choice' },
  { key: 'luxuryTaxAmount', type: 'number', min: 0, max: 1000, step: 5, unit: '$', category: 'Money', label: 'Luxury Tax', description: 'Amount paid when landing on Luxury Tax.' },

  { key: 'auctionsEnabled', type: 'boolean', category: 'Buying & auctions', label: 'Auctions', description: 'Unbought property goes to auction when the player declines to buy it.' },
  { key: 'noBuyingFirstLap', type: 'boolean', category: 'Buying & auctions', label: 'No buying on first lap', description: 'Players must pass GO once before they can buy property.' },

  { key: 'doubleRentOnUnimprovedMonopoly', type: 'boolean', category: 'Rent', label: 'Double rent on full colour set', description: 'Owning a full colour group doubles rent on its unimproved lots.' },
  { key: 'collectRentInJail', type: 'boolean', category: 'Rent', label: 'Collect rent while in jail', description: 'Players in jail still collect rent.' },

  { key: 'evenBuild', type: 'boolean', category: 'Building', label: 'Even building', description: 'Houses must be built and sold evenly across a colour group.' },
  { key: 'limitedBuildings', type: 'boolean', category: 'Building', label: 'Limited houses and hotels', description: 'The bank only has a fixed number of houses and hotels (housing shortage).', lockedDuringGame: true },
  { key: 'totalHouses', type: 'number', min: 0, max: 200, step: 1, category: 'Building', label: 'Houses in bank', description: 'Total houses available.', visibleWhen: (r) => r.limitedBuildings, lockedDuringGame: true },
  { key: 'totalHotels', type: 'number', min: 0, max: 100, step: 1, category: 'Building', label: 'Hotels in bank', description: 'Total hotels available.', visibleWhen: (r) => r.limitedBuildings, lockedDuringGame: true },
  { key: 'buildingSellRatio', type: 'number', min: 0, max: 1, step: 0.05, unit: 'x', category: 'Building', label: 'Building resale value', description: 'Fraction of the build cost refunded when selling buildings back to the bank.' },
  { key: 'requireUnmortgagedGroupToBuild', type: 'boolean', category: 'Building', label: 'No building on mortgaged groups', description: 'You cannot build if any lot in the colour group is mortgaged.' },

  { key: 'mortgageInterestRate', type: 'number', min: 0, max: 1, step: 0.01, unit: 'x', category: 'Mortgages', label: 'Mortgage interest', description: 'Interest paid on top of the mortgage value when unmortgaging.' },
  { key: 'mortgageTransferFee', type: 'boolean', category: 'Mortgages', label: 'Interest on transferred mortgages', description: 'Receiving a mortgaged property in a trade or bankruptcy costs the interest immediately.' },

  { key: 'jailFine', type: 'number', min: 0, max: 500, step: 10, unit: '$', category: 'Jail', label: 'Jail fine', description: 'Cost to get out of jail.' },
  { key: 'maxJailTurns', type: 'number', min: 1, max: 10, step: 1, category: 'Jail', label: 'Max turns in jail', description: 'After this many failed doubles rolls you must pay the fine and move.' },
  { key: 'threeDoublesGoToJail', type: 'boolean', category: 'Jail', label: 'Three doubles go to jail', description: 'Rolling doubles three times in a row sends you to jail.' },

  { key: 'manageOnlyOnOwnTurn', type: 'boolean', category: 'Management', label: 'Manage only on your turn', description: 'Building, mortgaging and trading only on your own turn (official rules allow any time).' },
  { key: 'tradingEnabled', type: 'boolean', category: 'Management', label: 'Trading', description: 'Players can trade property, cash and cards.' },

  { key: 'bankruptcyToBank', type: 'select', options: [{ value: 'auction', label: 'Auction the property (official)' }, { value: 'return-unowned', label: 'Return it to the bank, unowned' }], category: 'End of game', label: 'Bankrupt to the bank', description: 'What happens to property when a player goes bankrupt to the bank.' },
  { key: 'gameTimeLimitMinutes', type: 'number', min: 0, max: 600, step: 5, unit: 'min', category: 'End of game', label: 'Game time limit', description: '0 = no limit. When time runs out, the richest player wins.' },
  { key: 'turnTimerSeconds', type: 'number', min: 0, max: 600, step: 5, unit: 's', category: 'End of game', label: 'Decision timer', description: '0 = off. If a player takes too long, the bot decides for them.' },

  { key: 'autoPauseOnDisconnect', type: 'boolean', category: 'Room', label: 'Auto-pause on disconnect', description: 'Pause the game when a human player disconnects.' },
  { key: 'botDelayMs', type: 'number', min: 0, max: 5000, step: 100, unit: 'ms', category: 'Room', label: 'Bot speed', description: 'Delay between bot actions.' },
];

/** Merge an untrusted partial override onto the defaults, dropping unknown keys and clamping values to their definitions. */
export function normalizeRules(input: unknown): HouseRules {
  const rules: HouseRules = { ...DEFAULT_RULES };
  if (!input || typeof input !== 'object') return rules;
  const src = input as Record<string, unknown>;
  const out = rules as unknown as Record<string, unknown>;
  for (const def of RULE_DEFINITIONS) {
    const value = src[def.key];
    if (value === undefined) continue;
    if (def.type === 'boolean' && typeof value === 'boolean') {
      out[def.key] = value;
    } else if (def.type === 'number' && typeof value === 'number' && Number.isFinite(value)) {
      out[def.key] = Math.min(def.max, Math.max(def.min, value));
    } else if (def.type === 'select' && typeof value === 'string' && def.options.some((o) => o.value === value)) {
      out[def.key] = value;
    }
  }
  return rules;
}
