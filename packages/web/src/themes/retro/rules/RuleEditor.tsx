import { useState } from 'react';
import { formatOfficialRuleValue, ruleField, type RuleDefinition, type RuleField, type RulesEditor } from '../../../core';
import { Segmented, Stepper, Switch } from '../ui/controls';
import { Icon } from '../ui/Icon';
import styles from './RuleEditor.module.css';

function RuleControl({ def, field, revision }: { def: RuleDefinition; field: RuleField; revision: number }) {
  const { value, set, disabled, control } = field;

  if (control.kind === 'switch') {
    return <Switch checked={!!value} onChange={set} label={def.label} description={def.description} disabled={disabled} />;
  }
  return (
    <div className={styles.row}>
      <div className={styles.text}>
        <span className={styles.label}>{def.label}</span>
        <span className={styles.description}>{def.description}</span>
      </div>
      <div className={styles.control}>
        {control.kind === 'segmented' ? (
          <Segmented label={def.label} value={String(value)} onChange={set} disabled={disabled} options={control.options} />
        ) : control.kind === 'select' ? (
          <select className={styles.select} value={String(value)} onChange={(e) => set(e.target.value)} disabled={disabled}>
            {control.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : (
          <Stepper
            label={def.label}
            value={Number(value)}
            min={control.min}
            max={control.max}
            step={control.step}
            disabled={disabled}
            resync={revision}
            onCommit={set}
            onInput={field.input}
            prefix={control.prefix}
            suffix={control.suffix}
            format={control.format}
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
          {g.rules.map((def) => {
            const field = ruleField(def, editor);
            return (
              <div key={def.key} className={styles.item} data-changed={field.changed || undefined}>
                <RuleControl def={def} field={field} revision={editor.revision} />
                {field.locked && (
                  <p className={styles.locked}>
                    <Icon name="lock" size={13} /> Locked once the game starts
                  </p>
                )}
                {field.resettable && (
                  <button type="button" className={styles.reset} onClick={field.reset}>
                    Reset to official ({field.officialValue})
                  </button>
                )}
              </div>
            );
          })}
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
