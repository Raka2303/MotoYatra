import { forgetThisDevice } from '@/features/notifications/api';
import { supabase } from '@/lib/supabase';

export async function sendOtp(phone: string) {
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) {
    throw error;
  }
}

export async function verifyOtp(phone: string, token: string) {
  const { error } = await supabase.auth.verifyOtp({
    phone,
    token,
    type: 'sms',
  });
  if (error) {
    throw error;
  }
}

export async function signOut() {
  // While still signed in: stop this phone getting this account's notifications.
  await forgetThisDevice();
  await supabase.auth.signOut();
}
