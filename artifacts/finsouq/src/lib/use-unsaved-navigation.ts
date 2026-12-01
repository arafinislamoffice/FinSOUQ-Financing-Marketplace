import { useEffect, useRef } from 'react';
import { BEFORE_SIGN_OUT } from './sign-out-guard';

/**
 * Wouter uses History API navigation. Guard it before the router sees a new
 * location, including browser Back, without flushing on unmount or account
 * changes (which could send old edits under a new session).
 */
export function useUnsavedNavigation(unsaved: boolean) {
  const dirty = useRef(unsaved);
  dirty.current = unsaved;
  const bypass = useRef(false);

  useEffect(() => {
    let currentUrl = window.location.href;
    let currentState = window.history.state;
    const push = window.history.pushState;
    const replace = window.history.replaceState;
    const confirm = () => bypass.current || !dirty.current || window.confirm(
      'Your latest edits have not been saved. Stay here and use “Save draft and exit” to keep them. Leave without saving?',
    );
    const remember = () => {
      currentUrl = window.location.href;
      currentState = window.history.state;
    };
    window.history.pushState = function (state, unused, url) {
      if (url && new URL(url, currentUrl).href !== currentUrl && !confirm()) return;
      push.call(this, state, unused, url);
      remember();
    };
    window.history.replaceState = function (state, unused, url) {
      if (url && new URL(url, currentUrl).href !== currentUrl && !confirm()) return;
      replace.call(this, state, unused, url);
      remember();
    };
    const pop = (event: PopStateEvent) => {
      if (!confirm()) {
        // Restore the form URL before Wouter receives the popstate event.
        // The local component never unmounts, so unsaved input remains intact.
        event.stopImmediatePropagation();
        push.call(window.history, currentState, '', currentUrl);
      } else remember();
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (dirty.current && !bypass.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const signOut = (event: Event) => {
      if (!confirm()) event.preventDefault();
    };
    window.addEventListener('popstate', pop, true);
    window.addEventListener('beforeunload', unload);
    window.addEventListener(BEFORE_SIGN_OUT, signOut);
    return () => {
      window.history.pushState = push;
      window.history.replaceState = replace;
      window.removeEventListener('popstate', pop, true);
      window.removeEventListener('beforeunload', unload);
      window.removeEventListener(BEFORE_SIGN_OUT, signOut);
    };
  }, []);

  return (action: () => void) => {
    bypass.current = true;
    try { action(); } finally { bypass.current = false; }
  };
}
