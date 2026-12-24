import { useState } from 'react';
import { formatOfficialRuleValue, type HouseRules, type RuleDefinition, type RulesEditor } from '../../../core';
import { Segmented, Stepper, Switch } from '../ui/controls';
import { Icon } from '../ui/Icon';
import styles from './RuleEditor.module.css';

const PERCENT = { toInput: (v: number) => Math.round(v * 100), fromInput: (v: number) => v / 100 };

function RuleControl({ def, editor }: { def: RuleDefinition; editor: RulesEditor }) {
  const value = editor.rules[def.key];
  const set = (v: unknown) => editor.set(def.key, v as HouseRules[typeof def.key]);
  const disabled = editor.readOnly || editor.isLocked(def.key);

  if (def.type === 'boolean') {
    return <Switch checked={!!value} onChange={set} label={def.label} description={def.description} disabled={disabled} />;
  }
  return (
    <div className={styles.row}>
      <div className={styles.text}>
        <span className={styles.label}>{def.label}</span>
        <span className={styles.description}>{def.description}</span>
      </div>
      <div className={styles.control}>
        {def.type === 'select' ? (
          def.options.length <= 2 ? (
            <Segmented
              label={def.label}
              value={String(value)}
              onChange={set}
              disabled={disabled}
              options={def.options.map((o) => ({ value: o.value, label: o.label.replace(/\s*\(.*\)$/, '') }))}
            />
          ) : (
            <select className={styles.select} value={String(value)} onChange={(e) => set(e.target.value)} disabled={disabled}>
              {def.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          )
        ) : (
          <Stepper
            label={def.label}
            value={Number(value)}
            min={def.min}
            max={def.max}
            step={def.step}
            disabled={disabled}
            resync={editor.revision}
            onCommit={set}
            onInput={(v) => editor.input(def.key, v as HouseRules[typeof def.key])}
            prefix={def.unit === '$' ? '$' : undefined}
            suffix={def.unit && def.unit !== '$' ? (def.unit === 'x' ? '%' : ` ${def.unit}`) : undefined}
            format={def.unit === 'x' ? PERCENT : undefined}
          />
        )}
      </div>
    </div>
  );
}

/** Full rule editor grouped by category. Read-only editors render disabled controls. */
export function RuleEditor({ editor }: { editor: RulesEditor }) {
  return (
    <div className={styles.editor}>
      {editor.groups.map((g) => (
        <fieldset key={g.category} className={styles.group}>
          <legend className={styles.legend}>{g.category}</legend>
          {g.rules.map((def) => (
            <div key={def.key} className={styles.item} data-changed={editor.isChanged(def.key) || undefined}>
              <RuleControl def={def} editor={editor} />
              {editor.isLocked(def.key) && !editor.readOnly && (
                <p className={styles.locked}>
                  <Icon name="lock" size={13} /> Locked once the game starts
                </p>
              )}
              {editor.isChanged(def.key) && !editor.readOnly && !editor.isLocked(def.key) && (
                <button type="button" className={styles.reset} onClick={() => editor.reset(def.key)}>
                  Reset to official ({formatOfficialRuleValue(def)})
                </button>
              )}
            </div>
          ))}
        </fieldset>
      ))}
      {!editor.readOnly && !editor.isOfficial && (
        <button type="button" className={styles.resetAll} onClick={() => editor.reset()}>
          <Icon name="refresh" size={16} /> Restore all official rules
        </button>
      )}
    </div>
  );
}

/** Compact, read-only summary: "Official rules" or the list of house rules in effect. */
export function RulesSummary({ editor, onShowAll }: { editor: RulesEditor; onShowAll?: () => void }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className={styles.summary}>
      {editor.isOfficial ? (
        <p className={styles.official}>
          <Icon name="check" size={16} /> Official US rules — no house rules.
        </p>
      ) : (
        <ul className={styles.diffs}>
          {editor.diffs.map(({ def }) => (
            <li key={def.key}>
              <span className={styles.diffLabel}>{def.label}</span>
              <span className={styles.diffValue}>{editor.format(def)}</span>
              <span className={styles.diffDefault}>official: {formatOfficialRuleValue(def)}</span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className={styles.showAll}
        onClick={() => (onShowAll ? onShowAll() : setExpanded((e) => !e))}
        aria-expanded={onShowAll ? undefined : expanded}
      >
        {expanded ? 'Hide all rules' : 'See all rules'}
        <Icon name="chevronDown" size={16} style={{ transform: expanded ? 'rotate(180deg)' : undefined }} />
      </button>
      {expanded && !onShowAll && <RuleEditor editor={{ ...editor, readOnly: true }} />}
    </div>
  );
}
