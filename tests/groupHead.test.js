import { test } from 'node:test';
import assert from 'node:assert/strict';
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
