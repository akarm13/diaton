import { CONFIG } from '../config.ts';
import { clearAllCache } from '../data/trackCache.ts';
import { healthLines, type HealthLine } from '../data/health.ts';
import { formatBpm, formatKeyLabel, formatMetaStats } from '../music/format.ts';
import { camelotFromKey } from '../music/theory.ts';
import { VERSION } from '../version.ts';
import { keyIsUncertain } from './chip.ts';
import { dismissAllPopovers } from './overlays.ts';
import { chipStyle } from './tokens.ts';
import {
  ActionRow,
  ChoiceRow,
  Section,
  ToggleRow,
  WidthRow,
  announceChange,
  getReact,
} from './settings/controls.tsx';
import { DownloadsTab } from './settings/downloads.tsx';
import { HealthBlock, ResetRow, readHealthSnapshot } from './settings/status.tsx';

/**
 * Tabbed settings dialog (`Display & Fields` | `Downloads` | `Status & Reset`) built with
 * `Spicetify.React`. Changes apply live via `crate-config-changed` without reloading Spotify.
 */

const SAMPLE_PREVIEW_TRACK = {
  key: 6, // F♯ minor = 11A
  mode: 0,
  altKey: 0, // Disagrees with Cm (5A) so the "?" toggle is immediately visible in preview
  altMode: 0,
  tempo: 128,
  energy: 82,
  popularity: 74,
  release_date: '2025',
  loudness: -6.4,
  time_signature: 4,
  danceability: 79,
  acousticness: 4,
  instrumentalness: 68,
  liveness: 12,
  speechiness: 5,
  valence: 61,
};

const CHIP_STYLE_OPTIONS = [
  { value: 'filled', label: 'Filled' },
  { value: 'tinted', label: 'Tinted' },
  { value: 'dot', label: 'Dot' },
] as const;

const PITCH_WINDOW_OPTIONS = [
  { value: 3, label: '±3%' },
  { value: 6, label: '±6%' },
  { value: 8, label: '±8%' },
  { value: 0, label: 'Key only' },
] as const;

const EXTRA_ROW_FIELDS: ReadonlyArray<[string, string, keyof typeof CONFIG]> = [
  ['Energy', 'Not available on every track anymore.', 'energy'],
  ['Popularity', 'Spotify popularity score.', 'popularity'],
  ['Year', 'Release year.', 'year'],
  ['Loudness', 'Average loudness in dB.', 'loudness'],
  ['Time signature', 'Beats per bar, when Spotify reports it.', 'timeSignature'],
];

const DEPRECATED_FIELDS: ReadonlyArray<[string, string, keyof typeof CONFIG]> = [
  ['Danceability', 'Deprecated by Spotify; omitted when unavailable.', 'danceability'],
  ['Acousticness', 'Deprecated by Spotify; omitted when unavailable.', 'acousticness'],
  ['Instrumentalness', 'Deprecated by Spotify; omitted when unavailable.', 'instrumentalness'],
  ['Liveness', 'Deprecated by Spotify; omitted when unavailable.', 'liveness'],
  ['Speechiness', 'Deprecated by Spotify; omitted when unavailable.', 'speechiness'],
  ['Valence', 'Musical positivity. Deprecated by Spotify; omitted when unavailable.', 'valence'],
];

function PreviewChip({
  code,
  label,
  variant,
  uncertain,
}: {
  code: string;
  label: string;
  variant: string;
  uncertain: boolean;
}) {
  const style = chipStyle(code);
  const classes = [
    'crate-chip',
    `crate-chip--${variant || 'filled'}`,
    style ? '' : 'crate-chip--muted',
  ]
    .filter(Boolean)
    .join(' ');
  const customVars = style
    ? ({
        '--crate-chip-hue': style.fill,
        '--crate-chip-ink': style.ink,
        '--crate-chip-tint': style.tint,
        '--crate-chip-edge': style.edge,
      } as any)
    : undefined;

  return (
    <span className={classes} style={customVars}>
      {label}
      {uncertain ? (
        <span className="crate-chip__mark" aria-hidden="true">
          ?
        </span>
      ) : null}
    </span>
  );
}

function LivePreviewStrip({ config }: { config: typeof CONFIG }) {
  const showChip = Boolean(config.key || config.camelot);
  const camelot = camelotFromKey(SAMPLE_PREVIEW_TRACK.key, SAMPLE_PREVIEW_TRACK.mode) || '';
  const label = showChip
    ? formatKeyLabel(SAMPLE_PREVIEW_TRACK.key, SAMPLE_PREVIEW_TRACK.mode, {
        showKey: config.key,
        showCamelot: config.camelot,
      })
    : '';
  const uncertain = Boolean(camelot) && keyIsUncertain(SAMPLE_PREVIEW_TRACK);
  const bpmText = config.bpm ? formatBpm(SAMPLE_PREVIEW_TRACK.tempo) : '';
  const stats = formatMetaStats(SAMPLE_PREVIEW_TRACK, config);
  const hasTop = showChip || Boolean(bpmText);
  const isEmpty = !hasTop && stats.length === 0;

  return (
    <div className="crate-preview">
      <div className="crate-preview__track">
        <span className="crate-preview__title">Live preview</span>
        <span className="crate-preview__artist">Tracklist cell appearance</span>
      </div>
      <div className="crate-preview__cell">
        {hasTop ? (
          <div className="crate-top">
            {showChip ? (
              <PreviewChip
                code={config.camelot && camelot ? camelot : ''}
                label={label}
                variant={config.chipStyle}
                uncertain={uncertain}
              />
            ) : null}
            {bpmText ? <span className="crate-bpm">{bpmText}</span> : null}
          </div>
        ) : null}
        {stats.length > 0 ? (
          <div className="crate-meta">
            {stats.map((stat, index) => (
              <Spicetify.React.Fragment key={`${stat}-${index}`}>
                <span className="crate-meta__item">{stat}</span>
                {index < stats.length - 1 ? (
                  <span className="crate-meta__sep" aria-hidden="true">
                    ·
                  </span>
                ) : null}
              </Spicetify.React.Fragment>
            ))}
          </div>
        ) : null}
        {isEmpty ? <span className="crate-row__hint">No fields selected</span> : null}
      </div>
    </div>
  );
}

function ConfigToggle({
  field,
  label,
  hint,
  disabled = false,
  onUpdateField,
}: {
  field: keyof typeof CONFIG;
  label: string;
  hint?: string;
  disabled?: boolean;
  onUpdateField: <K extends keyof typeof CONFIG>(key: K, value: (typeof CONFIG)[K]) => void;
}) {
  return (
    <ToggleRow
      label={label}
      hint={hint}
      checked={Boolean(CONFIG[field])}
      disabled={disabled}
      onToggle={(next) => onUpdateField(field, next as never)}
    />
  );
}

type TabId = 'display' | 'downloads' | 'status';

export function SettingsDialog({ initialSection = null }: { initialSection?: string | null }) {
  const { useEffect, useRef, useState } = getReact();

  const initialTab: TabId =
    initialSection === 'downloads'
      ? 'downloads'
      : initialSection === 'status'
        ? 'status'
        : 'display';

  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [, setRevision] = useState(0);
  const [statusRefresh, setStatusRefresh] = useState(0);
  const [moreOpen, setMoreOpen] = useState(() =>
    DEPRECATED_FIELDS.some(([, , field]) => Boolean(CONFIG[field])),
  );
  const [lines, setLines] = useState<HealthLine[]>(() => healthLines(readHealthSnapshot()));
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    display: null,
    downloads: null,
    status: null,
  });

  // Sync dialog if CONFIG changes externally (for example dragging the column grip).
  useEffect(() => {
    const onChanged = () => setRevision((n) => n + 1);
    document.addEventListener('crate-config-changed', onChanged);
    return () => document.removeEventListener('crate-config-changed', onChanged);
  }, []);

  const updateField = <K extends keyof typeof CONFIG>(key: K, value: (typeof CONFIG)[K]) => {
    CONFIG[key] = value;
    announceChange();
    setRevision((n) => n + 1);
  };

  const worstHealth: 'ok' | 'warn' | 'err' = lines.some((l) => l.level === 'err')
    ? 'err'
    : lines.some((l) => l.level === 'warn')
      ? 'warn'
      : 'ok';
  const bannerIssue = worstHealth !== 'ok' ? lines.find((l) => l.level === worstHealth) : null;

  const tabDefs: Array<{ id: TabId; label: string; badge?: 'warn' | 'err' | null }> = [
    { id: 'display', label: 'Display & Fields' },
    { id: 'downloads', label: 'Downloads' },
    { id: 'status', label: 'Status & Reset', badge: worstHealth !== 'ok' ? worstHealth : null },
  ];

  const selectTab = (id: TabId, moveFocus = false) => {
    setActiveTab(id);
    if (id === 'status') setStatusRefresh((n) => n + 1);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (moveFocus) tabRefs.current[id]?.focus();
  };

  return (
    <div className="crate-settings-dialog">
      <div className="crate-tabs" role="tablist" aria-label="Diaton settings sections">
        {tabDefs.map((def, index) => {
          const selected = activeTab === def.id;
          return (
            <button
              key={def.id}
              ref={(node) => {
                tabRefs.current[def.id] = node;
              }}
              type="button"
              id={`crate-tab-${def.id}`}
              className="crate-tab"
              role="tab"
              aria-controls={`crate-panel-${def.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectTab(def.id)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight') {
                  event.preventDefault();
                  selectTab(tabDefs[(index + 1) % tabDefs.length].id, true);
                } else if (event.key === 'ArrowLeft') {
                  event.preventDefault();
                  selectTab(tabDefs[(index - 1 + tabDefs.length) % tabDefs.length].id, true);
                } else if (event.key === 'Home') {
                  event.preventDefault();
                  selectTab(tabDefs[0].id, true);
                } else if (event.key === 'End') {
                  event.preventDefault();
                  selectTab(tabDefs[tabDefs.length - 1].id, true);
                }
              }}
            >
              <span>{def.label}</span>
              {def.badge ? (
                <span
                  className={`crate-tab__dot${def.badge === 'err' ? ' crate-tab__dot--err' : ''}`}
                  aria-hidden="true"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {bannerIssue ? (
        <div className="crate-health-banner" role="status">
          <span className={worstHealth === 'err' ? 'crate-status--err' : 'crate-status--warn'}>
            {bannerIssue.text}
          </span>
          <button
            type="button"
            className="crate-btn crate-btn--ghost crate-btn--small"
            onClick={() => selectTab('status', true)}
          >
            Details
          </button>
        </div>
      ) : null}

      <div ref={bodyRef} className="crate-settings-body">
        <div
          id="crate-panel-display"
          className="crate-tab-panel"
          role="tabpanel"
          aria-labelledby="crate-tab-display"
          hidden={activeTab !== 'display'}
        >
          <LivePreviewStrip config={CONFIG} />

          <Section title="Key & Tempo" />
          <ConfigToggle
            field="key"
            label="Key"
            hint="Written musical key (e.g. F♯m). Combine with Camelot notation below."
            onUpdateField={updateField}
          />
          <ConfigToggle
            field="camelot"
            label="Camelot notation"
            hint="Show the wheel code (12B) and colour the badge."
            onUpdateField={updateField}
          />
          <ChoiceRow
            label="Key badge style"
            hint="How much colour the key badge carries."
            value={CONFIG.chipStyle}
            options={CHIP_STYLE_OPTIONS}
            onSelect={(next) => updateField('chipStyle', next)}
          />
          <ConfigToggle
            field="keyConfidence"
            label="Mark uncertain keys"
            hint="Add a ? to a key badge when Spotify's two analyses disagree about the key."
            onUpdateField={updateField}
          />
          <ConfigToggle
            field="bpm"
            label="BPM"
            hint="Tempo in beats per minute."
            onUpdateField={updateField}
          />
          <ChoiceRow
            label="BPM filter window"
            hint="Default pitch tolerance when clicking a key badge (Shift+click always filters key only)."
            value={CONFIG.pitchWindow}
            options={PITCH_WINDOW_OPTIONS}
            onSelect={(next) => updateField('pitchWindow', next)}
          />

          <Section title="Layout & Surfaces" />
          <ConfigToggle
            field="playlist"
            label="Show Diaton in playlists"
            hint="Adds a column with key, BPM and the fields below."
            onUpdateField={updateField}
          />
          <ConfigToggle
            field="separateColumn"
            label="Give Diaton its own column"
            hint="Off docks the info at the end of the row instead."
            disabled={!CONFIG.playlist}
            onUpdateField={updateField}
          />
          <WidthRow
            value={CONFIG.columnWidth}
            disabled={!CONFIG.playlist || !CONFIG.separateColumn}
            onCommitted={() => setRevision((n) => n + 1)}
          />
          <ConfigToggle
            field="hideWithMixing"
            label="Hide duplicate BPM in Spotify Mix view"
            hint="When Spotify shows its own BPM and Key columns, Diaton hides BPM and narrows to the key badge and scale popover."
            onUpdateField={updateField}
          />
          <ConfigToggle
            field="nowPlaying"
            label="Show in Now Playing"
            hint="Key, BPM, and Next Up fit beside the current track."
            onUpdateField={updateField}
          />
          <ConfigToggle
            field="nowPlayingLeft"
            label="Now Playing on the left"
            hint="Places the info before the track details."
            disabled={!CONFIG.nowPlaying}
            onUpdateField={updateField}
          />
          <ConfigToggle
            field="recommendations"
            label="Show in recommendations"
            hint="Rows at the bottom of a playlist."
            onUpdateField={updateField}
          />
          <ConfigToggle
            field="keyPopover"
            label="Scale popover"
            hint="Hover or focus a key badge to see its scale, relative key and harmonic neighbours."
            onUpdateField={updateField}
          />
          <ConfigToggle
            field="previewAtDrop"
            label="Preview tracks from the drop"
            hint="Set Builder and Set Planner jump ~35% into a track to skip drum intros (Shift+click Preview for 0:00)."
            onUpdateField={updateField}
          />

          <Section title="Extra Row Fields" />
          {EXTRA_ROW_FIELDS.map(([label, hint, field]) => (
            <ConfigToggle
              key={field}
              field={field}
              label={label}
              hint={hint}
              onUpdateField={updateField}
            />
          ))}

          <details
            className="crate-details"
            open={moreOpen}
            onToggle={(event) => setMoreOpen((event.currentTarget as HTMLDetailsElement).open)}
          >
            <summary className="crate-details__summary">
              More audio features (deprecated by Spotify)
            </summary>
            {DEPRECATED_FIELDS.map(([label, hint, field]) => (
              <ConfigToggle
                key={field}
                field={field}
                label={label}
                hint={hint}
                onUpdateField={updateField}
              />
            ))}
          </details>
        </div>

        <div
          id="crate-panel-downloads"
          className="crate-tab-panel"
          role="tabpanel"
          aria-labelledby="crate-tab-downloads"
          hidden={activeTab !== 'downloads'}
        >
          <DownloadsTab config={CONFIG} onUpdateField={updateField} />
        </div>

        <div
          id="crate-panel-status"
          className="crate-tab-panel"
          role="tabpanel"
          aria-labelledby="crate-tab-status"
          hidden={activeTab !== 'status'}
        >
          <Section title="Status" />
          <HealthBlock
            columnOff={!CONFIG.playlist}
            refreshSignal={statusRefresh}
            onLinesChange={setLines}
          />

          <Section title="Maintenance" />
          <ActionRow
            label="Cached track data"
            hint="Refresh Spotify data. Your manual key and BPM corrections are kept."
            buttonLabel="Clear"
            onClick={async () => {
              try {
                await clearAllCache();
                Spicetify.showNotification('Diaton cache cleared');
              } catch {
                Spicetify.showNotification('Could not clear the track cache. Please retry.', true);
              }
            }}
          />
          <ResetRow />
        </div>
      </div>
    </div>
  );
}

export function openSettings({ section: focus = null }: any = {}) {
  dismissAllPopovers();
  Spicetify.PopupModal.display({
    title: `Diaton v${VERSION}`,
    content: <SettingsDialog initialSection={focus} />,
  });
}
