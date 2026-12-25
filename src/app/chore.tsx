import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Chip, Chips, DayPicker, Field, FormScreen, Section, ToggleRow, back } from '../components/bits';
import { dueLabel } from '../components/ChoreRow';
import { ROOMS } from '../data/starters';
import { FixedDays, fmtRepeat, nextTurn, onTimeRate, spacing, streak, whoseTurn } from '../lib/chores';
import { useDirty, useHydrated, useNow } from '../lib/hooks';
import { DAY, addDays, fmtDay, fmtEvery } from '../lib/time';
import { useHome } from '../store/useHome';
import { useMeals } from '../store/useMeals';
import { C, themed } from '../theme';
import { locale, t } from '../i18n';

const REPEATS: { days: number | null; label: string }[] = [
  { days: null, label: 'Just once' },
  { days: 1, label: 'Daily' },
  { days: 2, label: 'Every 2 days' },
  { days: 3, label: 'Every 3 days' },
  { days: 7, label: 'Weekly' },
  { days: 14, label: 'Every 2 weeks' },
  { days: 30, label: 'Monthly' },
];
const MINUTES = [5, 10, 15, 20, 30, 45, 60];
const LAST_DONE: { label: string; daysAgo: number | null }[] = [
  { label: 'Not sure', daysAgo: null },
  { label: 'Today', daysAgo: 0 },
  { label: 'Yesterday', daysAgo: 1 },
  { label: 'A few days ago', daysAgo: 3 },
  { label: 'A week ago', daysAgo: 7 },
];

export default function ChoreScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Opened from an address or a reload, it starts over once what's saved has loaded.
  return <ChoreForm key={String(useHydrated())} id={id} />;
}

function ChoreForm({ id }: { id?: string }) {
  const now = useNow();
  const chore = useHome((s) => s.chores.find((c) => c.id === id));
  const history = useHome((s) => s.history);
  const { saveChore, removeChore, markDone, snooze, passTurn } = useHome.getState();
  // Names already known from the cooking rotation, for one-tap adding.
  const profile = useMeals((s) => s.profile);
  const cooks = profile?.cooks ?? [];

  const [name, setName] = useState(chore?.name ?? '');
  const [room, setRoom] = useState(chore?.room ?? 'Kitchen');
  const [everyDays, setEveryDays] = useState<number | null>(chore ? chore.everyDays : 7);
  const [minutes, setMinutes] = useState(chore?.minutes ?? 15);
  const [where, setWhere] = useState<'home' | 'out'>(chore?.where ?? 'home');
  const [dry, setDry] = useState(chore?.dry ?? false);
  const [dryTouched, setDryTouched] = useState(!!chore);
  const [turnsText, setTurnsText] = useState((chore?.turns ?? []).join(', '));
  const turns = turnsText
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  // A new line-up starts from its first name; the same one keeps whose turn it is.
  const sameTurns = !!chore?.turns && chore.turns.join('\n') === turns.join('\n');
  const [lastDoneAgo, setLastDoneAgo] = useState<number | null>(null);
  // Counting from the last time, or on set days of the week or month.
  const [mode, setMode] = useState<'after' | 'weekdays' | 'monthDay'>(chore?.on ? ('weekdays' in chore.on ? 'weekdays' : 'monthDay') : 'after');
  const [weekdays, setWeekdays] = useState<number[]>(chore?.on && 'weekdays' in chore.on ? chore.on.weekdays : [new Date(now).getDay()]);
  const [monthDay, setMonthDay] = useState(chore?.on && 'monthDay' in chore.on ? chore.on.monthDay : new Date(now).getDate());
  const on: FixedDays | null = mode === 'weekdays' ? { weekdays: [...weekdays].sort() } : mode === 'monthDay' ? { monthDay } : null;

  const dirty = useDirty(name, room, everyDays, minutes, where, dry, turnsText, lastDoneAgo, mode, weekdays, monthDay);
  const valid =
    name.trim().length > 0 &&
    minutes > 0 &&
    (mode === 'weekdays' ? weekdays.length > 0 : mode === 'monthDay' ? monthDay >= 1 && monthDay <= 31 : everyDays === null || everyDays > 0);
  const save = () => {
    if (!valid) return;
    saveChore({
      ...(chore ? { id: chore.id } : {}),
      name: name.trim(),
      room,
      everyDays: on ? spacing(on) : everyDays,
      on,
      minutes,
      where,
      dry: where === 'home' && dry,
      turns,
      turn: sameTurns ? (chore?.turn ?? 0) : 0,
      ...(!chore && !on && lastDoneAgo !== null && everyDays !== null ? { lastDone: addDays(now, -lastDoneAgo) } : {}),
    });
    back();
  };

  const mine = chore ? history.filter((h) => h.choreId === chore.id) : [];
  const rate = chore ? onTimeRate(history, chore.id) : null;

  return (
    <FormScreen dirty={dirty} title={t(chore ? 'Edit chore' : 'New chore')} right={<Button small label={t('Save')} onPress={save} disabled={!valid} />}>
      <Field label={t('What')} value={name} onChangeText={setName} placeholder={t('e.g. Clean the fridge')} autoFocus={!chore} onSubmitEditing={save} />

      <Section title={t('Room')}>
        <Chips one={t('Room')}>
          {ROOMS.map((r) => (
            <Chip
              key={r}
              label={t(r)}
              active={room === r}
              onPress={() => {
                setRoom(r);
                // Laundry usually means hanging it out to dry.
                if (!dryTouched) setDry(r === 'Laundry');
                if (r === 'Errands') setWhere('out');
                else if (room === 'Errands') setWhere('home');
              }}
            />
          ))}
        </Chips>
      </Section>

      <Section title={t('Repeats')}>
        <Chips one={t('Repeats')}>
          {REPEATS.map((r) => (
            <Chip
              key={r.label}
              label={t(r.label)}
              active={mode === 'after' && everyDays === r.days}
              onPress={() => {
                setMode('after');
                setEveryDays(r.days);
              }}
            />
          ))}
          <Chip label={t('On set weekdays')} icon="calendar-outline" active={mode === 'weekdays'} onPress={() => setMode('weekdays')} />
          <Chip label={t('Same date each month')} icon="calendar-number-outline" active={mode === 'monthDay'} onPress={() => setMode('monthDay')} />
        </Chips>
        {mode === 'weekdays' && (
          <View style={{ marginTop: 12 }}>
            <DayPicker value={weekdays} onChange={setWeekdays} />
          </View>
        )}
        {mode === 'monthDay' && (
          <Field
            label={t('Day of the month')}
            value={monthDay ? String(monthDay) : ''}
            keyboardType="number-pad"
            maxLength={2}
            onChangeText={(v) => setMonthDay(Math.min(31, parseInt(v.replace(/\D/g, ''), 10) || 0))}
          />
        )}
        {mode === 'after' && everyDays !== null && (
          <Field
            label={t('Or every … days')}
            value={String(everyDays)}
            keyboardType="number-pad"
            onChangeText={(v) => setEveryDays(Math.max(0, parseInt(v.replace(/\D/g, ''), 10) || 0))}
          />
        )}
        <Text style={styles.help}>
          {mode === 'weekdays'
            ? t('Due {every}, whenever you last did it: collection days, market days. Done the day before counts.', { every: weekdays.length ? fmtRepeat({ everyDays: null, on }) : '…' })
            : mode === 'monthDay'
              ? t('Due {every}: rent, bills, dues. Paid up to a week early counts; past the end of a short month it falls on the last day.', { every: fmtRepeat({ everyDays: null, on }) })
              : everyDays === null
                ? t('Gone from the list once you mark it done.')
                : t('Due {every} after the last time you did it. Doing it late moves the next one too.', { every: fmtEvery(everyDays) })}
        </Text>
      </Section>

      <Section title={t('Takes about')}>
        <Chips one={t('Takes about')}>
          {MINUTES.map((m) => (
            <Chip key={m} label={`${m} min`} active={minutes === m} onPress={() => setMinutes(m)} />
          ))}
        </Chips>
        <Text style={styles.help}>{t('Used to fit chores into the gaps between your meetings.')}</Text>
      </Section>

      <Section title={t('Where')}>
        <Chips one={t('Where')}>
          <Chip label={t('At home')} icon="home-outline" active={where === 'home'} onPress={() => setWhere('home')} />
          <Chip label={t('Errand (outside)')} icon="car-outline" active={where === 'out'} onPress={() => setWhere('out')} />
        </Chips>
        <Text style={styles.help}>{t(where === 'out' ? 'Errands come up when you leave home, never in work breaks.' : 'Suggested in your free time at home.')}</Text>
        {where === 'home' && (
          <ToggleRow
            label={t('Needs a dry day')}
            hint={t("For laundry you hang out to dry. Waits out rainy days, comes early before rain, and warns you to bring it in when rain is on the way. Uses Open-Meteo's forecast for your home or region.")}
            value={dry}
            onChange={(v) => {
              setDry(v);
              setDryTouched(true);
            }}
          />
        )}
      </Section>

      <Section title={t('Takes turns')}>
        <Field
          label={t('Names, in order')}
          value={turnsText}
          onChangeText={setTurnsText}
          placeholder={t('e.g. Ana, Ben, Carlo')}
          autoCapitalize="words"
        />
        {cooks.filter((c) => c.trim() && !turns.includes(c.trim())).length > 0 && (
          <View style={{ marginTop: 10 }}>
            <Chips>
              {cooks
                .map((c) => c.trim())
                .filter((c) => c && !turns.includes(c))
                .map((c) => (
                  <Chip key={c} icon="add" label={c} onPress={() => setTurnsText([...turns, c].join(', '))} />
                ))}
            </Chips>
          </View>
        )}
        <Text style={styles.help}>
          {turns.length > 1
            ? t("Each time it's done, it's the next person's turn. Their name shows on the chore and in reminders.")
            : t('Leave empty if anyone can do it.')}
        </Text>
      </Section>

      {!chore && mode === 'after' && everyDays !== null && (
        <Section title={t('Last done')}>
          <Chips one={t('Last done')}>
            {LAST_DONE.map((o) => (
              <Chip key={o.label} label={t(o.label)} active={lastDoneAgo === o.daysAgo} onPress={() => setLastDoneAgo(o.daysAgo)} />
            ))}
          </Chips>
        </Section>
      )}

      {chore && (
        <Section title={t('History')}>
          <Card>
            <Text style={styles.stat}>
              {chore.lastDone ? t('Last done {day}', { day: fmtDay(chore.lastDone, now) }) : t('Never marked done')} · {dueLabel(chore, now).text}
            </Text>
            {mine.length > 0 && (
              <Text style={styles.help}>
                {t('{n} on time in a row', { n: streak(history, chore.id) })}
                {rate !== null ? ` · ${t('{pct}% on time lately', { pct: Math.round(rate * 100) })}` : ''} ·{' '}
                {mine.length === 1 ? t('done 1 time') : t('done {n} times', { n: mine.length })}
              </Text>
            )}
            {mine
              .slice(-6)
              .reverse()
              .map((h) => (
                <View key={h.at} style={styles.histRow}>
                  <Text style={styles.histDate}>{new Date(h.at).toLocaleDateString(locale(), { weekday: 'short', month: 'short', day: 'numeric' })}</Text>
                  <Text style={[styles.histTag, { color: h.late ? C.warnText : C.primaryText }]}>{h.late ? (h.late > 1 ? t('{n} days late', { n: h.late }) : t('1 day late')) : t('On time')}</Text>
                </View>
              ))}
          </Card>
          <View style={styles.actions}>
            {chore.everyDays !== null && (
              <Button
                small
                kind="soft"
                icon="checkmark"
                label={t('Done yesterday')}
                onPress={() => {
                  markDone(chore.id, now - DAY);
                  back();
                }}
              />
            )}
            {(chore.turns?.length ?? 0) > 1 && (
              <Button
                small
                kind="soft"
                icon="swap-horizontal-outline"
                label={t('Pass to {name}', { name: whoseTurn(nextTurn(chore)) ?? '' })}
                onPress={() => passTurn(chore.id)}
              />
            )}
            <Button
              small
              kind="soft"
              icon="moon-outline"
              label={t('Not today')}
              onPress={() => {
                snooze(chore.id, 1);
                back();
              }}
            />
            <Button
              small
              kind="danger"
              icon="trash-outline"
              label={t('Delete')}
              onPress={() => {
                removeChore(chore.id);
                back();
              }}
            />
          </View>
        </Section>
      )}
    </FormScreen>
  );
}

const styles = themed(() => ({
  help: { fontSize: 13, color: C.muted, marginTop: 8, lineHeight: 18 },
  stat: { fontSize: 15, fontWeight: '600', color: C.text },
  histRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line, marginTop: 6 },
  histDate: { fontSize: 14, color: C.text },
  histTag: { fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
}));
