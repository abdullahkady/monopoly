import { useId } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useCreateRoomModel } from '../../../core';
import { RuleEditor } from '../rules/RuleEditor';
import { Button } from '../ui/Button';
import { Card, Field, Switch, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import styles from './HomeCards.module.css';

export function CreateRoomCard() {
  const m = useCreateRoomModel();
  const nameId = useId();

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
          <TextInput id={nameId} value={m.name} onChange={(e) => m.setName(e.target.value)} placeholder={m.placeholder} maxLength={40} />
        </Field>
        <Switch checked={m.isPublic} onChange={m.setIsPublic} label="List publicly" description="Anyone can find and join it from the home page. Private rooms are join-by-code only." />

        <button type="button" className={styles.disclosure} onClick={m.toggleRules} aria-expanded={m.showRules}>
          <span>
            House rules
            <span className={styles.disclosureMeta}>
              {m.rulesMeta}
            </span>
          </span>
          <Icon name="chevronDown" size={18} style={{ transform: m.showRules ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
        </button>
        <AnimatePresence initial={false}>
          {m.showRules && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              style={{ overflow: 'hidden' }}
            >
              <div className={styles.rulesBox}>
                <RuleEditor editor={m.rules} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <Button variant="primary" size="lg" block onClick={m.create} iconRight="arrowRight">
          Create room
        </Button>
      </div>
    </Card>
  );
}
