import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inferSceneTheme, SCENE_THEME_MAP } from './handler';
// @ts-expect-error Frontend ESM helper has no separate declaration file under amplify/tsconfig.json.
import { GENERIC_APP_BACKGROUNDS, VALID_ROOM_PATHS, getLifeBackground, resolveLifeBackground } from '../../../src/data/alternateLives.js';

test('classifies music roles across backend and frontend matchers', () => {
  const cases = [
    { title: 'The Songsmith', tagline: 'Melodies in motion.' },
    { title: 'The Musician', tagline: 'Notes that linger.' },
    { title: 'The Music Producer', tagline: 'Shaping midnight records.' },
    { title: 'The Rapper', tagline: 'Verses from the cipher.' },
    { title: 'The Drummer', tagline: 'Keeping the pulse alive.' },
    { title: 'The Sound Designer', tagline: 'Sculpting cinema audio.' },
    { title: 'The Orchestra Conductor', tagline: 'Every bow on cue.' },
  ];

  for (const life of cases) {
    assert.equal(inferSceneTheme(life), 'musician', `Expected musician for ${life.title}`);
    assert.equal(getLifeBackground(life), '/backgrounds/05-musician.webp');
    assert.equal(resolveLifeBackground(life), '/backgrounds/05-musician.webp');
  }
});

test('classifies director, explorer, researcher, culinary, community, and creator roles cleanly', () => {
  const expected: Array<[Record<string, string>, keyof typeof SCENE_THEME_MAP]> = [
    [{ title: 'The Filmmaker', tagline: 'Stories in 24 frames.' }, 'director'],
    [{ title: 'The Film Director', tagline: 'Chasing dusk on set.' }, 'director'],
    [{ title: 'The Cinematographer', tagline: 'Painting with light.' }, 'director'],
    [{ title: 'The Explorer', tagline: 'Across uncharted ridges.' }, 'explorer'],
    [{ title: 'The Traveler', tagline: 'Cities before sunrise.' }, 'explorer'],
    [{ title: 'The Wildlife Photographer', tagline: 'Patience in the pines.' }, 'explorer'],
    [{ title: 'The Researcher', tagline: 'Following open questions.' }, 'researcher'],
    [{ title: 'The Scientist', tagline: 'Testing quiet hypotheses.' }, 'researcher'],
    [{ title: 'The Surgeon', subtitle: 'A steady hand in the theatre.' }, 'researcher'],
    [{ title: 'The Pastry Chef', tagline: 'Warm loaves at dawn.' }, 'culinary'],
    [{ title: 'The Community Organizer', tagline: 'A table for everyone.' }, 'community'],
    [{ title: 'The Startup Founder', tagline: 'Building from scratch.' }, 'creator'],
    [{ title: 'The Architect', tagline: 'Timber, glass, and light.' }, 'creator'],
  ];

  for (const [life, theme] of expected) {
    assert.equal(inferSceneTheme(life), theme, `Expected ${theme} for ${life.title}`);
    assert.equal(getLifeBackground(life), SCENE_THEME_MAP[theme]);
  }
});

test('forces gallery fallback for poetic metaphors and out-of-list careers even if Bedrock guesses wrong', () => {
  const cases = [
    {
      title: 'The Opening Batsman',
      tagline: 'Patience at the crease.',
      bio: 'A cricketer stepping onto a fresh canvas and commanding center stage before a roaring crowd.',
      sceneTheme: 'creator',
    },
    {
      title: 'The Airline Pilot',
      tagline: 'Thirty thousand feet above.',
      bio: 'Every cockpit sunrise was a new symphony.',
      sceneTheme: 'explorer',
    },
    {
      title: 'The Trial Lawyer',
      tagline: 'Arguments in marble halls.',
      sceneTheme: 'community',
    },
    {
      title: 'The Investment Banker',
      tagline: 'Reading markets before dawn.',
      sceneTheme: 'creator',
    },
    {
      title: 'The Astronaut',
      tagline: 'Orbiting the blue horizon.',
      bio: 'Even weightlessness could not silence your music of wonder.',
      sceneTheme: 'researcher',
    },
  ];

  for (const life of cases) {
    assert.equal(inferSceneTheme(life), 'gallery', `Expected gallery for ${life.title}`);
    assert.equal(getLifeBackground(life), '/backgrounds/05-default.webp');
    assert.equal(resolveLifeBackground(life), '/backgrounds/05-default.webp');
  }
});

test('self-heals legacy DynamoDB records with outdated or wrong sceneTheme and preserves non-local URLs', () => {
  const legacySongsmith = {
    title: 'The Songsmith',
    tagline: 'Melodies in motion.',
    sceneTheme: 'gallery',
    image: '/backgrounds/05-default.webp',
    backgroundImage: '/backgrounds/05-default.webp',
  };
  assert.equal(resolveLifeBackground(legacySongsmith), '/backgrounds/05-musician.webp');

  const legacyDirectorWrongImage = {
    title: 'The Cinematographer',
    tagline: 'Light and shadow.',
    sceneTheme: 'gallery',
    image: '/backgrounds/05-exhibit-default.webp',
  };
  assert.equal(resolveLifeBackground(legacyDirectorWrongImage), '/backgrounds/05-director.webp');

  const customSignedLife = {
    title: 'The Custom Persona',
    backgroundImage: 'https://example.s3.ap-southeast-2.amazonaws.com/custom-room.webp',
  };
  assert.equal(resolveLifeBackground(customSignedLife), 'https://example.s3.ap-southeast-2.amazonaws.com/custom-room.webp');
});

test('handles career-pivot phrasing by matching destination career first', () => {
  const pivotCases: Array<[Record<string, string>, keyof typeof SCENE_THEME_MAP]> = [
    [{ title: 'The Banker Turned Baker', tagline: 'Trading spreadsheets for sourdough.' }, 'culinary'],
    [{ title: 'Former Pilot, Now Filmmaker', tagline: 'From cockpits to cinema sets.' }, 'director'],
    [{ title: 'Lawyer Turned Wildlife Photographer', tagline: 'Chasing dawn across ridges.' }, 'explorer'],
  ];

  for (const [life, theme] of pivotCases) {
    assert.equal(inferSceneTheme(life), theme, `Expected ${theme} for ${life.title}`);
    assert.equal(getLifeBackground(life), SCENE_THEME_MAP[theme]);
    assert.equal(resolveLifeBackground(life), SCENE_THEME_MAP[theme]);
  }
});

test('excludes 07-life-timeline.webp and other screen-only backgrounds from room and memory fallbacks', () => {
  const screenOnlyPath = '/backgrounds/07-life-timeline.webp';
  assert.equal(GENERIC_APP_BACKGROUNDS.has(screenOnlyPath), true);
  assert.equal(VALID_ROOM_PATHS.has(screenOnlyPath), false);
  assert.equal(Object.values(SCENE_THEME_MAP).includes(screenOnlyPath as never), false);

  // Even if a stale or corrupted record points to 07-life-timeline.webp, resolveLifeBackground must replace it.
  const corruptedRecord = {
    title: 'The Songsmith',
    tagline: 'Melodies in motion.',
    image: screenOnlyPath,
    backgroundImage: screenOnlyPath,
  };
  assert.equal(resolveLifeBackground(corruptedRecord), '/backgrounds/05-musician.webp');

  const corruptedUnknownRole = {
    title: 'The Opening Batsman',
    tagline: 'Patience at the crease.',
    image: screenOnlyPath,
    backgroundImage: screenOnlyPath,
  };
  assert.equal(resolveLifeBackground(corruptedUnknownRole), '/backgrounds/05-default.webp');
});
