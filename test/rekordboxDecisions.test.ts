import test from 'node:test';
import assert from 'node:assert/strict';

import { exportRekordboxXML } from '../src/setbuilder/export.ts';
import { prepareTrack, scorePrepared, suggestScore, vibeAdjustment } from '../src/music/mixing.ts';

test('exportRekordboxXML preserves minimal output and emits enriched attributes when provided', () => {
  const minimal = exportRekordboxXML([
    {
      id: 't1',
      title: 'Minimal',
      artist: 'Artist A',
      camelot: '8A',
      tempo: 124,
      duration_ms: 210000,
    },
  ]);
  assert.match(minimal, /Comments="8A"/);
  assert.doesNotMatch(minimal, /Genre=/);
  assert.doesNotMatch(minimal, /Rating=/);
  assert.doesNotMatch(minimal, /Grouping=/);

  const profiles = new Map([
    [
      't2',
      {
        subgenre: 'Tech House',
        set_role: 'peak_time',
        club_energy_stars: 5,
        my_tags: ['#PeakTime', '#TechHouse'],
      },
    ],
  ]);
  const enriched = exportRekordboxXML(
    [
      {
        id: 't2',
        title: 'Peak Weapon',
        artist: 'Artist B',
        camelot: '2A',
        tempo: 128,
        duration_ms: 300000,
      },
    ],
    { playlistName: 'Club Set', profiles },
  );
  assert.match(enriched, /Genre="Tech House"/);
  assert.match(enriched, /Grouping="peak_time"/);
  assert.match(enriched, /Rating="255"/);
  assert.match(enriched, /Comments="2A #PeakTime #TechHouse"/);
});

test('mixing.ts vibeAdjustment returns 0 without profiles and adjusts for vocal clash & matching subgenre', () => {
  const baseA = prepareTrack({ camelot: '2A', tempo: 128, energy: 80 });
  const baseB = prepareTrack({ camelot: '2A', tempo: 128, energy: 80 });
  assert.equal(vibeAdjustment(baseA, baseB), 0);

  const profMatchA = prepareTrack({
    camelot: '2A',
    tempo: 128,
    clubEnergy: 80,
    vocalDensity: 0.5,
    subgenre: 'tech_house',
  });
  const profMatchB = prepareTrack({
    camelot: '2A',
    tempo: 128,
    clubEnergy: 85,
    vocalDensity: 1.0,
    subgenre: 'tech_house',
  });
  assert.equal(profMatchA.energy, 80);
  assert.equal(vibeAdjustment(profMatchA, profMatchB), 0.05);

  const vocalA = prepareTrack({
    camelot: '2A',
    tempo: 128,
    vocalDensity: 3.0,
    subgenre: 'pop_dance',
  });
  const vocalB = prepareTrack({
    camelot: '2A',
    tempo: 128,
    vocalDensity: 2.8,
    subgenre: 'house',
  });
  assert.equal(vibeAdjustment(vocalA, vocalB), -0.08);
  assert.ok(scorePrepared(vocalA, vocalB) < scorePrepared(baseA, baseB));
});
