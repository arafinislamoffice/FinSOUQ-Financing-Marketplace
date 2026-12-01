import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useClerk } from '@clerk/react';
import {
  createApplicationDraft, updateApplicationDraft, getListApplicationDraftsQueryKey,
  type ApplicationDraft, type ApplicationDraftInput,
} from '@workspace/api-client-react';
import { errorMessage } from './content';
import { DraftCreationAttempt } from './draft-creation-attempt';

// Compare payloads independently of the API serializer's property order.
export const draftSnapshot = (data: ApplicationDraftInput) =>
  JSON.stringify(data, Object.keys(data).sort());

type SaveState = 'idle' | 'saving' | 'saved' | 'failed' | 'blocked';

export function useDraftAutosave({
  data, initialDraft, ownerId, onCreated,
}: {
  data: ApplicationDraftInput;
  initialDraft?: ApplicationDraft;
  ownerId: string;
  onCreated: (id: string) => void;
}) {
  const qc = useQueryClient();
  const { addListener, user } = useClerk();
  const identity = useRef(user?.id);
  const latest = useRef(data);
  latest.current = data;
  const created = useRef(onCreated);
  created.current = onCreated;
  const row = useRef(initialDraft);
  const baseline = useRef(draftSnapshot(initialDraft?.data ?? data));
  const [creation] = useState(() => new DraftCreationAttempt<ApplicationDraftInput>());
  const active = useRef(true);
  const paused = useRef(false);
  const failure = useRef<SaveState>('idle');
  const pending = useRef<Promise<boolean> | null>(null);
  const controller = useRef<AbortController | null>(null);
  const [state, setState] = useState<SaveState>(initialDraft ? 'saved' : 'idle');
  const [error, setError] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState(baseline.current);
  const [offline, setOffline] = useState(!navigator.onLine);
  const snapshot = draftSnapshot(data);
  const dirty = snapshot !== savedSnapshot;

  const saveOnce = useCallback((): Promise<boolean> => {
    if (pending.current) return pending.current;
    if (!active.current || failure.current === 'blocked') return Promise.resolve(false);
    if (!navigator.onLine) {
      failure.current = 'failed';
      setState('failed');
      setOffline(true);
      setError('You are offline. Your edits are still here. Reconnect to save before leaving.');
      return Promise.resolve(false);
    }
    if (row.current && draftSnapshot(latest.current) === baseline.current) return Promise.resolve(true);
    const payload = latest.current;
    const sentSnapshot = draftSnapshot(payload);
    const abort = new AbortController();
    controller.current = abort;
    const timeout = window.setTimeout(() => abort.abort(), 20_000);
    setState('saving');
    setError('');
    const work = (async () => {
      try {
        const headers = { 'X-Draft-Account': ownerId };
        let saved: ApplicationDraft;
        let acknowledgedSnapshot = sentSnapshot;
        if (row.current) {
          saved = await updateApplicationDraft(row.current.id, {
            data: payload, updatedAt: row.current.updatedAt,
          }, { headers, signal: abort.signal });
        } else {
          // Keep BOTH key and payload for ambiguous first-save retries. Newer
          // edits are written afterwards using the returned server revision.
          const attempt = creation.get(payload);
          saved = await createApplicationDraft(attempt.data, {
            headers: { ...headers, 'Idempotency-Key': attempt.key },
            signal: abort.signal,
          });
          acknowledgedSnapshot = draftSnapshot(attempt.data);
          if (draftSnapshot(saved.data) !== acknowledgedSnapshot) {
            // The first response was lost and another device subsequently
            // edited the row. Point reload at that row, but do not accept its
            // revision as permission to overwrite it.
            row.current = saved;
            created.current(saved.id);
            throw { status: 409, message: 'This draft changed on another device.' };
          }
        }
        if (!active.current) return false;
        const firstSave = !row.current;
        row.current = saved;
        // A response only acknowledges what was actually sent, not edits made
        // while it was in flight (or since an earlier first-save attempt).
        baseline.current = acknowledgedSnapshot;
        setSavedSnapshot(baseline.current);
        failure.current = 'idle';
        setState('saved');
        void qc.invalidateQueries({ queryKey: getListApplicationDraftsQueryKey() });
        if (firstSave) created.current(saved.id);
        return true;
      } catch (e) {
        if (!active.current) return false;
        const status = (e as { status?: number })?.status;
        creation.reject(status);
        const blocked = status === 409 || status === 404 || status === 401 || status === 403;
        failure.current = blocked ? 'blocked' : 'failed';
        setState(failure.current);
        setError(status === 409
          ? 'This draft changed on another device. Autosave is paused to protect both versions. Copy any edits you want to keep, then reload the latest saved version.'
          : status === 404
            ? 'This draft was removed or submitted elsewhere. Copy your edits before leaving; it will not be recreated automatically.'
            : status === 401 || status === 403
              ? 'Your session or account changed. Saving is paused. Return to the original account before continuing.'
              : errorMessage(e, 'Could not save your draft. Your edits are still here. Retry before leaving.'));
        return false;
      } finally {
        window.clearTimeout(timeout);
        pending.current = null;
        controller.current = null;
      }
    })();
    pending.current = work;
    return work;
  }, [ownerId, qc, creation]);

  // Explicit save/exit/submission drains newer edits too, without ever starting
  // a second create or writing with a revision from an older request.
  const flush = useCallback(async () => {
    if (pending.current && !await pending.current) return false;
    do {
      if (!await saveOnce()) return false;
    } while (active.current && draftSnapshot(latest.current) !== baseline.current);
    return active.current;
  }, [saveOnce]);

  useEffect(() => {
    active.current = true;
    const unsubscribe = addListener(({ user: nextUser }) => {
      if (nextUser?.id !== identity.current) {
        active.current = false;
        paused.current = true;
        controller.current?.abort();
      }
    });
    return () => {
      active.current = false;
      controller.current?.abort();
      unsubscribe();
    };
  }, [addListener]);

  useEffect(() => {
    const online = () => {
      setOffline(false);
      if (active.current && !paused.current && failure.current !== 'blocked'
        && draftSnapshot(latest.current) !== baseline.current) void flush();
    };
    const offlineNow = () => setOffline(true);
    window.addEventListener('online', online);
    window.addEventListener('offline', offlineNow);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offlineNow);
    };
  }, [flush]);

  useEffect(() => {
    if (!dirty || offline || state === 'saving' || state === 'failed' || state === 'blocked') return;
    const timer = window.setTimeout(() => {
      if (!paused.current && active.current) void saveOnce();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [snapshot, dirty, offline, state, saveOnce]);

  return {
    dirty, saving: state === 'saving', error, blocked: state === 'blocked', flush,
    getDraft: () => row.current,
    pause: () => { paused.current = true; },
    resume: () => { paused.current = false; },
    status: offline && dirty ? 'Offline — changes not saved.'
      : state === 'saving' ? 'Saving draft…'
        : state === 'blocked' ? 'Saving paused — action required.'
          : state === 'failed' ? 'Draft save failed — changes not saved.'
            : dirty ? 'Unsaved changes — saving shortly…'
              : state === 'idle' ? 'Changes will save automatically as you edit.'
                : 'Draft saved to your account.',
  };
}
