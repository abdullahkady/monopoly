import { useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { createRoom, useAppNavigation, useNotices, useRulesDraft, useSession } from '../../../core';
import { RuleEditor } from '../rules/RuleEditor';
import { Button } from '../ui/Button';
import { Card, Field, Switch, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import styles from './HomeCards.module.css';

export function CreateRoomCard() {
  const { displayName } = useSession();
  const nav = useAppNavigation();
  const { push } = useNotices();
  const rules = useRulesDraft();
  const [name, setName] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const nameId = useId();
  const placeholder = displayName.trim() ? `${displayName.trim()}'s game` : 'Friday night Monopoly';

  const create = async () => {
    const res = await createRoom({ name: name.trim() || placeholder, isPublic, rules: rules.overrides });
    if (res.ok) nav.goToRoom(res.data.code);
    else push({ level: 'warn', message: res.error });
  };

  return (
    <Card className={styles.card}>
      <div className={styles.cardHead}>
        <span className={styles.cardIcon} data-tone="accent">
          <Icon name="plus" />
        </span>
        <div>
          <h2 className={styles.cardTitle}>New game</h2>
          <p className={styles.cardSub}>Create a room, then add players and bots.</p>
        </div>
      </div>

      <div className={styles.stack}>
        <Field label="Room name" htmlFor={nameId}>
          <TextInput id={nameId} value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} maxLength={40} />
        </Field>
        <Switch checked={isPublic} onChange={setIsPublic} label="List publicly" description="Anyone can find and join it from the home page. Private rooms are join-by-code only." />

        <button type="button" className={styles.disclosure} onClick={() => setShowRules((s) => !s)} aria-expanded={showRules}>
          <span>
            House rules
            <span className={styles.disclosureMeta}>
              {rules.isOfficial ? 'Official rules' : `${rules.diffs.length} change${rules.diffs.length === 1 ? '' : 's'}`}
            </span>
          </span>
          <Icon name="chevronDown" size={18} style={{ transform: showRules ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
        </button>
        <AnimatePresence initial={false}>
          {showRules && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              style={{ overflow: 'hidden' }}
            >
              <div className={styles.rulesBox}>
                <RuleEditor editor={rules} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <Button variant="primary" size="lg" block onClick={create} iconRight="arrowRight">
          Create room
        </Button>
      </div>
    </Card>
  );
}
