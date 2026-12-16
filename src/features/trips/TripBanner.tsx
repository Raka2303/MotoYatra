import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

// The illustrated landscape strip at the top of a trip card, as in the mockups:
// mountain peaks for Himalayan trips, rolling hills elsewhere.
const PALETTES = [
  { sky: '#CFE0EA', far: '#9DB7C6', near: '#5E7F92' },
  { sky: '#DCE8D2', far: '#A9C69A', near: '#5F8A52' },
  { sky: '#E6DCCB', far: '#C7B18E', near: '#8E6F4A' },
  { sky: '#D3E4EC', far: '#9CC3CF', near: '#4F8C8A' },
];

function paletteFor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 1_000_003;
  }
  return PALETTES[Math.abs(hash) % PALETTES.length];
}

type Props = {
  seed: string;
  peaks: boolean;
  height?: number;
  children?: React.ReactNode;
};

export function TripBanner({ seed, peaks, height = 128, children }: Props) {
  const p = paletteFor(seed);
  return (
    <View style={[styles.banner, { height, backgroundColor: p.sky }]}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 350 128"
        preserveAspectRatio="xMidYMax slice"
        style={StyleSheet.absoluteFill}
        accessible={false}
      >
        {peaks ? (
          <>
            <Path
              d="M0 128 L0 70 L50 30 L95 62 L150 14 L210 58 L260 26 L310 54 L350 34 L350 128 Z"
              fill={p.far}
            />
            <Path
              d="M0 128 L0 96 L60 66 L120 92 L180 70 L240 96 L300 74 L350 90 L350 128 Z"
              fill={p.near}
            />
          </>
        ) : (
          <>
            <Path
              d="M0 128 L0 76 C 60 50, 110 60, 170 70 S 280 46, 350 64 L350 128 Z"
              fill={p.far}
            />
            <Path
              d="M0 128 L0 100 C 70 84, 140 104, 210 90 S 300 86, 350 96 L350 128 Z"
              fill={p.near}
            />
          </>
        )}
        <Path
          d="M20 112 C 90 96, 140 120, 200 98 S 300 90, 330 72"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={2.5}
          strokeDasharray="6 6"
        />
        <Circle cx="20" cy="112" r="5" fill="#FFFFFF" />
        <Circle cx="330" cy="72" r="5" fill="#FFFFFF" />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { overflow: 'hidden' },
});
