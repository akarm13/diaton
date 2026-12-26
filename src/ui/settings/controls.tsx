import { CONFIG, saveConfig, COLUMN_WIDTH_MIN, COLUMN_WIDTH_MAX } from '../../config.ts';
import { setColumnWidth } from '../../tracklist/column.ts';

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
  disabled = false,
  children,
}: {
  label: string;
  hint?: string;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className={`crate-row${disabled ? ' crate-row--disabled' : ''}`}>
      <div className="crate-row__text">
        <div className="crate-row__label">{label}</div>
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
  return (
    <RowShell label={label} hint={hint} disabled={disabled}>
      <button
        type="button"
        className="crate-switch"
        role="switch"
        aria-checked={Boolean(checked)}
        aria-label={label}
        onClick={() => onToggle(!checked)}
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

/** Native dropdown select matching `.crate-field`, with optional per-option hint text. */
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
  const activeHint = options.find((opt) => opt.value === value)?.hint || hint;
  return (
    <RowShell label={label} hint={activeHint}>
      <select
        className="crate-field crate-select"
        aria-label={label}
        value={value}
        onChange={(event) => onSelect(event.currentTarget.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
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
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (inputRef.current) inputRef.current.value = String(value);
  }, [value]);

  const commit = () => {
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
      disabled={disabled}
    >
      <input
        ref={inputRef}
        type="number"
        className="crate-field"
        min={COLUMN_WIDTH_MIN}
        max={COLUMN_WIDTH_MAX}
        step={1}
        defaultValue={String(value)}
        aria-label="Column width"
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
    <RowShell label={label} hint={hint}>
      <input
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
        aria-label={`Copy ${command}`}
        onClick={() => {
          void handleCopy();
        }}
      >
        {copyLabel}
      </button>
    </div>
  );
}
