import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from 'react';
import type { PlayerId, TokenId } from '@monopoly/engine';
import type { RoomCode, RoomMember, RoomSnapshot, Seat } from '@monopoly/protocol';
import { canStartGame, freeColors, freeTokens, MAX_SEATS, seatPermissions, suggestSeat, type SeatPermissions } from '../lobby';
import { controllerBadge, rulesBadge, type BadgeView } from '../lobbyView';
import { controlsSeat } from '../seats';
import { useActions, type ActionResult } from './useActions';
import { roomUrl, useAppNavigation } from './useNavigation';
import { useNotices } from './usePreferences';
import { useRoom } from './useRoom';
import { useRoomRules, type RulesEditor } from './useRulesEditor';
import { useSession } from './useSession';

export interface LobbyModel {
  room: RoomSnapshot;
  rules: RulesEditor;
  isHost: boolean;
  /** "Public room · 3 online". */
  subtitle: string;
  seatCount: string;
  /** Enough players to start (accent badge). */
  enoughSeats: boolean;
  full: boolean;
  members: { member: RoomMember; isMe: boolean; isHost: boolean }[];
  rulesBadge: BadgeView;
  rulesOpen: boolean;
  toggleRules(): void;
  showRules(): void;
  /** Start button state: label when startable, else why not. */
  canStart: boolean;
  startLabel: string | null;
  start(): ActionResult;
  leave(): Promise<void>;
  goHome(): void;
}

/** Lobby screen state; null until the room and its rules are known. */
export function useLobbyModel(code: RoomCode): LobbyModel | null {
  const { room, isHost } = useRoom(code);
  const { clientId } = useSession();
  const actions = useActions(code);
  const nav = useAppNavigation();
  const rules = useRoomRules(code);
  const [rulesOpen, setRulesOpen] = useState(false);
  if (!room || !rules) return null;

  const start = canStartGame(room, clientId);
  return {
    room,
    rules,
    isHost,
    subtitle: `${room.isPublic ? 'Public room' : 'Private room'} · ${room.members.filter((m) => m.connected).length} online`,
    seatCount: `${room.seats.length} / ${MAX_SEATS}`,
    enoughSeats: room.seats.length >= 2,
    full: room.seats.length >= MAX_SEATS,
    members: room.members.map((m) => ({ member: m, isMe: m.clientId === clientId, isHost: m.clientId === room.hostClientId })),
    rulesBadge: rulesBadge(rules),
    rulesOpen,
    toggleRules: () => setRulesOpen((o) => !o),
    showRules: () => setRulesOpen(true),
    canStart: start.ok,
    startLabel: start.ok ? `Start game · ${room.seats.length} players` : start.reason,
    start: actions.start,
    leave: async () => {
      const res = await actions.leave();
      if (res.ok) nav.goHome();
    },
    goHome: nav.goHome,
  };
}

export interface SeatRowModel {
  perms: SeatPermissions;
  controller: BadgeView;
  /** An open seat this device may take. */
  canTakeOpenSeat: boolean;
  take(): ActionResult;
  remove(): ActionResult;
  editing: boolean;
  startEditing(): void;
  stopEditing(): void;
}

export function useSeatRowModel(code: RoomCode, room: RoomSnapshot, seat: Seat): SeatRowModel {
  const { clientId } = useSession();
  const actions = useActions(code);
  const perms = seatPermissions(seat, room, clientId);
  const [editing, setEditing] = useState(false);
  return {
    perms,
    controller: controllerBadge(seat, room, clientId),
    canTakeOpenSeat: perms.canTake && seat.controller.kind === 'vacant',
    take: () => actions.assignSeat(seat.playerId, { kind: 'me' }),
    remove: () => actions.removeSeat(seat.playerId),
    editing,
    startEditing: () => perms.canEdit && setEditing(true),
    stopEditing: () => setEditing(false),
  };
}

/** Tokens and colours other seats already use (colours lower-cased). */
function takenBy(seats: Seat[]) {
  return { takenTokens: new Set<string>(seats.map((s) => s.token)), takenColors: new Set(seats.map((s) => s.color.toLowerCase())) };
}

export interface SeatEditorModel {
  name: string;
  setName(name: string): void;
  /** Saves a changed, non-empty name (on blur and when closing). */
  saveName(): void;
  /** Save the name, then close. */
  close(): void;
  takenTokens: Set<string>;
  takenColors: Set<string>;
  setToken(token: TokenId): ActionResult;
  setColor(color: string): ActionResult;
}

export function useSeatEditorModel(code: RoomCode, room: RoomSnapshot, seat: Seat, open: boolean, onClose: () => void): SeatEditorModel {
  const actions = useActions(code);
  const [name, setName] = useState(seat.name);
  useEffect(() => {
    if (open) setName(seat.name);
  }, [open, seat.name]);

  const saveName = () => {
    const n = name.trim();
    if (n && n !== seat.name) void actions.updateSeat(seat.playerId, { name: n });
  };
  return {
    name,
    setName,
    saveName,
    close: () => {
      saveName();
      onClose();
    },
    ...takenBy(room.seats.filter((s) => s.playerId !== seat.playerId)),
    setToken: (token) => actions.updateSeat(seat.playerId, { token }),
    setColor: (color) => actions.updateSeat(seat.playerId, { color }),
  };
}

export interface AddPlayerModel {
  name: string;
  setName(name: string): void;
  /** Selects the suggested name on the first focus only. */
  onNameFocus(e: FocusEvent<HTMLInputElement>): void;
  /** Chosen token / colour, swapped for a free one if someone else took it meanwhile. */
  token: TokenId;
  color: string;
  setToken(token: TokenId): void;
  setColor(color: string): void;
  takenTokens: Set<string>;
  takenColors: Set<string>;
  canSubmit: boolean;
  submit(e?: FormEvent): Promise<void>;
}

/** Hot-seat "add a player on this device": suggests a name, token and colour each time the sheet opens. */
export function useAddPlayerModel(code: RoomCode, room: RoomSnapshot, open: boolean, onClose: () => void): AddPlayerModel {
  const actions = useActions(code);
  const [draft, setDraft] = useState(() => suggestSeat(room.seats, { bot: false }));
  const [busy, setBusy] = useState(false);
  const selectedOnce = useRef(false);

  useEffect(() => {
    if (!open) return;
    setDraft(suggestSeat(room.seats, { bot: false }));
    selectedOnce.current = false;
    // Only re-suggest when the sheet opens, not when seats change while it's open.
  }, [open]);

  const { takenTokens, takenColors } = takenBy(room.seats);
  const token = takenTokens.has(draft.token) ? (freeTokens(room.seats)[0] ?? draft.token) : draft.token;
  const color = takenColors.has(draft.color.toLowerCase()) ? (freeColors(room.seats)[0] ?? draft.color) : draft.color;
  const name = draft.name.trim();

  return {
    name: draft.name,
    setName: (n) => setDraft((d) => ({ ...d, name: n })),
    onNameFocus: (e) => {
      if (selectedOnce.current) return;
      selectedOnce.current = true;
      e.currentTarget.select();
    },
    token,
    color,
    setToken: (t) => setDraft((d) => ({ ...d, token: t })),
    setColor: (c) => setDraft((d) => ({ ...d, color: c })),
    takenTokens,
    takenColors,
    canSubmit: !!name && !busy,
    submit: async (e) => {
      e?.preventDefault();
      if (!name || busy) return;
      setBusy(true);
      try {
        const res = await actions.addSeat({ name, token, color, bot: false });
        if (res.ok) onClose();
      } finally {
        setBusy(false);
      }
    },
  };
}

export interface AddSeatBarModel {
  /** This device already plays a seat: "Add player here" opens the hot-seat sheet. */
  hasSeat: boolean;
  humanLabel: string;
  addHuman(): ActionResult<{ playerId: PlayerId }> | void;
  addBot(): ActionResult<{ playerId: PlayerId }>;
  adding: boolean;
  closeAdding(): void;
}

export function useAddSeatBarModel(code: RoomCode, room: RoomSnapshot): AddSeatBarModel {
  const { clientId, displayName } = useSession();
  const actions = useActions(code);
  const hasSeat = room.seats.some((s) => controlsSeat(s, clientId));
  const [adding, setAdding] = useState(false);
  return {
    hasSeat,
    humanLabel: hasSeat ? 'Add player here' : `Join as ${displayName.trim() || 'player'}`,
    addHuman: () => {
      if (hasSeat) return setAdding(true);
      return actions.addSeat({ ...suggestSeat(room.seats, { bot: false, name: displayName }), bot: false });
    },
    addBot: () => actions.addSeat({ ...suggestSeat(room.seats, { bot: true }), bot: true }),
    adding,
    closeAdding: () => setAdding(false),
  };
}

export interface ShareLinkModel {
  url: string;
  /** "Copied" feedback for a moment after copying. */
  copied: boolean;
  /** The Web Share API is available. */
  canShare: boolean;
  copy(): Promise<void>;
  share(): Promise<void>;
}

export function useShareLink(code: RoomCode): ShareLinkModel {
  const { push } = useNotices();
  const [copied, setCopied] = useState(false);
  const url = roomUrl(code);
  return {
    url,
    copied,
    canShare: typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    copy: async () => {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } catch {
        push({ level: 'warn', message: `Copy failed — the link is ${url}` });
      }
    },
    share: async () => {
      try {
        await navigator.share({ title: 'Join my Monopoly game', text: `Room code ${code}`, url });
      } catch {
        // User cancelled the share sheet.
      }
    },
  };
}
