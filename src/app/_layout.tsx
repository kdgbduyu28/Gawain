import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import type { ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Pressable, Text, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Announcer } from '../components/Announcer';
import { Background } from '../components/Background';
import { UndoToast } from '../components/UndoToast';
import { WebNotifier } from '../components/WebNotifier';
import { installErrorReporting, reportError } from '../lib/report';
import { startSync } from '../lib/sync/engine';
import { IS_WEB } from '../lib/web';
// Registers the background geofence task at startup (phone builds only).
import '../lib/places';
import { setLang, t } from '../i18n';
import { useHome } from '../store/useHome';
import { C, Scheme, setScheme } from '../theme';

installErrorReporting();

export default function RootLayout() {
  const system = useColorScheme();
  const pref = useHome((s) => s.settings.theme);
  const lang = useHome((s) => s.settings.lang);
  // Signed out (or in builds without Supabase) this does nothing.
  useEffect(startSync, []);
  const scheme: Scheme = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  // Swap the palette before anything below renders; the key re-renders the
  // whole app so every screen and cached style picks up the change.
  setScheme(scheme);
  setLang(lang);
  // Screen readers pick their voice from the page language.
  useEffect(() => {
    if (IS_WEB) document.documentElement.lang = lang;
  }, [lang]);
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, primary: C.primary, background: C.bg, card: C.card, text: C.text, border: C.line },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider value={navTheme}>
          <View key={`${scheme}-${lang}`} style={{ flex: 1, backgroundColor: C.bg }}>
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="welcome" options={{ gestureEnabled: false }} />
              <Stack.Screen name="chore" options={{ presentation: 'modal' }} />
              <Stack.Screen name="item" options={{ presentation: 'modal' }} />
              <Stack.Screen name="timer" options={{ presentation: 'modal' }} />
              <Stack.Screen name="calendars" />
              <Stack.Screen name="meals/setup" options={{ gestureEnabled: false }} />
              <Stack.Screen name="meals/dish" />
              <Stack.Screen name="meals/list" />
              <Stack.Screen name="meals/cook" />
              <Stack.Screen name="meals/party" />
              <Stack.Screen name="meals/split" />
              <Stack.Screen name="account" />
              <Stack.Screen name="smarthome" />
              <Stack.Screen name="speaker" />
              <Stack.Screen name="trigger" options={{ presentation: 'modal' }} />
            </Stack>
            <UndoToast />
            <Background />
            {IS_WEB ? <WebNotifier /> : <Announcer />}
          </View>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Shown instead of the app when a screen throws while rendering. Uses the palette and
 *  language the layout last set, since the providers above it are gone at this point. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => reportError(error), [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: C.bg }}>
      <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '700', color: C.text, textAlign: 'center' }}>
        {t('Something went wrong')}
      </Text>
      <Text style={{ marginTop: 8, fontSize: 15, color: C.muted, textAlign: 'center', maxWidth: 360 }}>
        {t('This screen hit an error. Try again, and if it keeps happening, restart the app.')}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void retry()}
        style={({ pressed }) => ({ marginTop: 20, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999, backgroundColor: C.primary, opacity: pressed ? 0.85 : 1 })}
      >
        <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '600' }}>{t('Retry')}</Text>
      </Pressable>
    </View>
  );
}
