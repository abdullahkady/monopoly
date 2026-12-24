import { useState, type FormEvent } from 'react';
import { normalizeRoomCode } from '../format';
import { createRoom } from '../roomApi';
import { useAppNavigation } from './useNavigation';
import { useNotices, useRecentRooms } from './usePreferences';
import { useRoomList, type RoomListView } from './useRoomList';
import { useRulesDraft, type RulesEditor } from './useRulesEditor';
import { useSession } from './useSession';

export interface CreateRoomModel {
  name: string;
  setName(name: string): void;
  /** Used when the name is left empty ("Alex's game"). */
  placeholder: string;
  isPublic: boolean;
  setIsPublic(isPublic: boolean): void;
  rules: RulesEditor;
  /** "Official rules" / "2 changes". */
  rulesMeta: string;
  showRules: boolean;
  toggleRules(): void;
  create(): Promise<void>;
}

export function useCreateRoomModel(): CreateRoomModel {
  const { displayName } = useSession();
  const nav = useAppNavigation();
  const { push } = useNotices();
  const rules = useRulesDraft();
  const [name, setName] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const placeholder = displayName.trim() ? `${displayName.trim()}'s game` : 'Friday night Monopoly';
  return {
    name,
    setName,
    placeholder,
    isPublic,
    setIsPublic,
    rules,
    rulesMeta: rules.isOfficial ? 'Official rules' : `${rules.diffs.length} change${rules.diffs.length === 1 ? '' : 's'}`,
    showRules,
    toggleRules: () => setShowRules((s) => !s),
    create: async () => {
      const res = await createRoom({ name: name.trim() || placeholder, isPublic, rules: rules.overrides });
      if (res.ok) nav.goToRoom(res.data.code);
      else push({ level: 'warn', message: res.error });
    },
  };
}

export interface JoinCodeModel {
  code: string;
  /** Keeps only letters, upper-cased, at most 5. */
  setCode(text: string): void;
  valid: boolean;
  submit(e: FormEvent): void;
}

export function useJoinCodeModel(): JoinCodeModel {
  const nav = useAppNavigation();
  const [code, setCode] = useState('');
  const valid = normalizeRoomCode(code);
  return {
    code,
    setCode: (text) => setCode(text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5)),
    valid: !!valid,
    submit: (e) => {
      e.preventDefault();
      if (valid) nav.goToRoom(valid);
    },
  };
}

/** Public rooms worth joining: not finished and not already in "Your rooms". */
export function usePublicRooms(): RoomListView {
  const { rooms, loading, error, refresh } = useRoomList();
  const { recent } = useRecentRooms();
  const mine = new Set(recent.map((r) => r.code));
  return { rooms: rooms.filter((r) => !mine.has(r.code) && r.status !== 'finished'), loading, error, refresh };
}
