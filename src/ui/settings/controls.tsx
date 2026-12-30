import { CONFIG, saveConfig, COLUMN_WIDTH_MIN, COLUMN_WIDTH_MAX } from '../../config.ts';
import { setColumnWidth } from '../../tracklist/column.ts';
import { createDropdown, type DropdownOption } from '../dropdown.ts';

let controlSeq = 0;
function useControlId(prefix: string): string {
  const { useRef } = getReact();
  const idRef = useRef<string>('');
  if (!idRef.current) {
    idRef.current = `crate-ctl-${prefix}-${++controlSeq}`;
  }
  return idRef.current;
}

/**
 * Lazy runtime accessor for Spotify's global React instance so importing settings modules never
 * dereferences `Spicetify.React` before startup finishes.
 */
export const getReact = () => (globalThis as any).Spicetify.React as typeof import('react');

export function announceChange() {
  saveConfig();
  document.dispatchEvent(new CustomEvent('crate-config-changed'));
}

export function Section({ title }: { title: string }) {
  return <h3 className="crate-section">{title}</h3>;
}

export function RowShell({
  label,
  hint,
  controlId,
  className = '',
  disabled = false,
  children,
}: {
  label: string;
  hint?: string;
  controlId?: string;
  className?: string;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`crate-row${disabled ? ' crate-row--disabled' : ''}${className ? ` ${className}` : ''}`}
    >
      <div className="crate-row__text">
        {controlId ? (
          <label className="crate-row__label" htmlFor={controlId}>
            {label}
          </label>
        ) : (
          <div className="crate-row__label">{label}</div>
        )}
        {hint ? <div className="crate-row__hint">{hint}</div> : null}
      </div>
      <div className="crate-row__control">{children}</div>
    </div>
  );
}

export function ToggleRow({
  label,
  hint,
  checked,
  disabled = false,
  onToggle,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: (next: boolean) => void;
}) {
  const id = useControlId('toggle');
  return (
    <RowShell label={label} hint={hint} controlId={id} disabled={disabled}>
      <button
        id={id}
        type="button"
        className="crate-switch"
        role="switch"
        aria-checked={Boolean(checked)}
        aria-label={label}
        disabled={disabled}
        onClick={() => {
          if (!disabled) onToggle(!checked);
        }}
      />
    </RowShell>
  );
}

export interface ChoiceOption<T = any> {
  value: T;
  label: string;
  hint?: string;
}

/** Segmented control with roving tabindex and arrow-key navigation. */
export function ChoiceRow<T = any>({
  label,
  hint,
  value,
  options,
  onSelect,
}: {
  label: string;
  hint?: string;
  value: T;
  options: ReadonlyArray<ChoiceOption<T>>;
  onSelect: (next: T) => void;
}) {
  const { useRef } = getReact();
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIdx = options.findIndex((opt) => opt.value === value);

  const pickIndex = (idx: number, moveFocus = false) => {
    const opt = options[idx];
    if (!opt) return;
    onSelect(opt.value);
    if (moveFocus) btnRefs.current[idx]?.focus();
  };

  return (
    <RowShell label={label} hint={hint}>
      <div className="crate-segmented" role="radiogroup" aria-label={label}>
        {options.map((option, index) => {
          const checked = value === option.value;
          const tabIndex = checked || (activeIdx < 0 && index === 0) ? 0 : -1;
          return (
            <button
              key={String(option.value)}
              ref={(node) => {
                btnRefs.current[index] = node;
              }}
              type="button"
              className="crate-segmented__item"
              role="radio"
              aria-checked={checked}
              tabIndex={tabIndex}
              onClick={() => pickIndex(index)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                  event.preventDefault();
                  pickIndex((index + 1) % options.length, true);
                } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  pickIndex((index - 1 + options.length) % options.length, true);
                } else if (event.key === 'Home') {
                  event.preventDefault();
                  pickIndex(0, true);
                } else if (event.key === 'End') {
                  event.preventDefault();
                  pickIndex(options.length - 1, true);
                }
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </RowShell>
  );
}

/** Custom dark-themed listbox dropdown replacing native `<select>` for cross-platform contrast. */
export function SelectRow({
  label,
  hint,
  value,
  options,
  onSelect,
}: {
  label: string;
  hint?: string;
  value: string;
  options: ReadonlyArray<ChoiceOption<string>>;
  onSelect: (next: string) => void;
}) {
  const { useEffect, useRef } = getReact();
  const id = useControlId('select');
  const hostRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<any>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const activeHint = options.find((opt) => opt.value === value)?.hint || hint;
  const ddOptions: DropdownOption[] = options.map((opt) => ({
    value: opt.value,
    label: opt.label,
    hint: opt.hint,
  }));
  const optionsSig = ddOptions.map((o) => `${o.value}\u0000${o.label}`).join('\u0001');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    host.textContent = '';
    const controller = new AbortController();
    const trigger = createDropdown({
      id,
      ariaLabel: label,
      options: ddOptions,
      value,
      searchable: false,
      onChange: (next) => onSelectRef.current(next),
      signal: controller.signal,
    });
    triggerRef.current = trigger;
    host.appendChild(trigger);
    return () => {
      controller.abort();
      triggerRef.current = null;
    };
  }, [id, label]);

  useEffect(() => {
    if (triggerRef.current?.updateOptions) {
      triggerRef.current.updateOptions(ddOptions, value);
    } else if (triggerRef.current && triggerRef.current.value !== value) {
      triggerRef.current.value = value;
    }
  }, [optionsSig, value]);

  return (
    <RowShell label={label} hint={activeHint} controlId={id} className="crate-select-row">
      <div ref={hostRef} style={{ minWidth: '210px' }} />
    </RowShell>
  );
}

export function WidthRow({
  value,
  disabled = false,
  onCommitted,
}: {
  value: number;
  disabled?: boolean;
  onCommitted?: (applied: number) => void;
}) {
  const { useEffect, useRef } = getReact();
  const id = useControlId('width');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (inputRef.current) inputRef.current.value = String(value);
  }, [value]);

  const commit = () => {
    if (disabled) return;
    const raw = inputRef.current?.value ?? String(value);
    const applied = setColumnWidth(raw, { persist: true });
    if (applied != null) {
      if (inputRef.current) inputRef.current.value = String(applied);
      document.dispatchEvent(new CustomEvent('crate-config-changed'));
      onCommitted?.(applied);
    } else if (inputRef.current) {
      inputRef.current.value = String(CONFIG.columnWidth);
    }
  };

  return (
    <RowShell
      label="Column width"
      hint={`Width of the Diaton column, ${COLUMN_WIDTH_MIN}–${COLUMN_WIDTH_MAX} px.`}
      controlId={id}
      disabled={disabled}
    >
      <input
        id={id}
        ref={inputRef}
        type="number"
        className="crate-field"
        min={COLUMN_WIDTH_MIN}
        max={COLUMN_WIDTH_MAX}
        step={1}
        defaultValue={String(value)}
        aria-label="Column width"
        disabled={disabled}
        style={{ width: 'var(--crate-field-w-sm)', textAlign: 'right' }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
      />
    </RowShell>
  );
}

export function TextRow({
  label,
  hint,
  value,
  password = false,
  placeholder = '',
  onCommit,
}: {
  label: string;
  hint?: string;
  value: string;
  password?: boolean;
  placeholder?: string;
  onCommit: (cleaned: string) => void;
}) {
  const { useEffect, useRef } = getReact();
  const id = useControlId('text');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (inputRef.current) inputRef.current.value = String(value ?? '');
  }, [value]);

  const commit = () => {
    const raw = inputRef.current?.value ?? '';
    const cleaned = password ? raw.trim() : raw.trim().replace(/\/+$/, '');
    if (inputRef.current) inputRef.current.value = cleaned;
    if (cleaned !== value) {
      onCommit(cleaned);
    }
  };

  return (
    <RowShell label={label} hint={hint} controlId={id}>
      <input
        id={id}
        ref={inputRef}
        type={password ? 'password' : 'text'}
        className="crate-field"
        placeholder={placeholder}
        defaultValue={String(value ?? '')}
        aria-label={label}
        style={{ width: 'var(--crate-field-w)' }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
      />
    </RowShell>
  );
}

export function ActionRow({
  label,
  hint,
  buttonLabel,
  onClick,
}: {
  label: string;
  hint?: string;
  buttonLabel: string;
  onClick: () => void | Promise<void>;
}) {
  return (
    <RowShell label={label} hint={hint}>
      <button
        type="button"
        className="crate-btn"
        onClick={() => {
          void onClick();
        }}
      >
        {buttonLabel}
      </button>
    </RowShell>
  );
}

export function ExternalLink({ label, href }: { label: string; href: string }) {
  return (
    <a className="crate-btn crate-btn--ghost" href={href} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}

/** A command to paste into a terminal, with a Copy button. */
export function CommandLine({ command }: { command: string }) {
  const { useState } = getReact();
  const [copyLabel, setCopyLabel] = useState('Copy');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopyLabel('Copied');
    } catch {
      setCopyLabel('Select and copy');
    }
  };

  return (
    <div className="crate-setup__command">
      <code className="crate-code">{command}</code>
      <button
        type="button"
        className="crate-btn crate-btn--ghost"
        aria-label={copyLabel === 'Copy' ? `Copy ${command}` : `${copyLabel}: ${command}`}
        onClick={() => {
          void handleCopy();
        }}
      >
        {copyLabel}
      </button>
    </div>
  );
}
