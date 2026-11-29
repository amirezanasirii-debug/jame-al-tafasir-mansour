import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SHELL_DESTINATIONS, setupWorkspaceShell} from '../dist/workspace-shell.mjs';

test('workspace-shell exports 4 unified destinations and safe CSS', () => {
  assert.equal(SHELL_DESTINATIONS.length, 4);
  assert.equal(typeof setupWorkspaceShell, 'function');
  const css = readFileSync(new URL('../dist/workspace-shell.css', import.meta.url), 'utf8');
  assert.match(css, /\.mns-arch-ribbon/);
  assert.match(css, /\.mns-mini-dock/);
  assert.match(css, /body\.mns-zen/);
});
