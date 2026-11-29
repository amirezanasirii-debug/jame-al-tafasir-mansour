import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SHELL_DESTINATIONS, setupWorkspaceShell} from '../dist/workspace-shell.mjs';

test('workspace-shell exports 4 unified destinations without audio dock', () => {
  assert.equal(SHELL_DESTINATIONS.length, 4);
  assert.equal(typeof setupWorkspaceShell, 'function');
  assert.equal(SHELL_DESTINATIONS.some(d => /تلاوت/.test(d.label)), false);
  const css = readFileSync(new URL('../dist/workspace-shell.css', import.meta.url), 'utf8');
  assert.match(css, /\.mns-arch-ribbon/);
  assert.match(css, /body\.mns-zen/);
  const js = readFileSync(new URL('../dist/workspace-shell.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /mns-mini-dock/);
});
