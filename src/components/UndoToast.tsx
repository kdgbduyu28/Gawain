import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Undo } from '../lib/undo';
import { useHome } from '../store/useHome';
import { R, themed } from '../theme';
import { t } from '../i18n';
import { Status } from './bits';

const SHOW_MS = 5000;

/** "Wash the dishes done · Undo" bar after marking done, buying or deleting. */
export function UndoToast() {
  const undo = useHome((s) => s.undo);
  const undoLast = useHome((s) => s.undoLast);
  const clearUndo = useHome((s) => s.clearUndo);
  const insets = useSafeAreaInsets();

  // It waits while the pointer or the keyboard is on "Undo".
  const [held, setHeld] = useState<Undo | null>(null);

  useEffect(() => {
    if (!undo || held === undo) return;
    const timer = setTimeout(clearUndo, SHOW_MS);
    return () => clearTimeout(timer);
  }, [undo, held, clearUndo]);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: 76 + insets.bottom }]}>
      <View style={undo && styles.toast}>
        <Status style={{ flex: 1 }}>
          {undo && (
            <Text style={styles.text} numberOfLines={1}>
              {undo.message}
            </Text>
          )}
        </Status>
        {undo && (
          <Pressable
            onPress={undoLast}
            onFocus={() => setHeld(undo)}
            onBlur={() => setHeld(null)}
            onHoverIn={() => setHeld(undo)}
            onHoverOut={() => setHeld(null)}
            hitSlop={10}
            accessibilityRole="button"
          >
            <Text style={styles.action}>{t('Undo')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#1C211E',
    borderRadius: R.md,
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: 480,
    width: '100%',
  },
  text: { color: '#fff', fontSize: 15 },
  action: { color: '#6EE7B7', fontWeight: '700', fontSize: 15 },
}));
