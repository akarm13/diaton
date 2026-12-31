/**
 * Bounds-checked wire-format decoders for Spotify's `extended-metadata` responses.
 *
 * Depending on the request, Spotify returns per-entity entries either directly at top-level field 3
 * or wrapped inside a nested `EntityExtensionDataArray` at field 2 (`wire === 2`). Both kind 10
 * (Track metadata) and kind 222 (`AUDIO_ATTRIBUTES_V2`) share `decodeBatchedEntries`, so either
 * layout works for both traits.
 */

import {
  WIRE_LENGTH_DELIMITED,
  WIRE_VARINT,
  decodeZigZag,
  readLengthDelimited,
  readString,
  readVarint,
  walkFields,
} from './wire.ts';

function decodeExternalId(buf, start, end) {
  let type = '';
  let id = '';
  walkFields(buf, start, end, (fieldNo, wire, pos, limit) => {
    if (wire === WIRE_LENGTH_DELIMITED && fieldNo === 1) {
      const [val, next] = readString(buf, pos, limit);
      type = val;
      return next;
    }
    if (wire === WIRE_LENGTH_DELIMITED && fieldNo === 2) {
      const [val, next] = readString(buf, pos, limit);
      id = val;
      return next;
    }
  });
  return { type, id };
}

function decodeDateMessage(buf, start, end) {
  let year = 0;
  let month = 1;
  let day = 1;
  walkFields(buf, start, end, (fieldNo, wire, pos, limit) => {
    if (wire === WIRE_VARINT && (fieldNo === 1 || fieldNo === 2 || fieldNo === 3)) {
      const [val, next] = readVarint(buf, pos, limit);
      const decoded = decodeZigZag(val);
      if (fieldNo === 1) year = decoded;
      else if (fieldNo === 2) month = decoded;
      else if (fieldNo === 3) day = decoded;
      return next;
    }
  });
  return { year, month, day };
}

function decodeAlbumMessage(buf, start, end) {
  let date: { year: number; month: number; day: number } | null = null;
  walkFields(buf, start, end, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 6 && wire === WIRE_LENGTH_DELIMITED) {
      const [subStart, subEnd, next] = readLengthDelimited(buf, pos, limit);
      date = decodeDateMessage(buf, subStart, subEnd);
      return next;
    }
  });
  return date;
}

function decodeTrackMetadata(buf, start, end) {
  let popularity: number | null = null;
  let releaseDate: { year: number; month: number; day: number } | null = null;
  let durationMs: number | null = null;
  let isrc: string | null = null;

  walkFields(buf, start, end, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 3 && wire === WIRE_LENGTH_DELIMITED) {
      const [subStart, subEnd, next] = readLengthDelimited(buf, pos, limit);
      releaseDate = decodeAlbumMessage(buf, subStart, subEnd);
      return next;
    }
    if (fieldNo === 7 && wire === WIRE_VARINT) {
      const [val, next] = readVarint(buf, pos, limit);
      const decoded = decodeZigZag(val);
      if (decoded > 0) durationMs = decoded;
      return next;
    }
    if (fieldNo === 8 && wire === WIRE_VARINT) {
      const [val, next] = readVarint(buf, pos, limit);
      const decoded = decodeZigZag(val);
      if (decoded >= 0) popularity = decoded;
      return next;
    }
    if (fieldNo === 10 && wire === WIRE_LENGTH_DELIMITED) {
      const [subStart, subEnd, next] = readLengthDelimited(buf, pos, limit);
      const ext = decodeExternalId(buf, subStart, subEnd);
      if (ext.type.toLowerCase() === 'isrc' && ext.id.trim()) {
        isrc = ext.id.trim();
      }
      return next;
    }
  });

  return {
    popularity: popularity as number | null,
    releaseDate: releaseDate as { year: number; month: number; day: number } | null,
    durationMs: durationMs as number | null,
    isrc: isrc as string | null,
  };
}

function decodeAnyPayloadBounds(buf, start, end) {
  let payload: { start: number; end: number } | null = null;
  walkFields(buf, start, end, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 2 && wire === WIRE_LENGTH_DELIMITED) {
      const [subStart, subEnd, next] = readLengthDelimited(buf, pos, limit);
      payload = { start: subStart, end: subEnd };
      return next;
    }
  });
  return payload;
}

function decodeRawEntry(buf, start, end) {
  let entityUri = '';
  let payload: { start: number; end: number } | null = null;

  walkFields(buf, start, end, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 2 && wire === WIRE_LENGTH_DELIMITED) {
      const [val, next] = readString(buf, pos, limit);
      entityUri = val;
      return next;
    }
    if (fieldNo === 3 && wire === WIRE_LENGTH_DELIMITED) {
      const [subStart, subEnd, next] = readLengthDelimited(buf, pos, limit);
      payload = decodeAnyPayloadBounds(buf, subStart, subEnd);
      return next;
    }
  });

  const bounds = payload as { start: number; end: number } | null;
  if (!entityUri || !bounds) return null;
  const parts = entityUri.split(':');
  const id = parts[0] === 'spotify' && parts[2] ? parts[2] : null;
  if (!id) return null;

  return { entityUri, id, start: bounds.start, end: bounds.end };
}

function decodeExtensionArray(buf, start, end, entries) {
  walkFields(buf, start, end, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 3 && wire === WIRE_LENGTH_DELIMITED) {
      const [subStart, subEnd, next] = readLengthDelimited(buf, pos, limit);
      const entry = decodeRawEntry(buf, subStart, subEnd);
      if (entry) entries.push(entry);
      return next;
    }
  });
}

/**
 * Extract all `{ entityUri, id, start, end }` trait payloads from either layout of Spotify's
 * `extended-metadata` response (top-level field 3 or nested field-2 array).
 */
export function decodeBatchedEntries(buf) {
  if (!(buf instanceof Uint8Array) || buf.length === 0) return [];
  const entries: Array<{ entityUri: string; id: string; start: number; end: number }> = [];

  walkFields(buf, 0, buf.length, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 2 && wire === WIRE_LENGTH_DELIMITED) {
      const [subStart, subEnd, next] = readLengthDelimited(buf, pos, limit);
      decodeExtensionArray(buf, subStart, subEnd, entries);
      return next;
    }
    if (fieldNo === 3 && wire === WIRE_LENGTH_DELIMITED) {
      const [subStart, subEnd, next] = readLengthDelimited(buf, pos, limit);
      const entry = decodeRawEntry(buf, subStart, subEnd);
      if (entry) entries.push(entry);
      return next;
    }
  });

  return entries;
}

// Only parse the display fields for requested titles. Normal analysis batches skip
// artist and cover decoding, even for very large playlists.
function readName(buf: Uint8Array, start: number, end: number) {
  let name = '';
  walkFields(buf, start, end, (field, wire, pos, limit) => {
    if (field === 2 && wire === WIRE_LENGTH_DELIMITED) {
      const [value, next] = readString(buf, pos, limit);
      name = value;
      return next;
    }
  });
  return name;
}

function readAlbumCover(buf: Uint8Array, start: number, end: number) {
  let cover = '';
  const readImage = (a: number, b: number) => {
    walkFields(buf, a, b, (field, wire, pos, limit) => {
      if (field !== 1 || wire !== WIRE_LENGTH_DELIMITED) return;
      const [from, to, next] = readLengthDelimited(buf, pos, limit);
      if (to - from === 20) {
        const hex = Array.from(buf.subarray(from, to), (byte) =>
          byte.toString(16).padStart(2, '0'),
        ).join('');
        cover = 'https://i.scdn.co/image/' + hex;
      }
      return next;
    });
  };
  walkFields(buf, start, end, (field, wire, pos, limit) => {
    if (cover || wire !== WIRE_LENGTH_DELIMITED || (field !== 9 && field !== 17)) return;
    const [a, b, next] = readLengthDelimited(buf, pos, limit);
    if (field === 9) readImage(a, b);
    else
      walkFields(buf, a, b, (n, w, p, l) => {
        if (cover || n !== 1 || w !== WIRE_LENGTH_DELIMITED) return;
        const [from, to, after] = readLengthDelimited(buf, p, l);
        readImage(from, to);
        return after;
      });
    return next;
  });
  return cover;
}

export function decodeTrackDetails(buf: Uint8Array) {
  return decodeBatchedEntries(buf).map(({ id, start, end }) => {
    const artists: string[] = [];
    let title = '',
      album = '',
      cover = '';
    let duration_ms: number | null = null;
    walkFields(buf, start, end, (field, wire, pos, limit) => {
      if (field === 7 && wire === WIRE_VARINT) {
        const [value, next] = readVarint(buf, pos, limit);
        const duration = decodeZigZag(value);
        if (duration > 0) duration_ms = duration;
        return next;
      }
      if (wire !== WIRE_LENGTH_DELIMITED) return;
      if (field === 2) {
        const [value, next] = readString(buf, pos, limit);
        title = value;
        return next;
      }
      if (field === 3 || field === 4) {
        const [a, b, next] = readLengthDelimited(buf, pos, limit);
        const name = readName(buf, a, b);
        if (field === 3) {
          album = name;
          cover = readAlbumCover(buf, a, b);
        } else if (name) artists.push(name);
        return next;
      }
    });
    return {
      id,
      title,
      artist: artists.join(', '),
      album,
      ...(cover ? { cover } : {}),
      duration_ms,
    };
  });
}

/** Decode extended-metadata kind 10 (Track v4) into `{ id, popularity, release_date, isrc, duration_ms }`. */
export function decodeExtendedMetadataResponse(buf) {
  const entries = decodeBatchedEntries(buf);
  const results: Array<{
    id: string;
    popularity: number;
    release_date: string;
    isrc: string | null;
    duration_ms: number | null;
  }> = [];

  for (const entry of entries) {
    const meta = decodeTrackMetadata(buf, entry.start, entry.end);
    const r = meta.releaseDate;
    const dateStr =
      r && r.year > 0
        ? `${r.year}-${String(r.month || 1).padStart(2, '0')}-${String(r.day || 1).padStart(2, '0')}`
        : '';

    results.push({
      id: entry.id,
      popularity: meta.popularity ?? 0,
      release_date: dateStr,
      isrc: meta.isrc,
      duration_ms: meta.durationMs,
    });
  }

  return results;
}
