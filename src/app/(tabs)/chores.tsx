import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Card, Chip, Chips, Empty, Fab, Screen, Section } from '../../components/bits';
import { ChoreRow } from '../../components/ChoreRow';
import { ROOMS } from '../../data/starters';
import { Chore, Status, byUrgency, status, weekRecap } from '../../lib/chores';
import { useNow } from '../../lib/hooks';
import { useHome } from '../../store/useHome';
import { C, themed } from '../../theme';
import { t } from '../../i18n';

const GROUPS: { key: Status; title: string }[] = [
  { key: 'overdue', title: 'Late' },
  { key: 'today', title: 'Today' },
  { key: 'soon', title: 'Next few days' },
  { key: 'later', title: 'Later' },
  { key: 'new', title: 'Not tracked yet' },
];

export default function Chores() {
  const now = useNow();
  const chores = useHome((s) => s.chores);
  const history = useHome((s) => s.history);
  const recap = weekRecap(history, now);
  const [by, setBy] = useState<'due' | 'room'>('due');

  const sorted = byUrgency(chores, now);
  const groups: { title: string; chores: Chore[] }[] =
    by === 'due'
      ? GROUPS.map((g) => ({ title: t(g.title), chores: sorted.filter((c) => status(c, now) === g.key) }))
      : [...ROOMS, ...new Set(chores.map((c) => c.room).filter((r) => !(ROOMS as readonly string[]).includes(r)))].map((room) => ({
          title: t(room),
          chores: sorted.filter((c) => c.room === room),
        }));

  return (
    <View style={{ flex: 1 }}>
      <Screen title={t('Chores')} subtitle={t('Each one repeats from the last time you did it')}>
        <View style={{ marginTop: 8 }}>
          <Chips one={t('Chores')}>
            <Chip label={t('By due date')} active={by === 'due'} onPress={() => setBy('due')} />
            <Chip label={t('By room')} active={by === 'room'} onPress={() => setBy('room')} />
          </Chips>
        </View>
        {recap.done > 0 && (
          <Card style={{ marginTop: 12 }}>
            <Text style={styles.recapTitle}>
              {recap.done === 1 ? t('1 chore done in the last 7 days') : t('{n} chores done in the last 7 days', { n: recap.done })}
              {recap.onTime !== null ? ` · ${t('{pct}% on time', { pct: Math.round(recap.onTime * 100) })}` : ''}
            </Text>
            {recap.byPerson.length > 0 && (
              <Text style={styles.help}>{t('Taking turns: {people}', { people: recap.byPerson.map((p) => `${p.name} ${p.n}`).join(' · ') })}</Text>
            )}
          </Card>
        )}
        {chores.length === 0 && <Empty icon="checkmark-done-outline" title={t('No chores yet')} body={t('Add the things you do around the house and how often.')} />}
        {groups
          .filter((g) => g.chores.length)
          .map((g) => (
            <Section key={g.title} title={g.title}>
              {g.title === t('Not tracked yet') && <Text style={styles.help}>{t('Tap ✓ the next time you do one and it starts counting from then.')}</Text>}
              {g.chores.map((c) => (
                <ChoreRow key={c.id} chore={c} now={now} hideRoom={by === 'room'} />
              ))}
            </Section>
          ))}
      </Screen>
      <Fab label={t('Add chore')} onPress={() => router.push('/chore')} />
    </View>
  );
}

const styles = themed(() => ({
  help: { fontSize: 13, color: C.muted, marginBottom: 8, marginTop: -2 },
  recapTitle: { fontSize: 15, fontWeight: '600', color: C.text, marginBottom: 6 },
}));
