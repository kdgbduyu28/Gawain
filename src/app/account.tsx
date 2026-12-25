import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Field, Note, Screen, Section, Status, confirm } from '../components/bits';
import { chooseFirstSync, signOut, syncNow, useSync } from '../lib/sync/engine';
import { supabase } from '../lib/supabase';
import { fmtTime } from '../lib/time';
import { IS_WEB } from '../lib/web';
import { C, themed } from '../theme';
import { t } from '../i18n';

/** Where Google and email sign-in links come back to. */
function returnUrl(): string {
  return IS_WEB ? `${window.location.origin}/account` : Linking.createURL('/account');
}

function ago(at: number | null): string {
  if (!at) return t('Not synced yet');
  const min = Math.round((Date.now() - at) / 60_000);
  if (min < 1) return t('Synced just now');
  if (min < 60) return t('Synced {n} min ago', { n: min });
  return t('Synced at {time}', { time: fmtTime(at) });
}

export default function AccountScreen() {
  const { configured, email, status } = useSync();
  // On phones, an email link opens gawain://account?code=… and the code is exchanged here.
  const { code } = useLocalSearchParams<{ code?: string }>();
  useEffect(() => {
    if (!IS_WEB && code && supabase) supabase.auth.exchangeCodeForSession(code).catch(() => {});
  }, [code]);

  return (
    <Screen stack title={t('Account & sync')} subtitle={t('Optional. Gawain works the same without an account.')}>
      {!configured ? (
        <Section>
          <Note>{t("Sync isn't set up in this version of Gawain. Everything stays on this device.")}</Note>
        </Section>
      ) : email ? (
        status === 'choose' ? (
          <ChooseFirstSync />
        ) : (
          <SignedIn />
        )
      ) : (
        <SignIn />
      )}

      <Section title={t('What syncs')}>
        <Text style={styles.help}>
          {t("Signed in, your chores, done history, pantry, grocery list, meal plan (with what's been cooked and what's in the kitchen), weekly meetings, work hours and smart-home triggers are kept in your account and synced between your phone and browsers. When two devices change the same thing, the later change wins.")}
        </Text>
        <Text style={[styles.help, { marginTop: 8 }]}>
          {t("Staying on this device only: calendar links (they're secret), which phone calendars to read, saved home and store locations, the store each item is set to, timers, your smart-home link, theme, language and notification choices.")}
        </Text>
      </Section>
    </Screen>
  );
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const db = supabase!;

  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const google = () =>
    run(async () => {
      const redirectTo = returnUrl();
      if (IS_WEB) {
        const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
        if (error) throw error;
        return; // the page goes to Google and comes back signed in
      }
      const { data, error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
      if (error) throw error;
      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (res.type !== 'success') return;
      const back = new URL(res.url).searchParams.get('code');
      if (!back) throw new Error(t('Google sign-in did not finish. Try again.'));
      const { error: e2 } = await db.auth.exchangeCodeForSession(back);
      if (e2) throw e2;
    });

  const sendLink = () =>
    run(async () => {
      const to = email.trim();
      if (!/^\S+@\S+\.\S+$/.test(to)) throw new Error(t("That doesn't look like an email address."));
      const { error } = await db.auth.signInWithOtp({ email: to, options: { emailRedirectTo: returnUrl(), shouldCreateUser: true } });
      if (error) throw error;
      setSentTo(to);
    });

  const verify = () =>
    run(async () => {
      const { error } = await db.auth.verifyOtp({ email: sentTo!, token: token.trim(), type: 'email' });
      if (error) throw error;
    });

  return (
    <>
      <Section title={t('Sign in')}>
        <Text style={styles.help}>
          {t('Sign in to back up your chores and groceries and use them on more than one device. Whatever is on this device now comes with you.')}
        </Text>
        <View style={{ marginTop: 14 }}>
          <Button icon="logo-google" kind="soft" label={t('Continue with Google')} onPress={google} disabled={busy} />
        </View>
      </Section>
      <Section title={t('Or with email')}>
        {sentTo ? (
          <Card>
            <Text style={styles.body}>
              {t(
                IS_WEB
                  ? 'We sent a sign-in link to {email}. Open it in this browser; a link opened somewhere else signs in there instead. If the email has a code, you can type it here.'
                  : 'We sent a sign-in link to {email}. Open it on this phone; a link opened somewhere else signs in there instead. If the email has a code, you can type it here.',
                { email: sentTo },
              )}
            </Text>
            <Field label={t('Code (if the email has one)')} value={token} onChangeText={setToken} keyboardType="number-pad" autoComplete="one-time-code" maxLength={10} onSubmitEditing={verify} />
            <View style={styles.row}>
              <Button label={t('Sign in')} onPress={verify} disabled={busy || token.trim().length < 6} />
              <Button kind="ghost" label={t('Use another email')} onPress={() => setSentTo(null)} />
            </View>
          </Card>
        ) : (
          <>
            <Field
              accessibilityLabel={t('Email')}
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              onSubmitEditing={sendLink}
            />
            <View style={styles.row}>
              <Button icon="mail-outline" label={t('Email me a sign-in link')} onPress={sendLink} disabled={busy || !email.trim()} />
            </View>
          </>
        )}
        <Status>{error && <Text style={styles.error}>{error}</Text>}</Status>
      </Section>
    </>
  );
}

function SignedIn() {
  const { email, status, error, lastSyncedAt, pending } = useSync();
  const line =
    status === 'syncing'
      ? t('Syncing…')
      : status === 'offline'
        ? pending
          ? t(pending === 1 ? "Offline. 1 change will sync when you're back online." : "Offline. {n} changes will sync when you're back online.", { n: pending })
          : t("Offline. Changes will sync when you're back online.")
        : status === 'error'
          ? t("Couldn't sync")
          : ago(lastSyncedAt);
  return (
    <Section title={t('Signed in')}>
      <Card>
        <Text style={styles.title}>{email}</Text>
        <Status>
          <Text style={styles.body}>{line}</Text>
        </Status>
        {status === 'error' && error && <Text style={styles.error}>{error}</Text>}
        <View style={styles.row}>
          <Button small kind="soft" icon="sync-outline" label={t('Sync now')} onPress={() => syncNow()} disabled={status === 'syncing'} />
          <Button
            small
            kind="ghost"
            icon="log-out-outline"
            label={t('Sign out')}
            onPress={async () => {
              if (await confirm(t('Sign out?'), t('Everything stays on this device. It just stops syncing.'), t('Sign out'))) signOut();
            }}
          />
        </View>
      </Card>
    </Section>
  );
}

function ChooseFirstSync() {
  const email = useSync((s) => s.email);
  return (
    <Section title={t('Put your data together')}>
      <Card>
        <Text style={styles.title}>{t('{email} already has chores or groceries', { email: email ?? '' })}</Text>
        <Text style={styles.body}>
          {t("This device has some too. Combine them to keep both (anything that's on both stays as the account has it), or replace what's here with the account's.")}
        </Text>
        <View style={styles.row}>
          <Button label={t('Combine')} icon="git-merge-outline" onPress={() => chooseFirstSync('merge')} />
          <Button
            kind="danger"
            label={t("Use the account's")}
            onPress={async () => {
              if (await confirm(t("Replace this device's data?"), t("Chores, history, groceries and meetings here are replaced with the account's."), t('Replace'))) {
                await chooseFirstSync('replace');
                router.replace('/');
              }
            }}
          />
        </View>
        <View style={{ marginTop: 6 }}>
          <Button small kind="ghost" label={t('Sign out instead')} onPress={() => signOut()} />
        </View>
      </Card>
    </Section>
  );
}

const styles = themed(() => ({
  help: { color: C.muted, fontSize: 14, lineHeight: 20 },
  title: { color: C.text, fontSize: 16, fontWeight: '600' },
  body: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  error: { color: C.dangerText, fontSize: 13, marginTop: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
}));
