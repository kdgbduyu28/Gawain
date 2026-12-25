import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Chip, Chips, Field, FormScreen, Section, ToggleRow, back } from '../components/bits';
import { AISLES } from '../data/starters';
import { useDirty, useHydrated, useNow } from '../lib/hooks';
import { lastsDays } from '../lib/pantry';
import { fmtDay } from '../lib/time';
import { useHome } from '../store/useHome';
import { C, themed } from '../theme';
import { t } from '../i18n';

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Opened from an address or a reload, it starts over once what's saved has loaded.
  return <ItemForm key={String(useHydrated())} id={id} />;
}

function ItemForm({ id }: { id?: string }) {
  const now = useNow();
  const item = useHome((s) => s.items.find((i) => i.id === id));
  const places = useHome((s) => s.places);
  const { saveItem, removeItem } = useHome.getState();
  const stores = places.filter((p) => p.kind === 'store');

  const [name, setName] = useState(item?.name ?? '');
  const [aisle, setAisle] = useState(item?.aisle ?? 'Pantry');
  const [store, setStore] = useState<string | null>(item?.store ?? null);
  const [note, setNote] = useState(item?.note ?? '');
  const [tracked, setTracked] = useState(item?.tracked ?? true);
  const [lasts, setLasts] = useState(item?.lastsDays ? String(item.lastsDays) : '');

  const dirty = useDirty(name, aisle, store, note, tracked, lasts);
  const valid = name.trim().length > 0;
  const save = () => {
    if (!valid) return;
    saveItem({
      ...(item ? { id: item.id } : {}),
      name: name.trim(),
      aisle,
      store,
      note: note.trim(),
      tracked,
      lastsDays: parseInt(lasts, 10) || null,
    });
    back();
  };
  const learned = item && !item.lastsDays ? lastsDays(item) : null;

  return (
    <FormScreen dirty={dirty} title={item ? item.name : t('New pantry item')} right={<Button small label={t('Save')} onPress={save} disabled={!valid} />}>
      <Field label={t('Name')} value={name} onChangeText={setName} placeholder={t('e.g. Dish soap')} autoFocus={!item} />
      <Field label={t('Note (optional)')} value={note} onChangeText={setNote} placeholder={t('e.g. 2 packs, the big bottle')} />

      <Section title={t('Aisle')}>
        <Chips one={t('Aisle')}>
          {AISLES.map((a) => (
            <Chip key={a} label={t(a)} active={aisle === a} onPress={() => setAisle(a)} />
          ))}
        </Chips>
      </Section>

      {stores.length > 0 && (
        <Section title={t('Buy it at')}>
          <Chips one={t('Buy it at')}>
            <Chip label={t('Any store')} active={store === null} onPress={() => setStore(null)} />
            {stores.map((s) => (
              <Chip key={s.id} label={s.name} icon="storefront-outline" active={store === s.id} onPress={() => setStore(s.id)} />
            ))}
          </Chips>
        </Section>
      )}

      <Section>
        <ToggleRow label={t('Keep in pantry')} hint={t('Stays after you buy it so Gawain can track how long it lasts. Off for one-off buys.')} value={tracked} onChange={setTracked} />
        {tracked && (
          <>
            <Field label={t('One purchase lasts about … days')} value={lasts} onChangeText={(v) => setLasts(v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={learned ? t('{n} (learned from your purchases)', { n: learned }) : t('Leave blank to learn it')} />
            {item && item.bought.length > 0 && (
              <Text style={styles.help}>
                {t(item.bought.length === 1 ? 'Bought {n} time, last {day}.' : 'Bought {n} times, last {day}.', { n: item.bought.length, day: fmtDay(item.bought[item.bought.length - 1], now) })}
              </Text>
            )}
          </>
        )}
      </Section>

      {item && (
        <View style={{ flexDirection: 'row', marginTop: 20 }}>
          <Button
            small
            kind="danger"
            icon="trash-outline"
            label={t('Remove')}
            onPress={() => {
              removeItem(item.id);
              back();
            }}
          />
        </View>
      )}
    </FormScreen>
  );
}

const styles = themed(() => ({
  help: { fontSize: 13, color: C.muted, marginTop: 8 },
}));
