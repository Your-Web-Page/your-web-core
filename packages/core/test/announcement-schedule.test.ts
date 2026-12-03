import assert from 'node:assert/strict';
import test from 'node:test';
import {
  announcementIsLive,
  nextAnnouncementBoundary,
} from '../src/lib/announcement/schedule';

const NOW = Date.parse('2026-12-03T12:00:00.000Z');

test('announcement schedule is open-ended when a boundary is absent or invalid', () => {
  assert.equal(announcementIsLive({}, NOW), true);
  assert.equal(announcementIsLive({ startAt: 'not-a-date', endAt: null }, NOW), true);
});

test('announcement schedule includes its boundaries and excludes the outside', () => {
  const announcement = {
    startAt: '2026-12-03T11:00:00.000Z',
    endAt: '2026-12-03T13:00:00.000Z',
  };
  assert.equal(announcementIsLive(announcement, NOW), true);
  assert.equal(announcementIsLive(announcement, Date.parse('2026-12-03T11:00:00.000Z')), true);
  assert.equal(announcementIsLive(announcement, Date.parse('2026-12-03T13:00:00.000Z')), true);
  assert.equal(announcementIsLive(announcement, Date.parse('2026-12-03T10:59:59.999Z')), false);
  assert.equal(announcementIsLive(announcement, Date.parse('2026-12-03T13:00:00.001Z')), false);
});

test('the next boundary lets a cached page schedule its next update', () => {
  assert.equal(
    nextAnnouncementBoundary(
      {
        startAt: '2026-12-03T14:00:00.000Z',
        endAt: '2026-12-03T13:00:00.000Z',
      },
      NOW,
    ),
    Date.parse('2026-12-03T13:00:00.000Z'),
  );
  assert.equal(nextAnnouncementBoundary({ startAt: '2026-12-03T11:00:00.000Z' }, NOW), null);
  assert.equal(nextAnnouncementBoundary({}, NOW), null);
});
