import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BEFORE_SIGN_OUT, requestSignOut } from './sign-out-guard.ts';

test('cancelling the form warning stops logout before any destructive work', () => {
  const target = new EventTarget();
  target.addEventListener(BEFORE_SIGN_OUT, event => event.preventDefault());
  let cleared = false;
  let signedOut = false;
  const logout = () => {
    if (!requestSignOut(target)) return;
    cleared = true;
    signedOut = true;
  };
  logout();
  assert.equal(cleared, false);
  assert.equal(signedOut, false);
});

test('explicit discard permits logout and a page without a guard does too', () => {
  const target = new EventTarget();
  let warned = false;
  const accept = () => { warned = true; };
  target.addEventListener(BEFORE_SIGN_OUT, accept);
  assert.equal(requestSignOut(target), true);
  assert.equal(warned, true);
  target.removeEventListener(BEFORE_SIGN_OUT, accept);
  assert.equal(requestSignOut(target), true);
});
