import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Button, Card, Chip, Chips, Label, LinkRow, Note, Screen, Section, Status, TimeField, ToggleRow } from '../../components/bits';
import { CALENDAR_SUPPORTED, calendarAccess } from '../../lib/calendar';
import { LOCATION_SUPPORTED } from '../../lib/places';
import { useSync } from '../../lib/sync/engine';
import { fmtClock, weekdayName } from '../../lib/time';
import { IS_WEB, WebPermission, downloadJson, installState, onInstallChange, pickJson, promptInstall, requestWebNotify, webNotifyPermission } from '../../lib/web';
import { useHome } from '../../store/useHome';
import { Lang, t as tr } from '../../i18n';
import { C } from '../../theme';

const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'fil', label: 'Filipino' },
];

const CONTACT_EMAIL = 'timothyborja28@gmail.com';

export default function Settings() {
  const settings = useHome((s) => s.settings);
  const blocks = useHome((s) => s.blocks);
  const places = useHome((s) => s.places);
  const triggers = useHome((s) => s.triggers);
  const speakerOn = useHome((s) => s.settings.announce.on);
  const calendarBusy = useHome((s) => s.calendarBusy);
  const calendarError = useHome((s) => s.calendarError);
  const setSettings = useHome((s) => s.setSettings);
  const { workDays, workStart, workEnd } = settings.schedule;
  const days = workDays.length === 5 && [1, 2, 3, 4, 5].every((d) => workDays.includes(d)) ? tr('Mon–Fri') : workDays.map(weekdayName).join(', ');
  const home = places.find((p) => p.kind === 'home');
  const stores = places.filter((p) => p.kind === 'store').length;
  const sync = useSync();

  return (
    <Screen title={tr('Settings')}>
      {sync.configured && (
        <Section title={tr('Account')}>
          <Card>
            <LinkRow
              icon={sync.email ? 'cloud-done-outline' : 'person-circle-outline'}
              label={sync.email ?? tr('Sign in to sync')}
              hint={tr(
                !sync.email
                  ? 'Optional. Back up and use Gawain on your phone and computer.'
                  : sync.status === 'choose'
                    ? 'Choose how to put your data together'
                    : sync.status === 'offline'
                      ? 'Offline, will sync later'
                      : sync.status === 'error'
                        ? "Couldn't sync"
                        : 'Syncing between your devices',
              )}
              onPress={() => router.push('/account')}
            />
          </Card>
        </Section>
      )}

      <Section title={tr('Your day')}>
        <Card>
          <LinkRow
            icon="briefcase-outline"
            label={tr('Work schedule & meetings')}
            hint={`${days}, ${fmtClock(workStart)}–${fmtClock(workEnd)} · ${blocks.length === 1 ? tr('1 regular meeting') : tr('{n} regular meetings', { n: blocks.length })}`}
            onPress={() => router.push('/schedule')}
          />
          {CALENDAR_SUPPORTED && (
            <ToggleRow
              label={tr("Read this phone's calendars")}
              hint={tr(settings.useCalendar ? 'Busy times only, read-only.' : 'Google, Outlook or iCloud accounts signed in on this phone.')}
              value={settings.useCalendar}
              onChange={async (v) => {
                if (v && !(await calendarAccess(true))) return;
                setSettings({ useCalendar: v });
              }}
            />
          )}
          <LinkRow
            icon="calendar-outline"
            label={tr(CALENDAR_SUPPORTED ? 'Calendars and links' : 'Connect a calendar')}
            hint={
              calendarError
                ? calendarError
                : settings.icsUrls.length || settings.useCalendar
                  ? calendarBusy.length === 1
                    ? tr('1 busy time this week')
                    : tr('{n} busy times this week', { n: calendarBusy.length })
                  : tr('Paste a Google or Outlook iCal link')
            }
            onPress={() => router.push('/calendars')}
          />
        </Card>
      </Section>

      <Section title={tr('Reminders')}>
        <Card>
          {IS_WEB && <WebNotifyRow />}
          <ToggleRow
            label={tr(IS_WEB ? 'Reminders' : 'Notifications')}
            value={settings.notifications}
            onChange={async (v) => {
              if (v && IS_WEB) await requestWebNotify();
              setSettings({ notifications: v });
            }}
          />
          <ToggleRow
            label={tr('Suggest chores in free time')}
            hint={tr("A nudge when a gap between meetings fits a chore that's due")}
            value={settings.gapNudges}
            disabled={!settings.notifications}
            onChange={(v) => setSettings({ gapNudges: v })}
          />
          <ToggleRow
            label={tr('Morning summary')}
            hint={tr("What's due today and what's on the list")}
            value={settings.digest !== null}
            disabled={!settings.notifications}
            onChange={(v) => setSettings({ digest: v ? '08:00' : null })}
          />
          {settings.digest && (
            <View style={{ paddingVertical: 12 }}>
              <TimeField label={tr('Summary time')} value={settings.digest} onChange={(c) => setSettings({ digest: c })} />
            </View>
          )}
          <LinkRow
            icon="navigate-outline"
            label={tr('Away from home')}
            hint={
              !LOCATION_SUPPORTED
                ? tr('Phone app only')
                : settings.awayReminders
                  ? `${tr('On')} · ${tr(home ? 'home set' : 'home not set')} · ${stores === 1 ? tr('1 store') : tr('{n} stores', { n: stores })}`
                  : tr('Grocery list when you leave home or reach a store')
            }
            onPress={() => router.push('/places')}
          />
        </Card>
      </Section>

      <Section title={tr('Smart home')}>
        <Card>
          {sync.configured && (
            <LinkRow
              icon="bulb-outline"
              label={tr('Buttons, smart plugs & Home Assistant')}
              hint={
                triggers.length
                  ? `${triggers.length === 1 ? tr('1 trigger') : tr('{n} triggers', { n: triggers.length })}${sync.email ? '' : ` · ${tr('sign in to receive events')}`}`
                  : tr('Mark chores done with a button or NFC tag; know when the washer finishes')
              }
              onPress={() => router.push('/smarthome')}
            />
          )}
          <LinkRow
            icon="volume-high-outline"
            label={tr('Say reminders out loud')}
            hint={tr(speakerOn ? 'On, through Home Assistant' : 'On a Sonos or Google Nest speaker, through Home Assistant')}
            onPress={() => router.push('/speaker')}
          />
        </Card>
      </Section>

      {IS_WEB && <WebAppSection />}

      <Section title={tr('Appearance')}>
        <Label>{tr('Theme')}</Label>
        <Chips one={tr('Theme')}>
          {(['system', 'light', 'dark'] as const).map((t) => (
            <Chip key={t} label={tr(t === 'system' ? 'Match phone' : t[0].toUpperCase() + t.slice(1))} active={settings.theme === t} onPress={() => setSettings({ theme: t })} />
          ))}
        </Chips>
        <Label>{tr('Language')}</Label>
        <Chips one={tr('Language')}>
          {LANGS.map((l) => (
            <Chip key={l.id} label={l.label} active={settings.lang === l.id} onPress={() => setSettings({ lang: l.id })} />
          ))}
        </Chips>
        <Text style={{ fontSize: 12, color: C.muted, marginTop: 8, lineHeight: 17 }}>
          {tr('Recipe steps and ingredient names stay in English.')}
        </Text>
      </Section>

      <Section title={tr('Contact')}>
        <Card>
          <LinkRow
            icon="mail-outline"
            label={tr('Contact me')}
            hint={tr('Bugs, ideas or questions: {email}', { email: CONTACT_EMAIL })}
            onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}?subject=Gawain`).catch(() => {})}
          />
        </Card>
      </Section>

      <Section title={tr('About')}>
        <Text style={{ color: C.muted, fontSize: 13, lineHeight: 19 }}>
          {tr(sync.email ? 'Gawain keeps everything on this device and syncs your chores, groceries and work hours through your account.' : 'Gawain keeps everything on this device.')}{' '}
          {tr("It never writes to your calendar. In the browser, calendar links are fetched through Gawain's server, which passes the calendar along without storing it.")}
        </Text>
      </Section>
    </Screen>
  );
}

/** Browser notifications only fire while Gawain is open in a tab or installed as an app. */
function WebNotifyRow() {
  const [perm, setPerm] = useState<WebPermission>(webNotifyPermission());
  if (perm === 'unsupported') return <Note>{tr("This browser can't show notifications. Gawain will show reminders inside the page while it's open.")}</Note>;
  return (
    <>
      <Note icon="notifications-outline">
        {tr('In the browser, reminders only arrive while Gawain is open (a background tab is fine). Install it for the best results.')}
        {perm === 'denied' ? ` ${tr("Notifications are blocked for this site; allow them in the browser's site settings.")}` : ''}
      </Note>
      {perm === 'default' && (
        <View style={{ flexDirection: 'row', marginTop: 10, marginBottom: 4 }}>
          <Button small kind="soft" icon="notifications-outline" label={tr('Allow notifications')} onPress={() => requestWebNotify().then(setPerm)} />
        </View>
      )}
    </>
  );
}

function WebAppSection() {
  const [install, setInstall] = useState(installState());
  const signedIn = useSync((s) => !!s.email);
  const [msg, setMsg] = useState<string | null>(null);
  const { backup, restore } = useHome.getState();
  useEffect(() => onInstallChange(() => setInstall(installState())), []);

  return (
    <Section title={tr('Web app')}>
      <Card>
        {install === 'prompt' && (
          <LinkRow icon="download-outline" label={tr('Install Gawain')} hint={tr('Opens like an app, works offline, keeps your data safer')} onPress={() => promptInstall().then(() => setInstall(installState()))} />
        )}
        {install === 'ios' && (
          <LinkRow
            icon="share-outline"
            label={tr('Add to Home Screen')}
            hint={tr("In Safari, tap Share, then Add to Home Screen. Needed for notifications on iPhone, and Safari may clear data of sites you don't open for a week.")}
            onPress={() => setMsg(tr('Tap the Share button in Safari\'s toolbar, then "Add to Home Screen".'))}
          />
        )}
        {install === 'installed' && <LinkRow icon="checkmark-circle-outline" label={tr('Installed')} hint={tr('Running as an app')} onPress={() => {}} />}
        <LinkRow
          icon="cloud-download-outline"
          label={tr('Back up')}
          hint={`${tr('Save your chores, pantry and settings to a file.')}${signedIn ? '' : ` ${tr('Your data lives only in this browser.')}`}`}
          onPress={() => {
            const d = new Date();
            downloadJson(`gawain-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`, backup());
            setMsg(tr('Backup saved to your downloads.'));
          }}
        />
        <LinkRow
          icon="cloud-upload-outline"
          label={tr('Restore from backup')}
          hint={tr("Replaces everything here with the file's contents")}
          onPress={() =>
            pickJson()
              .then((data) => {
                if (data === null || !window.confirm(tr('Replace everything in Gawain with this backup?'))) return;
                restore(data);
                setMsg(tr('Restored.'));
              })
              .catch((e: Error) => setMsg(e.message))
          }
        />
        <Status>{msg && <Text style={{ color: C.muted, fontSize: 13, marginTop: 10 }}>{msg}</Text>}</Status>
      </Card>
    </Section>
  );
}
