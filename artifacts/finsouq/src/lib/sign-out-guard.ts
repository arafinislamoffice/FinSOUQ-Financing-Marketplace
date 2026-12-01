export const BEFORE_SIGN_OUT = 'finsouq:before-sign-out';

/** Ask live forms before either the account cache or the session is cleared. */
export function requestSignOut(target: Pick<EventTarget, 'dispatchEvent'> = window) {
  return target.dispatchEvent(new Event(BEFORE_SIGN_OUT, { cancelable: true }));
}
