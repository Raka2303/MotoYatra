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

export const env = {
  appEnv: Config.APP_ENV ?? 'dev',
  supabaseUrl: required('SUPABASE_URL'),
  supabaseAnonKey: required('SUPABASE_ANON_KEY'),
};
