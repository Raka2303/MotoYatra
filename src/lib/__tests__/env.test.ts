import { localUrlFor } from '../env';

describe('localUrlFor', () => {
  it('uses 10.0.2.2 on the Android emulator', () => {
    expect(localUrlFor('http://127.0.0.1:54321', 'android')).toBe(
      'http://10.0.2.2:54321',
    );
    expect(localUrlFor('http://localhost:54321', 'android')).toBe(
      'http://10.0.2.2:54321',
    );
  });

  it('uses 127.0.0.1 on the iOS simulator', () => {
    expect(localUrlFor('http://10.0.2.2:54321', 'ios')).toBe(
      'http://127.0.0.1:54321',
    );
  });

  it('leaves LAN and hosted URLs alone', () => {
    expect(localUrlFor('http://192.168.1.20:54321', 'ios')).toBe(
      'http://192.168.1.20:54321',
    );
    expect(localUrlFor('https://abc.supabase.co', 'android')).toBe(
      'https://abc.supabase.co',
    );
    expect(localUrlFor('http://10.0.2.20:54321', 'ios')).toBe(
      'http://10.0.2.20:54321',
    );
  });
});
