import { RefObject, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';

// react-native-web ignores accessibilityState, accessibilityValue and accessibilityHint,
// so state is always given as aria-* props. React Native understands those too.

/** Props for a title. Level 1 names the screen, 2 a section or dialog. */
export function heading(level: 1 | 2 | 3 = 2) {
  return { accessibilityRole: 'header' as const, 'aria-level': level };
}

/** Props for a bar that shows how far along something is, from 0 to 1. */
export function progress(label: string, value: number) {
  return {
    // Without this, phones' screen readers skip a plain View.
    accessible: true,
    accessibilityRole: 'progressbar' as const,
    accessibilityLabel: label,
    'aria-valuemin': 0,
    'aria-valuemax': 100,
    'aria-valuenow': Math.round(Math.max(0, Math.min(1, value)) * 100),
  };
}

type WebKeyEvent = { key: string; repeat: boolean; target: unknown; preventDefault: () => void; currentTarget: { click: () => void } };

// Pressable on the web only answers Space for buttons; radios and checkboxes need it too.
const spaceToPress: object =
  Platform.OS === 'web'
    ? {
        onKeyDown: (e: WebKeyEvent) => {
          if (e.key !== ' ' || e.target !== e.currentTarget) return;
          e.preventDefault();
          // Holding Space must not flip a checkbox back and forth.
          if (!e.repeat) e.currentTarget.click();
        },
      }
    : {};

/** Props for a Pressable that is one of several options: `radio` for pick-one, `checkbox` for any number. */
export function choice(kind: 'radio' | 'checkbox', on: boolean) {
  return { accessibilityRole: kind, 'aria-checked': on, ...spaceToPress };
}

/** What has the focus now, unless it's nothing in particular (a page just loaded). */
function focused(): HTMLElement | null {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || document.activeElement === document.body) return null;
  return document.activeElement as HTMLElement | null;
}

/** Gives the focus back, waiting a frame if the screen that had it isn't on show again yet. */
function giveBack(before: HTMLElement | null) {
  if (!before) return;
  before.focus({ preventScroll: true });
  if (document.activeElement !== before) requestAnimationFrame(() => focused() ?? before.focus({ preventScroll: true }));
}

/**
 * Moves the focus to a screen's title when the screen opens, and back to the link or button
 * that opened it when it closes. A browser does this for pages; an app has to do it itself.
 */
export function useScreenFocus(title: RefObject<unknown>) {
  // Read while rendering: by the time effects run, an autoFocus field inside has the focus.
  const [before] = useState(focused);
  useEffect(() => {
    // Opened from an address or a reload: leave the focus at the top of the page.
    if (!before) return;
    if (document.activeElement === before || !focused()) focusTitle(title);
    return () => giveBack(before);
  }, [title, before]);
}

/** Puts the focus on a title so what follows it is read next. Does nothing on phones. */
export function focusTitle(title: RefObject<unknown>) {
  if (Platform.OS !== 'web') return;
  const el = title.current as HTMLElement | null;
  if (!el) return;
  el.tabIndex = -1;
  el.style.outline = 'none';
  el.focus({ preventScroll: true });
}

/**
 * Keyboard behavior of a modal dialog on the web: focus moves in when it opens, Tab stays
 * inside, Escape closes it, and focus returns to where it was. On Android, Back closes it,
 * unless `backButton` is off because the dialog is a screen the router already closes.
 */
export function useDialogFocus(ref: RefObject<View | null>, onClose: () => void, { backButton = true }: { backButton?: boolean } = {}) {
  const close = useRef(onClose);
  // Read while rendering: by the time effects run, an autoFocus field inside has the focus.
  const [before] = useState(focused);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (Platform.OS !== 'android' || !backButton) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close.current();
      return true;
    });
    return () => sub.remove();
  }, [backButton]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const root = ref.current as unknown as HTMLElement | null;
    if (!root) return;
    if (!root.contains(document.activeElement)) root.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      // The key belongs to an input method, for example to drop a half-typed word.
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const stops = [...root.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex]')].filter(
        (el) => el.tabIndex >= 0 && !el.hasAttribute('disabled') && el.getClientRects().length > 0,
      );
      if (!stops.length) {
        e.preventDefault();
        return;
      }
      const first = stops[0];
      const last = stops[stops.length - 1];
      const at = document.activeElement;
      if (e.shiftKey ? at === first || at === root || !root.contains(at) : at === last || !root.contains(at)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    // Capture phase: react-native-web's TextInput stops keydown events from reaching the document.
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      giveBack(before);
    };
  }, [ref, before]);
}
