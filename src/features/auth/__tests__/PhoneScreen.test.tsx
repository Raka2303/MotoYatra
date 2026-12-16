import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';
import { sendOtp } from '../api';
import { PhoneScreen } from '../PhoneScreen';

jest.mock('../api', () => ({ sendOtp: jest.fn() }));

async function setup() {
  const navigation = { navigate: jest.fn() };
  await render(
    <PhoneScreen
      navigation={navigation as never}
      route={{ key: 'Phone', name: 'Phone' } as never}
    />,
  );
  return navigation;
}

describe('PhoneScreen', () => {
  beforeEach(() => jest.mocked(sendOtp).mockReset());

  it('rejects an invalid number without calling the server', async () => {
    await setup();
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '12345');
    await fireEvent.press(screen.getByText('Send code'));
    expect(
      await screen.findByText('Enter a 10-digit Indian mobile number'),
    ).toBeTruthy();
    expect(sendOtp).not.toHaveBeenCalled();
  });

  it('sends the code and moves to the OTP screen', async () => {
    jest.mocked(sendOtp).mockResolvedValue(undefined);
    const navigation = await setup();
    await fireEvent.changeText(
      screen.getByLabelText('Mobile number'),
      '98765 43210',
    );
    await fireEvent.press(screen.getByText('Send code'));
    await waitFor(() =>
      expect(navigation.navigate).toHaveBeenCalledWith('Otp', {
        phone: '+919876543210',
      }),
    );
    expect(sendOtp).toHaveBeenCalledWith('+919876543210');
  });
});
