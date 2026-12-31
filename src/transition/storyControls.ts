import { el } from '../utils/dom.ts';
import { ribbonRequest } from '../spotify/bridge.ts';
import { MAX_STORY_SECONDS, SAMPLE_RATE, suggestedLength } from './ribbonFrames.ts';
import { exportStory, type StorySource } from './storyExport.ts';
import { STORY_STYLES } from './storyArt.ts';

function action(text: string, primary = false) {
  const button = el(
    'button',
    'crate-ribbons__action' + (primary ? ' crate-story__primary' : ''),
    text,
  );
  button.type = 'button';
  return button;
}
function secondsField(title: string, value: string, max: number, step: string) {
  const row = el('label', 'crate-ribbons__row');
  const field = el('input');
  field.type = 'number';
  field.min = '0';
  field.max = String(max);
  field.step = step;
  field.value = value;
  field.setAttribute('aria-label', title + (title === 'Length' ? ' in seconds' : ' (seconds)'));
  row.append(el('span', null, title), field, el('span', null, 'sec'));
  return { row, field };
}

export function storyControls(
  source: () => StorySource | null,
  onBusy: (busy: boolean) => void = () => {},
) {
  const wrap = el('div', 'crate-story');
  const start = action('Export Story', true);
  start.disabled = true;
  start.title = 'Play the transition once to enable export';
  start.setAttribute('aria-expanded', 'false');
  const settings = el('div', 'crate-story__settings');
  settings.hidden = true;
  const back = action('Back');
  const heading = el('div', 'crate-ribbons__row');
  heading.append(el('span', null, '1080 × 1920 · 60 fps'), back);
  const duration = secondsField('Length', '8', MAX_STORY_SECONDS, '1');
  duration.field.min = '4';
  const auto = action('Auto');
  auto.classList.add('crate-story__auto');
  duration.row.insertBefore(auto, duration.field);
  let automatic = true;
  function suggest() {
    const mix = source();
    if (!mix) return;
    const value = suggestedLength(mix.grid, audio?.duration);
    if (automatic) duration.field.value = String(value);
    auto.textContent = automatic ? 'Auto' : value + 's';
    auto.setAttribute('aria-pressed', String(automatic));
    auto.title =
      'Use the suggested ' +
      value +
      ' seconds. Allow up to ' +
      (mix.grid.bars ? 'two bars' : 'two seconds') +
      ' on each side of the transition.';
    auto.setAttribute('aria-label', 'Use suggested length of ' + value + ' seconds');
    duration.field.max = String(
      Math.min(MAX_STORY_SECONDS, Math.floor(audio?.duration ?? Infinity)),
    );
    duration.field.title = '4 to ' + duration.field.max + ' seconds';
  }
  auto.onclick = () => {
    automatic = true;
    suggest();
    changed();
  };
  duration.field.oninput = () => {
    automatic = false;
    suggest();
    changed();
  };
  const sound = el('div', 'crate-ribbons__row');
  const audioName = el('span', 'crate-story__name', 'Silent video');
  const choose = action('Add mix');
  const input = el('input');
  input.type = 'file';
  input.accept = 'audio/*,.wav,.mp3,.aac,.flac,.m4a,.ogg';
  input.hidden = true;
  const cue = secondsField('Handoff in file', '', 0, '0.001');
  cue.row.hidden = true;
  const note = el(
    'div',
    'crate-story__note',
    'Optional · Choose or drop an audio file you can share.',
  );
  note.setAttribute('role', 'status');
  const save = action('Save MP4', true);
  const show = action('Show in folder');
  show.hidden = true;
  sound.append(audioName, choose, input);
  settings.append(heading, duration.row, sound, cue.row, note, save, show);
  wrap.append(start, settings);

  let audio: AudioBuffer | undefined;
  let fileVersion = 0;
  let decoding = false;
  let job: AbortController | undefined;
  let saving = false;
  let disposed = false;
  let lastFile = '';
  function clearResult() {
    note.removeAttribute('title');
    show.hidden = true;
    lastFile = '';
  }
  function changed() {
    if (job || !lastFile) return;
    clearResult();
    note.textContent = audio
      ? 'Set the second in your file when the incoming title should appear.'
      : 'Optional · Choose or drop an audio file you can share.';
  }
  cue.field.oninput = changed;
  function update() {
    const busy = Boolean(job);
    onBusy(busy);
    choose.disabled = busy;
    auto.disabled = duration.field.disabled = cue.field.disabled = busy || decoding;
    save.disabled = busy || decoding || !source();
    back.disabled = saving;
    back.textContent = busy ? 'Cancel' : 'Back';
    if (!busy) save.textContent = 'Save MP4';
  }
  function clearFile() {
    ++fileVersion;
    clearResult();
    audio = undefined;
    suggest();
    decoding = false;
    input.value = '';
    cue.row.hidden = true;
    audioName.textContent = 'Silent video';
    audioName.title = '';
    choose.textContent = 'Add mix';
    note.textContent = 'Optional · Choose or drop an audio file you can share.';
    update();
  }
  async function load(file: File) {
    if (job || disposed) return;
    clearFile();
    const generation = fileVersion;
    decoding = true;
    note.textContent = 'Reading local mix…';
    choose.textContent = 'Cancel';
    update();
    try {
      if (file.size > 64 * 1024 * 1024) throw new Error('Choose an audio clip under 64 MB.');
      const context = new OfflineAudioContext(2, 1, SAMPLE_RATE);
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      if (generation !== fileVersion || disposed) return;
      if (decoded.duration < 4 || decoded.numberOfChannels > 2)
        throw new Error('Choose at least 4 seconds of mono or stereo audio.');
      audio = decoded;
      audioName.textContent = file.name;
      audioName.title = file.name;
      cue.field.max = String(decoded.duration);
      cue.field.value = (decoded.duration / 2).toFixed(3);
      cue.row.hidden = false;
      duration.field.value = String(
        Math.min(Number(duration.field.value) || 8, Math.floor(decoded.duration)),
      );
      suggest();
      choose.textContent = 'Remove';
      note.textContent = 'Set the second in your file when the incoming title should appear.';
    } catch (error) {
      if (generation !== fileVersion || disposed) return;
      choose.textContent = 'Add mix';
      note.textContent =
        error instanceof DOMException
          ? 'Could not decode this file. Try WAV or MP3.'
          : (error as Error).message;
    } finally {
      if (generation === fileVersion && !disposed) {
        decoding = false;
        update();
      }
    }
  }
  choose.onclick = () => {
    if (audio || decoding) clearFile();
    else input.click();
  };
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void load(file);
  };
  for (const type of ['dragover', 'drop'] as const)
    settings.addEventListener(type, (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (type === 'drop' && event.dataTransfer?.files[0]) void load(event.dataTransfer.files[0]);
    });
  start.onclick = () => {
    if (!source()) return;
    start.hidden = true;
    start.setAttribute('aria-expanded', 'true');
    settings.hidden = false;
    update();
    duration.field.focus({ preventScroll: true });
  };
  back.onclick = () => {
    if (job) {
      if (!saving) {
        back.disabled = true;
        save.textContent = 'Cancelling…';
        job.abort();
      }
      return;
    }
    settings.hidden = true;
    start.hidden = false;
    start.setAttribute('aria-expanded', 'false');
    start.focus({ preventScroll: true });
  };
  show.onclick = async () => {
    try {
      const result = await ribbonRequest('reveal', undefined, JSON.stringify({ file: lastFile }));
      if (!result.revealed) note.textContent = lastFile;
    } catch {
      note.textContent = lastFile;
    }
  };
  save.onclick = async () => {
    const snapshot = source();
    if (!snapshot || job || decoding) return;
    const controller = new AbortController();
    job = controller;
    clearResult();
    update();
    note.textContent = audio ? 'With your local mix' : 'Silent Story';
    try {
      const file = await exportStory(
        snapshot,
        duration.field.valueAsNumber,
        audio,
        audio ? cue.field.valueAsNumber : undefined,
        (message, encoding) => {
          saving = encoding;
          save.textContent = message;
          back.disabled = encoding;
        },
        controller.signal,
      );
      lastFile = file;
      show.hidden = false;
      note.textContent = 'Saved in Clips · ' + (audio ? 'With audio' : 'Silent');
      note.title = file;
      (globalThis as any).Spicetify?.showNotification?.(
        'Saved ' + STORY_STYLES[snapshot.style ?? 'ribbons'].label + ' Story in Clips',
      );
    } catch (error) {
      note.textContent = controller.signal.aborted
        ? 'Export cancelled.'
        : (error as Error).message || 'Could not export Story.';
      if (disposed && !controller.signal.aborted)
        (globalThis as any).Spicetify?.showNotification?.(note.textContent, true);
    } finally {
      job = undefined;
      saving = false;
      update();
    }
  };
  return {
    wrap,
    changed,
    ready(enabled: boolean) {
      if (enabled && !job) suggest();
      start.disabled = !enabled;
      start.title = enabled ? 'Export a vertical MP4' : 'Play the transition once to enable export';
      update();
    },
    dispose() {
      disposed = true;
      ++fileVersion;
      if (!saving) job?.abort();
      audio = undefined;
    },
  };
}
