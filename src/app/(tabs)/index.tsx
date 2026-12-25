import { Redirect, router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Card, Check, Chip, Chips, Icon, Note, Screen, Section } from '../../components/bits';
import { ChoreRow } from '../../components/ChoreRow';
import { TIMER_PRESETS } from '../../data/starters';
import { heading } from '../../lib/a11y';
import { dueNow, whoseTurn } from '../../lib/chores';
import { Gap, Suggestion, gapsOn, merge, remindAt, suggest } from '../../lib/gaps';
import { haptic } from '../../lib/haptics';
import { advice, rainAlerts, weatherPicks } from '../../lib/laundry';
import { useHydrated, useNow } from '../../lib/hooks';
import { runningOutSoon } from '../../lib/pantry';
import { list } from '../../lib/reminders';
import { MIN, fmtMinutes, fmtTime } from '../../lib/time';
import { allBusy, useHome } from '../../store/useHome';
import { useMeals } from '../../store/useMeals';
import { C, R, themed } from '../../theme';
import { locale, t } from '../../i18n';

function greeting(now: number) {
  const h = new Date(now).getHours();
  return t(h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
}

function gapTitle(g: Gap, now: number): string {
  const starts = g.start <= now + MIN ? t('Now') : fmtTime(g.start, true);
  if (g.next) return t('{start}: {time} before {meeting}', { start: starts, time: fmtMinutes(g.minutes), meeting: g.next.title || t('your next meeting') });
  if (g.work) return t('{start}: {time} until work ends', { start: starts, time: fmtMinutes(g.minutes) });
  return t('{start}: free until {end}', { start: starts, end: fmtTime(g.end, true) });
}

export default function Today() {
  const hydrated = useHydrated();
  const now = useNow(30_000);
  const welcomed = useHome((s) => s.settings.welcomed);
  const chores = useHome((s) => s.chores);
  const items = useHome((s) => s.items);
  const timers = useHome((s) => s.timers);
  const blocks = useHome((s) => s.blocks);
  const calendarBusy = useHome((s) => s.calendarBusy);
  const settings = useHome((s) => s.settings);
  const weather = useMeals((s) => s.weather);
  const { markDone, startTimer, stopTimer, toggleList } = useHome.getState();
  const hasDry = chores.some((c) => c.dry);
  useEffect(() => {
    if (hasDry) useMeals.getState().loadWeather().catch(() => {});
  }, [hasDry]);

  const busy = useMemo(() => allBusy({ calendarBusy, blocks }, now), [calendarBusy, blocks, now]);
  const meeting = merge(busy).find((b) => b.start <= now && now < b.end) ?? null;
  const suggestions: Suggestion[] = useMemo(() => {
    const gaps = gapsOn(now, busy, settings.schedule, now, 5);
    return suggest(gaps, chores, settings.schedule, now, weatherPicks(chores, weather, now));
  }, [busy, chores, settings.schedule, now, weather]);
  const current = suggestions[0] && suggestions[0].gap.start <= now + MIN ? suggestions[0] : null;
  const later = suggestions.filter((s) => s !== current).slice(0, 4);
  const suggested = new Set(suggestions.flatMap((s) => s.chores.map((c) => c.id)));
  const due = dueNow(chores, now).filter((c) => !suggested.has(c.id));
  const onList = items.filter((i) => i.onList);
  const soon = runningOutSoon(items, now);
  const hasSchedule = settings.useCalendar || settings.icsUrls.length > 0 || blocks.length > 0;

  if (hydrated && !welcomed) return <Redirect href="/welcome" />;

  const dueCount = dueNow(chores, now).length;
  const summary = [
    dueCount === 0 ? t('No chores due') : dueCount === 1 ? t('1 chore due') : t('{n} chores due', { n: dueCount }),
    onList.length ? t('{n} on the list', { n: onList.length }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen title={greeting(now)} subtitle={`${new Date(now).toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric' })} · ${summary}`}>
      {meeting && (
        <Card style={[styles.hero, { backgroundColor: C.surface }]}>
          <Text style={styles.heroKicker}>{t('IN A MEETING')}</Text>
          <Text {...heading(2)} style={styles.heroTitle}>{t('{meeting} until {time}', { meeting: meeting.title || t('Busy'), time: fmtTime(meeting.end, true) })}</Text>
          <Text style={styles.heroBody}>{t("Chores can wait. Gawain will suggest something when you're free.")}</Text>
        </Card>
      )}

      {!meeting && current && (
        <Card style={styles.hero}>
          <Text style={[styles.heroKicker, { color: C.primaryText }]}>{t("YOU'RE FREE")}</Text>
          <Text {...heading(2)} style={styles.heroTitle}>{gapTitle(current.gap, now)}</Text>
          <Text style={styles.heroBody}>
            {current.chores.length === 1 ? t('This fits:') : t('These fit ({time} total):', { time: fmtMinutes(current.minutes) })}
          </Text>
          {current.chores.map((c) => (
            <View key={c.id} style={styles.pick}>
              <View style={{ flex: 1 }}>
                <Text style={styles.pickName}>{c.name}</Text>
                <Text style={styles.pickMeta}>
                  {[whoseTurn(c) ? t("{name}'s turn", { name: whoseTurn(c)! }) : null, t(c.room), fmtMinutes(c.minutes)].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Check
                label={t('Mark {name} done', { name: c.name })}
                onPress={() => {
                  haptic();
                  markDone(c.id);
                }}
              />
            </View>
          ))}
        </Card>
      )}

      {!meeting && !current && !due.length && (
        <Card style={styles.hero}>
          <Text style={[styles.heroKicker, { color: C.primaryText }]}>{t('ALL CAUGHT UP')}</Text>
          <Text {...heading(2)} style={styles.heroTitle}>{t('Nothing needs doing right now')}</Text>
          <Text style={styles.heroBody}>{t('Enjoy the break.')}</Text>
        </Card>
      )}

      {!hasSchedule && (
        <Note icon="calendar-outline">
          {t('Gawain fits chores around your meetings. In Settings, connect your calendar (or paste its iCal link), or add your regular meetings.')}
        </Note>
      )}

      <LaundryWeather now={now} />

      <Section title={t('Appliance timers')}>
        {timers.map((tm) => {
          const left = Math.ceil((tm.endsAt - now) / MIN);
          const r = remindAt(tm.endsAt, busy);
          // Started by a smart plug that will also say when it's finished.
          const waiting = !!tm.waitForFinish && tm.finishedAt === undefined;
          return (
            <Card key={tm.id} style={styles.timer}>
              <Icon name={tm.icon} size={22} color={C.primaryText} />
              <View style={{ flex: 1 }}>
                <Text style={styles.pickName}>
                  {tm.label} · {left > 0 ? t(waiting ? 'about {time} left' : '{time} left', { time: fmtMinutes(left) }) : t(waiting ? 'running' : 'done')}
                </Text>
                <Text style={styles.pickMeta}>
                  {waiting
                    ? left > 0
                      ? t("Usually done around {time}. You'll hear when the plug says it's finished.", { time: fmtTime(tm.endsAt, true) })
                      : t("Running longer than usual. You'll hear when the plug says it's finished.")
                    : left > 0
                    ? r.during
                      ? t('Ends {time} during {meeting}. Reminds you at {at}.', { time: fmtTime(tm.endsAt), meeting: r.during.title || t('a meeting'), at: fmtTime(r.at) })
                      : t("Ends at {time}. You're free then.", { time: fmtTime(tm.endsAt, true) })
                    : t('Finished at {time}.', { time: fmtTime(tm.endsAt, true) })}
                </Text>
              </View>
              <Button small kind={left > 0 || waiting ? 'ghost' : 'soft'} label={t(left > 0 || waiting ? 'Stop' : 'Dismiss')} onPress={() => stopTimer(tm.id)} />
            </Card>
          );
        })}
        <Chips>
          {TIMER_PRESETS.slice(0, 4).map((p) => (
            <Chip key={p.label} icon={p.icon} label={`${t(p.label)} ${p.minutes}m`} onPress={() => startTimer(t(p.label), p.icon, p.minutes)} />
          ))}
          <Chip icon="timer-outline" label={t('Other…')} onPress={() => router.push('/timer')} />
        </Chips>
      </Section>

      {later.length > 0 && (
        <Section title={t('Later today')}>
          {later.map((s) => (
            <Card key={s.gap.start} style={{ marginBottom: 8 }}>
              <Text style={styles.laterTitle}>{gapTitle(s.gap, now)}</Text>
              <Text style={styles.pickMeta}>{list(s.chores.map((c) => `${c.name} (${fmtMinutes(c.minutes)})`))}</Text>
            </Card>
          ))}
        </Section>
      )}

      {due.length > 0 && (
        <Section title={t(suggestions.length ? 'Also due' : 'Due')}>
          {due.map((c) => (
            <ChoreRow key={c.id} chore={c} now={now} />
          ))}
        </Section>
      )}

      {(soon.length > 0 || onList.length > 0) && (
        <Section title={t('Groceries')}>
          <Card>
            <Pressable accessibilityRole="link" onPress={() => router.navigate('/groceries')}>
              {onList.length > 0 ? (
                <Text style={styles.pickName}>
                  {t('{n} on the list:', { n: onList.length })} <Text style={styles.pickMeta}>{list(onList.map((i) => i.name), 4)}</Text>
                </Text>
              ) : (
                <Text style={styles.link}>{t('Open Groceries')}</Text>
              )}
            </Pressable>
            {soon.map((i) => (
              <View key={i.id} style={styles.soon}>
                <Text style={[styles.pickMeta, { flex: 1 }]}>{t('{name} usually runs out about now', { name: i.name })}</Text>
                <Pressable onPress={() => toggleList(i.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Add {name} to list', { name: i.name })}>
                  <Text style={styles.link}>{t('Add to list')}</Text>
                </Pressable>
              </View>
            ))}
          </Card>
        </Section>
      )}
    </Screen>
  );
}

/** Dry-day chores and the forecast: wait out the rain, beat it, or bring the laundry in. */
function LaundryWeather({ now }: { now: number }) {
  const chores = useHome((s) => s.chores);
  const weather = useMeals((s) => s.weather);
  const rain = useMeals((s) => s.rain);
  const alerts = rainAlerts(chores, rain, now);
  const lines = chores.flatMap((c) => {
    const a = advice(c, weather, now);
    if (!a) return [];
    const day = (d: number) => new Date(d).toLocaleDateString(locale(), { weekday: 'long' });
    return [
      {
        id: c.id,
        icon: a.kind === 'now' ? 'sunny-outline' : 'rainy-outline',
        text:
          a.kind === 'now'
            ? t('Dry today, rain from {day}: a good day for {name}.', { day: day(a.rainFrom), name: c.name })
            : a.until
              ? t('Rain today. {name} can wait for {day}, the next dry day.', { name: c.name, day: day(a.until) })
              : t('Rain all week in the forecast. {name}: use the dryer or hang it indoors.', { name: c.name }),
      },
    ];
  });
  if (!alerts.length && !lines.length) return null;
  return (
    <Section title={t('Laundry weather')}>
      <Card>
        {alerts.map((r) => (
          <View key={r.id} style={styles.weatherRow}>
            <Icon name="umbrella-outline" size={20} color={C.warnText} />
            <Text style={[styles.pickName, { flex: 1, fontSize: 15 }]}>
              {r.title}. <Text style={styles.pickMeta}>{r.body}</Text>
            </Text>
          </View>
        ))}
        {lines.map((l) => (
          <View key={l.id} style={styles.weatherRow}>
            <Icon name={l.icon} size={20} color={C.primaryText} />
            <Text style={[styles.pickMeta, { flex: 1, fontSize: 14, color: C.text }]}>{l.text}</Text>
          </View>
        ))}
      </Card>
    </Section>
  );
}

const styles = themed(() => ({
  hero: { marginTop: 12, backgroundColor: C.primarySoft, borderColor: 'transparent', borderRadius: R.lg + 4, padding: 18 },
  heroKicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1, color: C.muted },
  heroTitle: { fontSize: 20, fontWeight: '800', color: C.text, marginTop: 4 },
  heroBody: { fontSize: 14, color: C.muted, marginTop: 6, marginBottom: 4 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.md, padding: 12, marginTop: 8 },
  pickName: { fontSize: 16, fontWeight: '600', color: C.text },
  pickMeta: { fontSize: 13, color: C.muted, marginTop: 2, fontWeight: '400' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  laterTitle: { fontSize: 15, fontWeight: '700', color: C.text },
  soon: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  link: { color: C.primaryText, fontWeight: '700', fontSize: 14 },
  weatherRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 },
}));
