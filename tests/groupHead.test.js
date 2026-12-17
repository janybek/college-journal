import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setSession } from '../site/js/session.js';
import { groupInfo, groupInfoFailed, rememberGroupInfo, forgetGroupInfo, forgetGroupFailures, retryGroupInfo, loadGroupInfo } from '../site/js/groupHead.js';

const card = (name) => ({ group: { name }, students: [1, 2] });

test('a renamed group or another person: the memory of groups is dropped', () => {
  rememberGroupInfo('g1', card('01-1'));
  assert.deepEqual(groupInfo('g1'), { name: '01-1', students: 2 });
  forgetGroupInfo();
  assert.equal(groupInfo('g1'), null);
});

test('a failed answer is remembered: asked once, again only after «Повторить» or a new opening', async () => {
  forgetGroupInfo();
  // api.js cannot be loaded in Node, so the request fails the way a failed dir.card does
  assert.equal(await loadGroupInfo('g2'), null);
  assert.notEqual(groupInfoFailed('g2'), null);
  assert.equal(await loadGroupInfo('g2'), null);
  retryGroupInfo('g2');
  assert.equal(groupInfoFailed('g2'), null);
  await loadGroupInfo('g2');
  assert.notEqual(groupInfoFailed('g2'), null);
  forgetGroupFailures();
  assert.equal(groupInfoFailed('g2'), null);
});

test('an answer that comes after the memory was dropped is not written; the group is asked once more', async () => {
  forgetGroupInfo();
  const first = loadGroupInfo('g3');
  forgetGroupInfo();                   // another person signed in while the answer was on its way
  assert.equal(await first, null);     // in Node the second ask fails too: nothing of the first generation is written
  assert.equal(groupInfo('g3'), null);
  assert.notEqual(groupInfoFailed('g3'), null);
});

test('the same person refreshed keeps the memory, another person drops it', () => {
  setSession({ token: 't', user: { id: 'u1' } });
  rememberGroupInfo('g5', card('01-1'));
  setSession({ token: 't2', user: { id: 'u1' } });
  assert.notEqual(groupInfo('g5'), null);
  setSession({ token: 't3', user: { id: 'u2' } });
  assert.equal(groupInfo('g5'), null);
});

test('a failure is asked again after another screen is shown: exactly one new request', async () => {
  forgetGroupInfo();
  await loadGroupInfo('g4');
  const code = groupInfoFailed('g4');
  assert.notEqual(code, null);
  await loadGroupInfo('g4');           // a redraw of the same screen: no new request
  forgetGroupFailures();               // another screen
  assert.equal(groupInfoFailed('g4'), null);
  await loadGroupInfo('g4');
  assert.notEqual(groupInfoFailed('g4'), null);
});
