import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Button, Card, Chip, Chips, Field, Note, FormScreen, Section, Status, back, confirm } from '../components/bits';
import { TIMER_PRESETS } from '../data/starters';
import { useDirty, useHydrated } from '../lib/hooks';
import { KEY_RE, Trigger, keyFrom } from '../lib/smarthome';
import { useHome } from '../store/useHome';
import { C } from '../theme';
import { t } from '../i18n';

const BUTTON_ICON = 'radio-button-on-outline';
const APPLIANCE_ICON = 'flash-outline';

export default function TriggerScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Opened from an address or a reload, it starts over once what's saved has loaded.
  return <TriggerForm key={String(useHydrated())} id={id} />;
}

function TriggerForm({ id }: { id?: string }) {
  const trigger = useHome((s) => s.triggers.find((t) => t.id === id));
  const triggers = useHome((s) => s.triggers);
  const chores = useHome((s) => s.chores);
  const { saveTrigger, removeTrigger } = useHome.getState();

  const [kind, setKind] = useState<Trigger['kind']>(trigger?.kind ?? 'chore');
  const [name, setName] = useState(trigger?.name ?? '');
  const [key, setKey] = useState(trigger?.key ?? '');
  // The key follows the name until it's edited by hand (or the trigger already exists, since hubs use it).
  const [keyTouched, setKeyTouched] = useState(!!trigger);
  const [choreId, setChoreId] = useState<string | null>(trigger?.choreId ?? null);
  const [icon, setIcon] = useState(trigger?.icon ?? BUTTON_ICON);
  const [minutes, setMinutes] = useState(String(trigger?.minutes ?? 45));

  const rename = (n: string) => {
    setName(n);
    if (!keyTouched) setKey(keyFrom(n));
  };

  const dirty = useDirty(kind, name, key, choreId, minutes);
  const taken = triggers.some((t) => t.key === key && t.id !== trigger?.id);
  const mins = parseInt(minutes, 10) || 0;
  const valid = name.trim().length > 0 && KEY_RE.test(key) && !taken && (kind === 'chore' ? !!choreId : mins > 0);

  const save = () => {
    if (!valid) return;
    saveTrigger({
      ...(trigger ? { id: trigger.id } : {}),
      kind,
      name: name.trim(),
      key,
      icon,
      choreId: kind === 'chore' ? choreId : null,
      minutes: kind === 'appliance' ? mins : (trigger?.minutes ?? 45),
    });
    back();
  };

  return (
    <FormScreen dirty={dirty} title={t(trigger ? 'Edit trigger' : 'New trigger')} right={<Button small label={t('Save')} onPress={save} disabled={!valid} />}>
      <Section title={t('What it does')}>
        <Chips one={t('What it does')}>
          <Chip
            icon={BUTTON_ICON}
            label={t('Marks a chore done')}
            active={kind === 'chore'}
            onPress={() => {
              setKind('chore');
              setIcon(BUTTON_ICON);
            }}
          />
          <Chip
            icon={APPLIANCE_ICON}
            label={t('Appliance timer')}
            active={kind === 'appliance'}
            onPress={() => {
              setKind('appliance');
              setIcon(APPLIANCE_ICON);
            }}
          />
        </Chips>
        <Text style={{ color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 8 }}>
          {t(kind === 'chore'
            ? 'For a button, an NFC tag or a robot vacuum. Counts exactly like ticking the chore yourself; a second press within 30 minutes is ignored.'
            : 'For a smart plug on the washer or dryer. "started" starts the timer, "finished" ends it and reminds you, after your meeting if you\'re in one.')}
        </Text>
      </Section>

      {kind === 'chore' ? (
        <Section title={t('Which chore')}>
          {chores.length ? (
            <Chips one={t('Which chore')}>
              {chores.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  active={choreId === c.id}
                  onPress={() => {
                    setChoreId(c.id);
                    if (!name.trim() || chores.some((x) => x.name === name)) rename(c.name);
                  }}
                />
              ))}
            </Chips>
          ) : (
            <Note>{t('Add a chore first, then come back to give it a button.')}</Note>
          )}
        </Section>
      ) : (
        <Section title={t('Which appliance')}>
          <Chips one={t('Which appliance')}>
            {TIMER_PRESETS.map((p) => (
              <Chip
                key={p.label}
                icon={p.icon}
                label={t(p.label)}
                active={name === t(p.label)}
                onPress={() => {
                  rename(t(p.label));
                  setIcon(p.icon);
                  if (!trigger) setMinutes(String(p.minutes));
                }}
              />
            ))}
          </Chips>
          <Field
            label={t('Usually runs (minutes)')}
            value={minutes}
            onChangeText={(v) => setMinutes(v.replace(/\D/g, ''))}
            keyboardType="number-pad"
          />
          <Text style={{ color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 6 }}>
            {t(
              trigger?.reportsFinish
                ? 'Learned from real cycles. Gawain waits for "finished" before reminding you.'
                : 'Used until the plug reports real cycles; then Gawain learns the real length.',
            )}
          </Text>
        </Section>
      )}

      <Field label={t('Name')} value={name} onChangeText={rename} placeholder={t(kind === 'chore' ? 'e.g. Trash button' : 'e.g. Washer')} />
      <Field
        label={t('Trigger name your hub sends')}
        value={key}
        onChangeText={(v) => {
          setKeyTouched(true);
          setKey(v.toLowerCase().replace(/[^a-z0-9_-]/g, ''));
        }}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={t('e.g. washer')}
      />
      <Status>
        <Text style={{ color: taken ? C.dangerText : C.muted, fontSize: 13, marginTop: 6 }}>
          {t(taken ? 'Another trigger already uses this name.' : trigger ? 'Changing it means changing it in your hub too.' : 'Lowercase letters, numbers, - and _.')}
        </Text>
      </Status>

      {trigger && (
        <Section>
          <Card>
            <Button
              kind="danger"
              icon="trash-outline"
              label={t('Delete trigger')}
              onPress={async () => {
                if (!(await confirm(t('Delete this trigger?'), t('Events named "{key}" will be ignored.', { key: trigger.key }), t('Delete')))) return;
                removeTrigger(trigger.id);
                back();
              }}
            />
          </Card>
        </Section>
      )}
    </FormScreen>
  );
}
