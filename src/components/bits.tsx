import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { ComponentRef, ReactNode, RefObject, createContext, use, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleProp, Switch, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { choice, focusTitle, heading, useDialogFocus, useScreenFocus } from '../lib/a11y';
import { Clock, fmtClock, parseClock, weekdayName } from '../lib/time';
import { C, MAX_WIDTH, R, themed } from '../theme';
import { t } from '../i18n';

export type IconName = keyof typeof Ionicons.glyphMap;

export function Icon({ name, size = 20, color = C.text }: { name: string; size?: number; color?: string }) {
  // Decorative: every icon sits next to text or inside a labelled button.
  return <Ionicons name={name as IconName} size={size} color={color} aria-hidden accessibilityElementsHidden importantForAccessibility="no" />;
}

/** Asks before something that can't be undone. */
export function confirm(title: string, body: string, ok: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${body}`));
  return new Promise((resolve) =>
    Alert.alert(title, body, [
      { text: t('Cancel'), style: 'cancel', onPress: () => resolve(false) },
      { text: ok, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export function back() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

type ScreenProps = {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  stack?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  /** Which page of a multi-page screen this is. A new one starts at the top, with its title read out. */
  page?: number;
};

type TitleRef = ComponentRef<typeof Text>;

/** A scrolling page with a big title (tabs) or a back-arrow header (stack screens). */
export function Screen({ stack, ...props }: ScreenProps) {
  const title = useRef<TitleRef>(null);
  return stack ? <StackScreen {...props} titleRef={title} /> : <Page {...props} titleRef={title} />;
}

type PageProps = Omit<ScreenProps, 'stack'> & { titleRef: RefObject<TitleRef | null> };

function StackScreen(props: PageProps) {
  useScreenFocus(props.titleRef);
  return <Page {...props} stack />;
}

/**
 * A form that opens over the app. On the web, Tab stays in it and Escape closes it, but only
 * while nothing has been changed (`dirty`), so a stray Escape never loses what was typed.
 */
export function FormScreen({ dirty, ...props }: Omit<ScreenProps, 'stack' | 'page'> & { dirty: boolean }) {
  const root = useRef<View>(null);
  const title = useRef<TitleRef>(null);
  useDialogFocus(
    root,
    () => {
      if (!dirty) back();
    },
    { backButton: false },
  );
  return (
    <View ref={root} role="dialog" aria-modal accessibilityLabel={props.title} tabIndex={-1} style={{ flex: 1, outlineWidth: 0 }}>
      <Page {...props} titleRef={title} stack />
    </View>
  );
}

/** The browser tab's name, which screen readers say first. */
function nameTab(title: string) {
  if (Platform.OS === 'web') document.title = title === 'Gawain' ? title : `${title} · Gawain`;
}

function Page({ title, subtitle, right, stack, children, footer, page = 0, titleRef }: PageProps & { stack?: boolean }) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const shown = useRef(page);
  useEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    scroll.current?.scrollTo({ y: 0, animated: false });
    focusTitle(titleRef);
  }, [page, titleRef]);
  useFocusEffect(
    useCallback(() => {
      nameTab(title);
    }, [title]),
  );
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + (stack ? 4 : 12) }]}>
        <View style={styles.wrapRow}>
          {stack && (
            <Pressable accessibilityRole="button" onPress={back} hitSlop={10} accessibilityLabel={t('Back')} style={{ marginRight: 8 }}>
              <Icon name="arrow-back" size={24} color={C.primaryText} />
            </Pressable>
          )}
          <View style={{ flex: 1 }}>
            <Text ref={titleRef} {...heading(1)} style={stack ? styles.stackTitle : styles.title} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 96 + insets.bottom }} keyboardShouldPersistTaps="handled">
        <View style={styles.wrap}>{children}</View>
      </ScrollView>
      {footer}
    </View>
  );
}

export function Section({ title, right, children }: { title?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ marginTop: 18 }}>
      {(title || right) && (
        <View style={styles.sectionHead}>
          {title ? (
            <Text {...heading(2)} style={styles.sectionTitle}>
              {title}
            </Text>
          ) : (
            <View />
          )}
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress)
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  icon,
  kind = 'primary',
  small,
  disabled,
}: {
  label: string;
  onPress: () => void;
  icon?: string;
  kind?: 'primary' | 'soft' | 'ghost' | 'danger';
  small?: boolean;
  disabled?: boolean;
}) {
  const bg = { primary: C.primary, soft: C.primarySoft, ghost: 'transparent', danger: C.dangerSoft }[kind];
  const fg = { primary: C.onColor, soft: C.primaryText, ghost: C.primaryText, danger: C.dangerText }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
      ]}
    >
      {icon && <Icon name={icon} size={small ? 16 : 18} color={fg} />}
      <Text style={[styles.buttonText, small && { fontSize: 13 }, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

// Monday first, the way a week reads.
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

export function DayPicker({ value, onChange }: { value: number[]; onChange: (d: number[]) => void }) {
  return (
    <Chips>
      {WEEK.map((d) => (
        <Chip key={d} label={weekdayName(d)} active={value.includes(d)} onPress={() => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d])} />
      ))}
    </Chips>
  );
}

/** Set inside `<Chips one>`: only one of its chips can be on. */
const PickOne = createContext(false);

/**
 * A pill button. With `active` it's an option that can be on or off; without, or with `action`
 * (its spoken name, when the label alone doesn't say what happens), it just does something.
 */
export function Chip({ label, active, onPress, icon, action }: { label: string; active?: boolean; onPress: () => void; icon?: string; action?: string }) {
  const one = use(PickOne);
  const option = active !== undefined && !action;
  return (
    <Pressable
      onPress={onPress}
      {...(option ? choice(one ? 'radio' : 'checkbox', !!active) : { accessibilityRole: 'button' as const })}
      accessibilityLabel={action}
      style={[styles.chip, active && { backgroundColor: C.primary, borderColor: C.primary }]}
    >
      {icon && <Icon name={icon} size={15} color={active ? C.onColor : C.muted} />}
      <Text style={[styles.chipText, active && { color: C.onColor }]}>{label}</Text>
    </Pressable>
  );
}

/** A row of chips. `one` names the choice they make up when only one can be on. */
export function Chips({ one, children }: { one?: string; children: ReactNode }) {
  return (
    <PickOne.Provider value={!!one}>
      <View accessibilityRole={one ? 'radiogroup' : undefined} accessibilityLabel={one} style={styles.chips}>
        {children}
      </View>
    </PickOne.Provider>
  );
}

/** A round check button: tap to mark something done. */
export function Check({ onPress, label, done }: { onPress: () => void; label: string; done?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={[styles.check, done && styles.checkDone]}>
      <Icon name="checkmark" size={18} color={done ? C.onColor : C.primaryText} />
    </Pressable>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

export function Field({ label, ...props }: { label?: string } & TextInputProps) {
  return (
    <View style={{ marginTop: 14 }}>
      {label && <Label>{label}</Label>}
      <TextInput placeholderTextColor={C.muted} accessibilityLabel={label} {...props} style={[styles.input, props.style]} />
    </View>
  );
}

/** Text box for a time of day: accepts "9", "9:30", "2pm", "14:00". */
export function TimeField({ label, value, onChange }: { label: string; value: Clock; onChange: (c: Clock) => void }) {
  const shown = fmtClock(value);
  const [text, setText] = useState(shown);
  // When the saved time changes from outside, show it (adjusting state while rendering, not in an effect).
  const [synced, setSynced] = useState(shown);
  if (synced !== shown) {
    setSynced(shown);
    setText(shown);
  }
  const commit = () => {
    const c = parseClock(text);
    if (c) onChange(c);
    else setText(fmtClock(value));
  };
  return (
    <View style={{ flex: 1 }}>
      <Label>{label}</Label>
      <TextInput accessibilityLabel={label} value={text} onChangeText={setText} onBlur={commit} onSubmitEditing={commit} style={styles.input} placeholderTextColor={C.muted} />
    </View>
  );
}

export function ToggleRow({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} trackColor={{ true: C.primary, false: C.line }} thumbColor="#fff" />
    </View>
  );
}

export function LinkRow({ icon, label, hint, onPress }: { icon: string; label: string; hint?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      <Icon name={icon} size={20} color={C.primaryText} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Icon name="chevron-forward" size={18} color={C.muted} />
    </Pressable>
  );
}

export function Empty({ icon, title, body, children }: { icon: string; title: string; body?: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={36} color={C.muted} />
      <Text {...heading(2)} style={styles.emptyTitle}>
        {title}
      </Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
      {children}
    </View>
  );
}

export function Note({ icon = 'information-circle-outline', children }: { icon?: string; children: ReactNode }) {
  return (
    <View style={styles.note}>
      <Icon name={icon} size={18} color={C.warnText} />
      <Text style={styles.noteText}>{children}</Text>
    </View>
  );
}

/**
 * Wraps a message that shows up after you do something, so screen readers say it. Keep it
 * on the page while it's empty: they only announce changes inside a region they already know.
 */
export function Status({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View role="status" aria-live="polite" style={style}>
      {children}
    </View>
  );
}

/** Floating "+" button for tab screens. */
export function Fab({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <View pointerEvents="box-none" style={styles.fabWrap}>
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.fab, pressed && { opacity: 0.85 }]}>
        <Icon name="add" size={22} color={C.onColor} />
        <Text style={styles.fabText}>{label}</Text>
      </Pressable>
    </View>
  );
}

export const styles = themed(() => ({
  header: { backgroundColor: C.bg, paddingHorizontal: 16, paddingBottom: 8 },
  wrapRow: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', flexDirection: 'row', alignItems: 'center' },
  wrap: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16 },
  title: { fontSize: 28, fontWeight: '800', color: C.text, letterSpacing: -0.5 },
  stackTitle: { fontSize: 20, fontWeight: '700', color: C.text },
  subtitle: { fontSize: 14, color: C.muted, marginTop: 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: C.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  card: { backgroundColor: C.card, borderRadius: R.lg, padding: 14, borderWidth: 1, borderColor: C.line },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 12, borderRadius: R.md },
  buttonSmall: { paddingHorizontal: 10, paddingVertical: 7 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: R.pill,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card,
  },
  chipText: { fontSize: 14, color: C.text, fontWeight: '500' },
  check: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: C.primaryText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDone: { backgroundColor: C.primary, borderColor: C.primary },
  label: { fontSize: 13, fontWeight: '600', color: C.muted, marginBottom: 6 },
  input: {
    backgroundColor: C.surface,
    borderRadius: R.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 16,
    color: C.text,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  rowTitle: { fontSize: 16, color: C.text, fontWeight: '500' },
  rowHint: { fontSize: 13, color: C.muted, marginTop: 2 },
  empty: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: C.text, textAlign: 'center' },
  emptyBody: { fontSize: 14, color: C.muted, textAlign: 'center', lineHeight: 20 },
  note: { flexDirection: 'row', gap: 8, backgroundColor: C.warnSoft, borderRadius: R.md, padding: 12, marginTop: 12 },
  noteText: { flex: 1, color: C.warnText, fontSize: 13, lineHeight: 19 },
  fabWrap: { position: 'absolute', right: 0, left: 0, bottom: 16, alignItems: 'center' },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.primary,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: R.pill,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  fabText: { color: C.onColor, fontWeight: '700', fontSize: 15 },
}));
