import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isPostEmailEnabled,
  postEmailFrom,
  renderPostEmailSubject,
} from '../src/lib/email/settings.js';

test('the site email switch defaults on for legacy sites and honours false', () => {
  assert.equal(isPostEmailEnabled(undefined), true);
  assert.equal(isPostEmailEnabled({}), true);
  assert.equal(isPostEmailEnabled({ enabled: true }), true);
  assert.equal(isPostEmailEnabled({ enabled: false }), false);
});

test('the site subject template falls back to the Post title', () => {
  assert.equal(
    renderPostEmailSubject(undefined, { title: 'Spring notes' }),
    'Spring notes',
  );
  assert.equal(
    renderPostEmailSubject(
      { title: 'New: {{title}} — {{publishDate}}' },
      { publishDate: 'Nov 22, 2026', title: 'Spring notes' },
    ),
    'New: Spring notes, Nov 22, 2026',
  );
  assert.equal(
    renderPostEmailSubject(
      { title: '{{title}}' },
      { title: 'x'.repeat(300) },
    ).length,
    255,
  );
});

test('the site subject template rejects a broken template', () => {
  assert.throws(
    () => renderPostEmailSubject({ title: '{{#if}}' }, { title: 'Broken' }),
    /subject could not be rendered/,
  );
});

test('the From header uses the site sender and never invents an address', () => {
  assert.equal(
    postEmailFrom({ fromEmail: ' Hello@Example.ca ', fromName: 'Your Seamstress' }),
    'Your Seamstress <hello@example.ca>',
  );
  assert.equal(
    postEmailFrom({ fromEmail: 'hello@example.ca', fromName: 'A <B>\r\nC' }),
    'A B C <hello@example.ca>',
  );
  assert.equal(postEmailFrom({ fromName: 'Only a name' }), undefined);
  assert.equal(postEmailFrom(undefined), undefined);
});
