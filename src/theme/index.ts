// Design tokens from the MotoYatra UI mockups (Royal purple theme).
export const colors = {
  background: '#F7F5FA',
  surface: '#FFFFFF',
  ink: '#16181D',
  inkSoft: '#23262E',
  text: '#16181D',
  textBody: '#3A3F4A',
  textMuted: '#5B6170',
  textFaint: '#9AA0AA',
  onDark: '#FFFFFF',
  onDarkMuted: '#C9CDD4',
  onDarkFaint: '#A9AFB9',
  primary: '#7E22CE',
  primaryDark: '#6B21A8',
  primaryTint: '#F3E8FF',
  primaryText: '#FFFFFF',
  border: '#E2DDEA',
  borderSoft: '#E7E3EE',
  borderStrong: '#D7D1E2',
  divider: '#EEEAF3',
  verified: '#0B5F58',
  danger: '#B42318',
};

export const fonts = {
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semibold: 'Inter-SemiBold',
  headingMedium: 'SpaceGrotesk-Medium',
  headingSemibold: 'SpaceGrotesk-SemiBold',
  headingBold: 'SpaceGrotesk-Bold',
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 20, xl: 32 };

export const radius = { sm: 10, md: 14, lg: 18, xl: 20, pill: 999 };

export const typography = {
  title: {
    fontFamily: fonts.headingBold,
    fontSize: 28,
    letterSpacing: -0.5,
    color: colors.text,
  },
  heading: {
    fontFamily: fonts.headingSemibold,
    fontSize: 18,
    color: colors.text,
  },
  body: { fontFamily: fonts.regular, fontSize: 15, color: colors.text },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  caption: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  label: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted },
};
