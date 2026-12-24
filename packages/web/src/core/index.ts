/**
 * Public API of the theme-agnostic core. Themes import ONLY from here (never from
 * another theme, never from socket.io directly). See docs in each module.
 */

// Contract
export type { ThemeDefinition, ThemeId } from './theme';
export { THEME_CHOICES, type ThemeChoice } from './themes';

// Routing context
export { RoomCodeProvider, useRoomCode } from './roomContext';
export { useAppNavigation, roomUrl, type AppNavigation } from './hooks/useNavigation';

// Session, connection, preferences
export { useSession, useConnection, type SessionInfo, type ConnectionInfo } from './hooks/useSession';
export {
  useThemePreference,
  useColorScheme,
  useReducedMotion,
  useRecentRooms,
  useNotices,
  type ThemePreference,
  type ColorSchemeView,
  type RecentRoomsView,
  type NoticesView,
} from './hooks/usePreferences';
export type { ConnectionStatus, ColorSchemePreference, Notice, RecentRoom } from './store';

// Rooms
export { createRoom, joinRoom, leaveRoom, listRooms, type CreateRoomParams } from './roomApi';
export { useRoom, type RoomView, type RoomStatus } from './hooks/useRoom';
export { useRoomList, type RoomListView } from './hooks/useRoomList';
export { useActions, type RoomActions, type ActionResult } from './hooks/useActions';
export { useRulesDraft, useRoomRules, type RulesEditor } from './hooks/useRulesEditor';
export {
  MAX_SEATS,
  MIN_SEATS,
  PLAYER_COLORS,
  TOKENS,
  freeTokens,
  freeColors,
  suggestSeat,
  seatPermissions,
  canStartGame,
  type SeatPermissions,
} from './lobby';

// Game
export { useGame, type GameView } from './hooks/useGame';
export { useLegal } from './hooks/useLegal';
export { useAuction, type AuctionView } from './hooks/useAuction';
export { useTradeBuilder, type TradeBuilder } from './hooks/useTradeBuilder';
export { useCountdown, useRoomTimers, type Countdown, type RoomTimers } from './hooks/useCountdown';
export {
  useLiveEvents,
  useEventFeed,
  useDice,
  useCardReveal,
  type EventFeedOptions,
  type DiceView,
  type CardView,
  type CardRevealView,
} from './hooks/useLiveEvents';
export { useAnimatedPositions, type AnimatedPositions, type AnimatedPositionsOptions } from './hooks/useAnimatedPositions';
export {
  deriveSeatContext,
  controlsSeat,
  seatTakeovers,
  type SeatContext,
  type SeatContextInput,
  type SeatTakeover,
  type SeatTakeoverInput,
  type SeatTakeoverReason,
} from './seats';
export { useSeatTakeovers, type SeatTakeoversView } from './hooks/useSeatTakeovers';
export { useTakeSeat, useSpectatorModel, type SpectatorModel } from './hooks/useTakeSeat';
export { GameUiProvider, useGameUi, type GameUi, type GamePanel } from './gameUi';
export {
  decisionShape,
  actionBarHeadline,
  describeTurn,
  type ActionBarHeadline,
  type ActionBarHeadlineInput,
  type TurnDecision,
} from './turnActions';
export {
  useActionBarModel,
  useTurnActionsModel,
  useManageTradeModel,
  useSeatSwitcher,
  type ActionBarModel,
  type TurnActionsModel,
  type ManageTradeModel,
  type SeatSwitcherModel,
} from './hooks/useActionBar';
export {
  playerOrder,
  seatBadges,
  ownershipStrip,
  type BadgeTone,
  type SeatBadge,
  type OwnershipStripGroup,
} from './playerPanel';
export {
  usePlayerListModel,
  usePlayerCardModel,
  useEventLogModel,
  useGameHeaderModel,
  type PlayerListModel,
  type PlayerCardModel,
  type EventLogLine,
  type GameHeaderModel,
} from './hooks/usePanels';
export {
  describeSpace,
  rentStatus,
  titleDeedContext,
  propertyActionOptions,
  pauseReason,
  seatsNeedingHelp,
  seatStatus,
  type PropertyActionKind,
} from './gameDialogs';
export {
  useGameDialogsModel,
  useAuctionSheetModel,
  useMenuModel,
  type GameDialogsModel,
  type AuctionSheetModel,
  type MenuModel,
} from './hooks/useGameDialogs';
export {
  useTradeComposerModel,
  useOpenTrades,
  useTradeCardModel,
  type TradeComposerModel,
  type TradeSideEditor,
  type TradeCardModel,
} from './hooks/useTradeDialogs';
export {
  useManageSheetModel,
  usePropertyActions,
  useSpaceSheetModel,
  useMortgageDecisionModel,
  type ManageSheetModel,
  type SpaceSheetModel,
  type OwnableSpaceInfo,
  type MortgageDecisionModel,
} from './hooks/usePropertyDialogs';
export {
  usePauseOverlayModel,
  useSeatFixModel,
  useGameOverModel,
  useHandoffModel,
  useTimedCardReveal,
  type PauseOverlayModel,
  type SeatFixModel,
  type GameOverModel,
} from './hooks/useOverlays';
export {
  controllerBadge,
  roomStatusBadge,
  roomPlayersMeta,
  rulesBadge,
  ruleControl,
  ruleField,
  type BadgeView,
  type RuleControlView,
  type RuleField,
} from './lobbyView';
export {
  useLobbyModel,
  useSeatRowModel,
  useSeatEditorModel,
  useAddPlayerModel,
  useAddSeatBarModel,
  useShareLink,
  type LobbyModel,
  type SeatRowModel,
  type SeatEditorModel,
  type AddPlayerModel,
  type AddSeatBarModel,
  type ShareLinkModel,
} from './hooks/useLobby';
export {
  useCreateRoomModel,
  useJoinCodeModel,
  usePublicRooms,
  type CreateRoomModel,
  type JoinCodeModel,
} from './hooks/useHome';
export { useTapGuard, isStrayTap, DOUBLE_TAP_MS } from './hooks/useTapGuard';

// Headless UI behaviour (themes own the markup)
export { useDialog, DIALOG_AUTOFOCUS, type DialogOptions, type DialogBehaviour } from './hooks/useDialog';
export { useConfirmState, type ConfirmState, type ConfirmRequest, type AskConfirm } from './hooks/useConfirm';
export { usePendingAction, type PendingAction } from './hooks/usePendingAction';
export { useNumberField, type NumberField, type NumberFieldOptions } from './hooks/useNumberField';
export {
  clampNumber,
  parseNumberInput,
  numberInputText,
  stepNumber,
  PERCENT_FORMAT,
  type NumberFormat,
  type NumberRange,
} from './numberField';
export {
  createTradeDraft,
  tradeDraftReducer,
  validateTradeDraft,
  tradeDraftToAction,
  tradeFromPerspective,
  isSideEmpty,
  emptySide,
  type TradeDraft,
  type TradeDraftAction,
  type TradeLimits,
  type TradeSide,
  type TradeStep,
} from './trade';
export {
  standings,
  raisableCash,
  debtGuidance,
  propertyOnOffer,
  currentRent,
  utilityMultiplier,
  playerById,
  activePlayers,
  calculateRent,
  netWorth,
  ownsFullGroup,
  type Standing,
  type DebtGuidance,
} from './selectors';

// Board data & geometry
export {
  BOARD,
  COLOR_GROUPS,
  isOwnable,
  RAILROAD_RENTS,
  UTILITY_MULTIPLIERS,
  SPACE_SHORT_NAMES,
  PROPERTY_GROUP_ORDER,
  getSpaceSafe,
  spaceName,
  spaceShortName,
  spaceBandColor,
  spaceAccentColor,
  ownableSpace,
  propertyState,
  propertiesByGroup,
  ownedSpaces,
  groupSpaces,
  groupKeyOf,
  groupLabel,
  groupColor,
  unmortgageCost,
  mortgageInterest,
  buildingSellValue,
  type PropertyGroupKey,
  type PropertyGroupView,
} from './board';
export {
  spacePlacement,
  SPACE_PLACEMENTS,
  spaceRect,
  spaceUnit,
  tokenPoint,
  walkPath,
  boardGridTemplate,
  BOARD_SIZE,
  GRID_CELLS,
  DEFAULT_CORNER_RATIO,
  type BoardSide,
  type SpacePlacement,
  type Rect,
  type Point,
} from './boardLayout';
export { GROUP_COLORS, GROUP_LABELS, GROUP_ORDER, BOARD_COLORS, readableTextColor } from './colors';

// Text
export { formatEvent, EVENT_ICON_EMOJI, type EventLine, type EventTone, type EventIcon } from './formatEvent';
export {
  formatMoney,
  formatMoneyDelta,
  formatDuration,
  formatRelativeTime,
  ordinal,
  plural,
  joinNames,
  tokenInfo,
  tokenEmoji,
  normalizeRoomCode,
  initials,
} from './format';
export {
  DEFAULT_RULES,
  RULE_DEFINITIONS,
  groupRules,
  formatRuleValue,
  formatOfficialRuleValue,
  ruleDiffs,
  isOfficialRules,
  rulesOverrides,
  coerceRuleNumber,
  type RuleGroup,
  type RuleDiff,
  type HouseRules,
  type RuleCategory,
  type RuleDefinition,
} from './rules';

// Engine & protocol types themes commonly need
export type {
  AuctionState,
  ColorGroup,
  DeckId,
  GameEvent,
  GameStateView,
  LegalActions,
  OwnableSpace,
  Player,
  PlayerId,
  PropertyState,
  PublicGameState,
  Space,
  SpaceIndex,
  StreetSpace,
  TokenId,
  TradeOffer,
  TradeOfferSide,
  TurnPhase,
} from '@monopoly/engine';
export type { RoomCode, RoomMember, RoomSnapshot, RoomSummary, Seat, SeatAssignTarget, PauseInfo } from '@monopoly/protocol';
