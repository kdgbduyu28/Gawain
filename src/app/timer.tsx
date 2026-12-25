import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { Button, Card, Chip, Chips, Field, FormScreen, Section, back } from '../components/bits';
import { TIMER_PRESETS } from '../data/starters';
import { remindAt } from '../lib/gaps';
import { useDirty, useNow } from '../lib/hooks';
import { MIN, fmtTime } from '../lib/time';
import { allBusy, useHome } from '../store/useHome';
import { C } from '../theme';
import { t } from '../i18n';

export default function TimerScreen() {
  const now = useNow(15_000);
  const startTimer = useHome((s) => s.startTimer);
  const calendarBusy = useHome((s) => s.calendarBusy);
  const blocks = useHome((s) => s.blocks);
  const [preset, setPreset] = useState(TIMER_PRESETS[0]);
  const [label, setLabel] = useState(t(preset.label));
  const [minutes, setMinutes] = useState(String(preset.minutes));

  const dirty = useDirty(preset.label, label, minutes);
  const mins = parseInt(minutes, 10) || 0;
  const busy = useMemo(() => allBusy({ calendarBusy, blocks }, now, 2), [calendarBusy, blocks, now]);
  const r = remindAt(now + mins * MIN, busy);

  return (
    <FormScreen dirty={dirty} title={t('Start a timer')}>
      <Section title={t("What's running")}>
        <Chips one={t("What's running")}>
          {TIMER_PRESETS.map((p) => (
            <Chip
              key={p.label}
              icon={p.icon}
              label={t(p.label)}
              active={preset.label === p.label}
              onPress={() => {
                setPreset(p);
                setLabel(t(p.label));
                setMinutes(String(p.minutes));
              }}
            />
          ))}
        </Chips>
      </Section>
      <Field label={t('Name')} value={label} onChangeText={setLabel} />
      <Field label={t('Minutes')} value={minutes} onChangeText={(v) => setMinutes(v.replace(/\D/g, ''))} keyboardType="number-pad" />

      {mins > 0 && (
        <Card style={{ marginTop: 16 }}>
          <Text style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>
            {t('Ends at {time}.', { time: fmtTime(now + mins * MIN, true) })}{' '}
            {r.during
              ? t("That's during {meeting}, so Gawain will remind you at {time} when you're free.", { meeting: r.during.title || t('a meeting'), time: fmtTime(r.at, true) })
              : t("You're free then, so the reminder comes right on time.")}
          </Text>
        </Card>
      )}

      <Section>
        <Button
          icon="play"
          label={t('Start')}
          disabled={!mins || !label.trim()}
          onPress={() => {
            startTimer(label.trim(), preset.icon, mins);
            back();
          }}
        />
      </Section>
    </FormScreen>
  );
}
