export const colors = {
  background: '#FFFFFF',
  surface: '#F5F5F4',
  text: '#1C1917',
  textMuted: '#57534E',
  primary: '#C2410C',
  primaryText: '#FFFFFF',
  border: '#E7E5E4',
  danger: '#B91C1C',
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

export const radius = { sm: 6, md: 10, lg: 16 };

export const typography = {
  title: { fontSize: 24, fontWeight: '700' as const, color: colors.text },
  heading: { fontSize: 18, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 16, color: colors.text },
  caption: { fontSize: 13, color: colors.textMuted },
};
