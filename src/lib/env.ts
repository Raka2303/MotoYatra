import { Platform } from 'react-native';
import Config from 'react-native-config';

function required(name: 'SUPABASE_URL' | 'SUPABASE_ANON_KEY'): string {
  const value = Config[name];
  if (!value) {
    throw new Error(
      `${name} is missing. Copy .env.example to .env.dev and fill it in.`,
    );
  }
  return value;
}

const LOOPBACK = /^(https?:\/\/)(127\.0\.0\.1|localhost|10\.0\.2\.2)(?=[:/]|$)/;

/**
 * Points a local Supabase URL at the computer running it, whichever simulator
 * the app is in. The Android emulator reaches the computer at 10.0.2.2; the
 * iOS simulator at 127.0.0.1. Other URLs (a LAN IP for a real phone, or a
 * hosted project) are left alone.
 */
export function localUrlFor(url: string, os: string = Platform.OS): string {
  return url.replace(
    LOOPBACK,
    (_, scheme: string) =>
      `${scheme}${os === 'android' ? '10.0.2.2' : '127.0.0.1'}`,
  );
}

export const env = {
  appEnv: Config.APP_ENV ?? 'dev',
  supabaseUrl: localUrlFor(required('SUPABASE_URL')),
  supabaseAnonKey: required('SUPABASE_ANON_KEY'),
};
