import {
  CONFIG,
  DOWNLOAD_FORMATS,
  DOWNLOAD_FORMAT_BY_ID,
  isBridgeConfigured,
} from '../../config.ts';
import * as folderApi from '../../download/folder.ts';
import {
  BRIDGE_UPDATE_GUIDE_URL,
  deleteJob,
  FFMPEG_URL,
  fileNameFor,
  HELPER_GUIDE_URL,
  HELPER_INSTALL_COMMAND,
  HELPER_RESTART_COMMAND,
  HELPER_SETUP_COMMAND,
  HELPER_UPDATE_COMMAND,
  helperStatus,
  isInsecureEndpoint,
  isLocalHelper,
  listJobs,
  retryJob,
  revealJob,
  signedUrl,
  startTidalLogin,
  UV_INSTALL_URL,
} from '../../spotify/bridge.ts';
import {
  CommandLine,
  ExternalLink,
  RowShell,
  SelectRow,
  TextRow,
  ToggleRow,
  getReact,
} from './controls.tsx';

const SIGN_IN_POLL_MS = 3000;
const SIGN_IN_TIMEOUT_MS = 5 * 60 * 1000;

async function resolveFolderPermission(handle: any): Promise<string> {
  if (!handle) return 'none';
  if (typeof folderApi.getFolderPermission === 'function') {
    try {
      return await folderApi.getFolderPermission(handle);
    } catch {
      return 'prompt';
    }
  }
  const writable = await folderApi.ensureWritable(handle, { request: false });
  return writable ? 'granted' : 'prompt';
}

const JOB_STATUS_LABELS: Record<string, string> = {
  downloaded: 'saved',
  exists: 'already saved',
  running: 'downloading',
  queued: 'queued',
  needs_selection: 'choose version',
  error: 'failed',
  failed: 'failed',
};

function RecentJobItem({ job, onMutated }: { job: any; onMutated: () => void }) {
  const { useState } = getReact();
  const [copyText, setCopyText] = useState('Copy link');
  const [retrying, setRetrying] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const name = fileNameFor(job);
  const link = signedUrl(job);
  const isError = job.status === 'failed' || job.status === 'error';
  const isOk = job.status === 'downloaded' || job.status === 'exists';
  const statusClass = `crate-download__status${isError ? ' crate-status--err' : isOk ? ' crate-status--ok' : ''}`;
  const statusText = JOB_STATUS_LABELS[job.status] || String(job.status || '').replace(/_/g, ' ');

  return (
    <div className="crate-download">
      <span className="crate-download__name" title={job.file || name}>
        {name}
      </span>
      <span className={statusClass}>{statusText}</span>
      <div className="crate-download__actions">
        {job.saved_locally && job.file ? (
          <button
            type="button"
            className="crate-btn"
            aria-label={`Show ${name} in its folder`}
            onClick={() => {
              revealJob(job.id).catch(() => {});
            }}
          >
            Show
          </button>
        ) : null}
        {link ? (
          <button
            type="button"
            className="crate-btn"
            aria-label={`${copyText} for ${name}`}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopyText('Copied');
              } catch {
                setCopyText('Copy failed');
              }
            }}
          >
            {copyText}
          </button>
        ) : null}
        {isError ? (
          <button
            type="button"
            className="crate-btn"
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              try {
                await retryJob(job.id);
                onMutated();
              } catch (error: any) {
                setRetrying(false);
                Spicetify?.showNotification?.(`Retry failed: ${error?.message || error}`, true);
              }
            }}
          >
            {retrying ? 'Retrying…' : 'Retry'}
          </button>
        ) : null}
        {job.id ? (
          <button
            type="button"
            className="crate-btn crate-btn--ghost"
            disabled={deleting}
            aria-label={`Delete job ${name}`}
            onClick={async () => {
              setDeleting(true);
              try {
                await deleteJob(job.id);
                onMutated();
              } catch (error: any) {
                setDeleting(false);
                Spicetify?.showNotification?.(`Delete failed: ${error?.message || error}`, true);
              }
            }}
          >
            Delete
          </button>
        ) : null}
      </div>
    </div>
  );
}

function RecentDownloads({
  configured,
  reloadToken,
}: {
  configured: boolean;
  reloadToken: number;
}) {
  const { useEffect, useState } = getReact();
  const [state, setState] = useState<{
    phase: 'idle' | 'loading' | 'ready' | 'error';
    jobs: any[];
    error: string;
  }>({ phase: 'idle', jobs: [], error: '' });
  const [localBump, setLocalBump] = useState(0);

  useEffect(() => {
    if (!configured || reloadToken === 0) return undefined;
    let cancelled = false;
    setState((prev) => ({ ...prev, phase: 'loading', error: '' }));
    listJobs()
      .then((jobs) => {
        if (!cancelled) setState({ phase: 'ready', jobs, error: '' });
      })
      .catch((error: any) => {
        if (!cancelled) {
          setState({ phase: 'error', jobs: [], error: error?.message || String(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [configured, reloadToken, localBump]);

  if (!configured) {
    return (
      <div className="crate-downloads">
        <p className="crate-row__hint">Add the bridge token to see downloads.</p>
      </div>
    );
  }

  if (reloadToken === 0) {
    return null;
  }

  return (
    <div className="crate-downloads">
      {state.phase === 'loading' && state.jobs.length === 0 ? (
        <p className="crate-row__hint">Loading…</p>
      ) : null}
      {state.phase === 'error' ? (
        <p className="crate-row__hint crate-status--err">
          {`Could not list downloads: ${state.error}`}
        </p>
      ) : null}
      {state.phase === 'ready' && state.jobs.length === 0 ? (
        <p className="crate-row__hint">Nothing downloaded yet.</p>
      ) : null}
      {state.jobs.length > 0 && state.phase !== 'error'
        ? state.jobs
            .slice(0, 8)
            .map((job, idx) => (
              <RecentJobItem
                key={job.id || `${fileNameFor(job)}-${idx}`}
                job={job}
                onMutated={() => setLocalBump((n) => n + 1)}
              />
            ))
        : null}
    </div>
  );
}

function FolderRow() {
  const { useEffect, useState } = getReact();
  const [supported, setSupported] = useState(true);
  const [handle, setHandle] = useState<any>(null);
  const [permission, setPermission] = useState<'none' | 'granted' | 'prompt'>('none');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!folderApi.folderPickerSupported()) {
        if (!cancelled) {
          setSupported(false);
          setHandle(null);
          setPermission('none');
        }
        return;
      }
      const loaded = await folderApi.loadFolder();
      if (cancelled) return;
      if (!loaded) {
        setSupported(true);
        setHandle(null);
        setPermission('none');
        return;
      }
      const perm = await resolveFolderPermission(loaded);
      if (cancelled) return;
      setSupported(true);
      setHandle(loaded);
      setPermission(perm === 'granted' ? 'granted' : 'prompt');
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const statusLabel = errorText
    ? errorText
    : !supported
      ? 'Not supported by this client'
      : handle
        ? handle.name
        : 'Browser downloads';

  return (
    <div className="crate-row crate-folder-row">
      <div className="crate-folder-row__top">
        <div className="crate-row__text">
          <div className="crate-row__label">Downloads folder</div>
          <div className="crate-row__hint">
            Where finished files are written. Left empty, they go to the browser instead.
          </div>
        </div>
      </div>
      <div className="crate-folder-row__controls">
        <span className={`crate-row__hint${errorText ? ' crate-status--err' : ''}`}>
          {statusLabel}
        </span>
        {supported && handle ? (
          <span
            className={`crate-row__hint ${permission === 'granted' ? 'crate-status--ok' : 'crate-status--warn'}`}
          >
            {permission === 'granted' ? 'Granted' : 'Needs access'}
          </span>
        ) : null}
        {supported && handle && permission !== 'granted' ? (
          <button
            type="button"
            className="crate-btn"
            onClick={async () => {
              try {
                setErrorText(null);
                await folderApi.ensureWritable(handle, { request: true });
                setReloadTick((n) => n + 1);
              } catch (error: any) {
                if (error?.name !== 'AbortError') setErrorText(error?.message || String(error));
              }
            }}
          >
            Grant
          </button>
        ) : null}
        <button
          type="button"
          className="crate-btn"
          disabled={!supported}
          onClick={async () => {
            try {
              setErrorText(null);
              const picked = await folderApi.chooseFolder();
              await folderApi.ensureWritable(picked, { request: true });
              setReloadTick((n) => n + 1);
            } catch (error: any) {
              if (error?.name !== 'AbortError') setErrorText(error?.message || String(error));
            }
          }}
        >
          {handle ? 'Change' : 'Choose'}
        </button>
        {supported && handle ? (
          <button
            type="button"
            className="crate-btn crate-btn--ghost"
            onClick={async () => {
              setErrorText(null);
              await folderApi.forgetFolder();
              setReloadTick((n) => n + 1);
            }}
          >
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}

function TidalSignInHelp({ onSignedIn }: { onSignedIn: () => void }) {
  const { useEffect, useState } = getReact();
  const [busy, setBusy] = useState(false);
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingUrl) return undefined;
    let cancelled = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      const status = await helperStatus().catch(() => null);
      if (cancelled) return;
      const tidal = status?.steps.find((s: any) => s.id === 'tidal');
      if (tidal?.ok) {
        onSignedIn();
        return;
      }
      if (Date.now() - started < SIGN_IN_TIMEOUT_MS) {
        timer = setTimeout(poll, SIGN_IN_POLL_MS);
      } else {
        setBusy(false);
        setPendingUrl(null);
        setErrorText('Sign-in timed out. Try again when ready.');
      }
    };

    timer = setTimeout(poll, SIGN_IN_POLL_MS);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [pendingUrl]);

  const noteText = errorText
    ? `Could not start the sign-in: ${errorText}`
    : pendingUrl
      ? 'Approve the sign-in in your browser. This updates on its own.'
      : 'Opens Tidal in your browser to approve this helper.';

  return (
    <div className="crate-setup__body">
      <p className={`crate-row__hint${errorText ? ' crate-status--err' : ''}`}>{noteText}</p>
      {pendingUrl ? <ExternalLink label="Open the Tidal page" href={pendingUrl} /> : null}
      <button
        type="button"
        className="crate-btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErrorText(null);
          try {
            const outcome = await startTidalLogin();
            if (outcome.status === 'signed_in') {
              onSignedIn();
              return;
            }
            setPendingUrl(outcome.url);
            window.open?.(outcome.url, '_blank', 'noopener');
          } catch (error: any) {
            setErrorText(error?.message || String(error));
            setBusy(false);
          }
        }}
      >
        Sign in to Tidal
      </button>
    </div>
  );
}

function StepHelp({
  step,
  status,
  format,
  onRefresh,
}: {
  step: any;
  status: any;
  format: string;
  onRefresh: () => void;
}) {
  if (step.id === 'helper') {
    if (!status.local) {
      return <p className="crate-row__hint crate-status--err">{step.detail || 'No answer.'}</p>;
    }
    return (
      <div className="crate-setup__body">
        <p className="crate-row__hint">
          Spotify cannot run programs, so downloads go through a small helper on this computer. It
          needs uv, the Python tool installer.
        </p>
        <p className="crate-setup__n">1. Install uv</p>
        <ExternalLink label="Get uv" href={UV_INSTALL_URL} />
        <p className="crate-setup__n">2. Install the helper</p>
        <CommandLine command={HELPER_INSTALL_COMMAND} />
        <p className="crate-setup__n">3. Sign in to Tidal and start it at login</p>
        <CommandLine command={HELPER_SETUP_COMMAND} />
      </div>
    );
  }

  if (step.id === 'version') {
    if (!status.local) {
      return (
        <div className="crate-setup__body">
          <p className="crate-row__hint">{step.detail}</p>
          <p className="crate-row__hint">Update it on the machine it runs on, then restart it.</p>
          <ExternalLink label="How to update the bridge" href={BRIDGE_UPDATE_GUIDE_URL} />
        </div>
      );
    }
    return (
      <div className="crate-setup__body">
        <p className="crate-row__hint">{step.detail}</p>
        <p className="crate-setup__n">1. Install the matching helper</p>
        <CommandLine command={HELPER_UPDATE_COMMAND} />
        <p className="crate-setup__n">2. Restart it, so the new version is the one running</p>
        <CommandLine command={HELPER_RESTART_COMMAND} />
        <p className="crate-row__hint">
          If you started the helper manually in a terminal instead of setup, stop it there and start
          it again. Then choose Check again.
        </p>
      </div>
    );
  }

  if (step.id === 'tiddl') {
    return (
      <div className="crate-setup__body">
        <p className="crate-row__hint">tiddl comes with the helper. Reinstall it:</p>
        <CommandLine command={HELPER_UPDATE_COMMAND} />
      </div>
    );
  }

  if (step.id === 'tidal') {
    return <TidalSignInHelp onSignedIn={onRefresh} />;
  }

  if (step.id === 'ffmpeg') {
    const selected = DOWNLOAD_FORMAT_BY_ID[format];
    const fmtLabel = selected?.shortLabel || 'AIFF, WAV, and MP3';
    return (
      <div className="crate-setup__body">
        <p className="crate-row__hint">
          {`${fmtLabel} is converted from FLAC with ffmpeg. FLAC and AAC (M4A) downloads work without it.`}
        </p>
        <ExternalLink label="Get ffmpeg" href={FFMPEG_URL} />
      </div>
    );
  }

  return null;
}

function SetupChecklist({
  format,
  endpoint,
  token,
  onHelperReady,
}: {
  format: string;
  endpoint: string;
  token: string;
  onHelperReady: () => void;
}) {
  const { useEffect, useRef, useState } = getReact();
  const [status, setStatus] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checkCount, setCheckCount] = useState(0);
  const readyAnnouncedForRef = useRef<string>('');

  useEffect(() => {
    setStatus(null);
    readyAnnouncedForRef.current = '';
  }, [endpoint, token]);

  useEffect(() => {
    let cancelled = false;
    setChecking(true);
    setCheckError(null);
    const readyKey = `${endpoint}\u0000${token}\u0000${checkCount}`;
    helperStatus()
      .then((next) => {
        if (cancelled) return;
        setStatus(next);
        setChecking(false);
        if (next.ready && readyAnnouncedForRef.current !== readyKey) {
          readyAnnouncedForRef.current = readyKey;
          onHelperReady();
        }
      })
      .catch((error: any) => {
        if (!cancelled) {
          setCheckError(error?.message || 'Could not reach the download helper.');
          setChecking(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [format, endpoint, token, checkCount]);

  const refresh = () => setCheckCount((n) => n + 1);

  if (checking && !status && !checkError) {
    return (
      <div className="crate-setup crate-setup--loading" role="status">
        <p className="crate-row__hint">Checking the download helper…</p>
      </div>
    );
  }

  if (!status || checkError) {
    return (
      <div className="crate-setup" role="alert">
        <div className="crate-setup__title crate-status--err">Could not check downloads</div>
        <p className="crate-row__hint">
          {checkError || 'The download helper check failed unexpectedly.'}
        </p>
        <div className="crate-setup__actions">
          <button type="button" className="crate-btn" onClick={refresh}>
            Check again
          </button>
          <ExternalLink label="Setup guide" href={HELPER_GUIDE_URL} />
        </div>
      </div>
    );
  }

  const titleText = !status.ready
    ? 'Set up downloads'
    : status.outdated
      ? `Ready to download. ${status.local ? 'The helper' : 'The bridge'} has an update.`
      : 'Ready to download';

  return (
    <div className="crate-setup">
      <div className={`crate-setup__title ${status.ready ? 'crate-status--ok' : ''}`}>
        {titleText}
      </div>
      {status.steps.map((step: any) => {
        const state = step.ok ? 'done' : step.advisory ? 'update available' : 'to do';
        return (
          <div
            key={step.id}
            className={`crate-setup__step${step.ok ? ' crate-setup__step--ok' : ''}`}
          >
            <div className="crate-setup__head" aria-label={`${step.label}: ${state}`}>
              <span className="crate-setup__mark" aria-hidden="true">
                {step.ok ? '✓' : '•'}
              </span>
              <span className="crate-setup__label">{step.label}</span>
            </div>
            {!step.ok ? (
              <StepHelp step={step} status={status} format={format} onRefresh={refresh} />
            ) : null}
          </div>
        );
      })}
      {status.reachable ? (
        <div className="crate-setup__caps" aria-label="Optional helper features">
          {[
            {
              id: 'rekordbox',
              label: 'Rekordbox library',
              on: Boolean(status.payload?.rekordbox_available),
            },
            {
              id: 'recorder',
              label: 'Transition recorder',
              on: Boolean(status.payload?.recorder_available),
            },
            {
              id: 'decisions',
              label: 'Smart rank AI',
              on: Boolean(status.payload?.decisions_available),
            },
          ].map((cap) => (
            <span
              key={cap.id}
              className={`crate-setup__cap${cap.on ? ' crate-setup__cap--on' : ''}`}
              title={cap.on ? `${cap.label}: ready` : `${cap.label}: unavailable on this host`}
            >
              <span className="crate-setup__cap-dot" aria-hidden="true" />
              <span>{cap.label}</span>
            </span>
          ))}
        </div>
      ) : null}
      <div className="crate-setup__actions">
        <button
          type="button"
          className="crate-btn crate-btn--ghost"
          disabled={checking}
          onClick={refresh}
        >
          Check again
        </button>
        <ExternalLink label="Setup guide" href={HELPER_GUIDE_URL} />
      </div>
      {status.ready && status.savesLocally && status.folder ? (
        <p className="crate-row__hint">{`Files are saved to ${status.folder}`}</p>
      ) : null}
    </div>
  );
}

/** Downloads tab content: helper setup checklist, format selector, folder, recent jobs, remote bridge. */
export function DownloadsTab({
  config,
  onUpdateField,
}: {
  config: typeof CONFIG;
  onUpdateField: <K extends keyof typeof CONFIG>(key: K, value: (typeof CONFIG)[K]) => void;
}) {
  const { useState } = getReact();
  const [recentReload, setRecentReload] = useState(0);
  const [advancedOpen, setAdvancedOpen] = useState(() => Boolean(config.endpoint));

  const local = isLocalHelper();
  const configured = isBridgeConfigured();

  return (
    <div className="crate-downloads-area">
      <SetupChecklist
        format={config.downloadFormat}
        endpoint={config.endpoint}
        token={config.token}
        onHelperReady={() => setRecentReload((n) => n + 1)}
      />

      <SelectRow
        label="Download format"
        hint="Choose audio quality and format for downloads."
        value={config.downloadFormat}
        options={DOWNLOAD_FORMATS}
        onSelect={(next) => onUpdateField('downloadFormat', next)}
      />

      <ToggleRow
        label="Prefer Extended & Club Mixes"
        hint="Pick DJ-friendly Extended or Club Mixes on Tidal when matching Spotify radio edits."
        checked={config.preferExtendedMix}
        onToggle={(next) => onUpdateField('preferExtendedMix', next)}
      />

      {local ? (
        <RowShell
          label="Where files go"
          hint={`The helper writes them straight into a folder on this computer. To change it, run ${HELPER_SETUP_COMMAND} --dir <folder>.`}
        />
      ) : (
        <>
          <ToggleRow
            label="Also save to this device"
            hint="Pull the finished file down instead of leaving it on the bridge only."
            checked={config.saveToDevice}
            onToggle={(next) => onUpdateField('saveToDevice', next)}
          />
          <FolderRow />
        </>
      )}

      <RecentDownloads configured={configured} reloadToken={recentReload} />

      <details
        className="crate-details crate-advanced"
        open={advancedOpen}
        onToggle={(event) => setAdvancedOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="crate-details__summary">Advanced: use a remote bridge</summary>
        <p className="crate-row__hint">
          Leave the URL empty to use the helper on this computer. Set it to run downloads on another
          machine.
        </p>
        <TextRow
          label="Bridge URL"
          hint="Where the remote bridge listens."
          value={config.endpoint}
          placeholder="https://host.tailnet.ts.net:8446"
          onCommit={(cleaned) => {
            setRecentReload(0);
            onUpdateField('endpoint', cleaned);
          }}
        />
        {isInsecureEndpoint(config.endpoint) ? (
          <div className="crate-warning" role="alert">
            Non-HTTPS bridge URL sends your token in plain text. Use HTTPS or localhost.
          </div>
        ) : null}
        <TextRow
          label="Token"
          hint="Shared secret from the bridge host."
          value={config.token}
          password
          onCommit={(cleaned) => {
            setRecentReload(0);
            onUpdateField('token', cleaned);
          }}
        />
      </details>
    </div>
  );
}
