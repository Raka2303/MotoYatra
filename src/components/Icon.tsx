import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme';

// Stroke icons drawn to match the mockups (24×24 grid, 2px stroke).
export type IconName =
  | 'bell'
  | 'search'
  | 'compass'
  | 'calendar'
  | 'user'
  | 'chevron-right'
  | 'motorcycle'
  | 'flag'
  | 'wallet'
  | 'plus'
  | 'chat'
  | 'megaphone'
  | 'send'
  | 'chat-plus'
  | 'users'
  | 'lock'
  | 'clock'
  | 'shield'
  | 'pin';

type Props = {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
};

export function Icon({
  name,
  size = 24,
  color = colors.text,
  strokeWidth = 2,
}: Props) {
  const common = {
    fill: 'none',
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      {name === 'bell' && (
        <>
          <Path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" {...common} />
          <Path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" {...common} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx="11" cy="11" r="7" {...common} />
          <Path d="m20 20-3.5-3.5" {...common} />
        </>
      )}
      {name === 'compass' && (
        <>
          <Circle cx="12" cy="12" r="9" {...common} />
          <Path d="m15.5 8.5-2 5-5 2 2-5z" {...common} />
        </>
      )}
      {name === 'calendar' && (
        <>
          <Rect x="3" y="5" width="18" height="16" rx="2" {...common} />
          <Path d="M16 3v4M8 3v4M3 10h18" {...common} />
        </>
      )}
      {name === 'user' && (
        <>
          <Circle cx="12" cy="8" r="4" {...common} />
          <Path d="M4 21a8 8 0 0 1 16 0" {...common} />
        </>
      )}
      {name === 'flag' && (
        <>
          <Path d="M5 21V4" {...common} />
          <Path d="M5 4h11l-2 4 2 4H5" {...common} />
        </>
      )}
      {name === 'wallet' && (
        <>
          <Rect x="3" y="6" width="18" height="14" rx="2" {...common} />
          <Path d="M3 10h18M16 15h2" {...common} />
        </>
      )}
      {name === 'chat' && (
        <Path
          d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"
          {...common}
        />
      )}
      {name === 'megaphone' && (
        <>
          <Path
            d="M3 10v4a1 1 0 0 0 1 1h2l8 4V5L6 9H4a1 1 0 0 0-1 1z"
            {...common}
          />
          <Path d="M18 9a4 4 0 0 1 0 6M7 15l1 5h3l-1-4" {...common} />
        </>
      )}
      {name === 'send' && (
        <Path d="M4 12 20 4l-6 16-3-7z M11 13l9-9" {...common} />
      )}
      {name === 'chat-plus' && (
        <>
          <Path
            d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"
            {...common}
          />
          <Path d="M12 9v6M9 12h6" {...common} />
        </>
      )}
      {name === 'users' && (
        <>
          <Circle cx="9" cy="8" r="3.5" {...common} />
          <Path d="M2.5 20a6.5 6.5 0 0 1 13 0" {...common} />
          <Path
            d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"
            {...common}
          />
        </>
      )}
      {name === 'lock' && (
        <>
          <Rect x="5" y="11" width="14" height="10" rx="2" {...common} />
          <Path d="M8 11V8a4 4 0 0 1 8 0v3" {...common} />
        </>
      )}
      {name === 'clock' && (
        <>
          <Circle cx="12" cy="12" r="9" {...common} />
          <Path d="M12 7v5l3 2" {...common} />
        </>
      )}
      {name === 'shield' && (
        <Path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" {...common} />
      )}
      {name === 'pin' && (
        <>
          <Path
            d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"
            {...common}
          />
          <Circle cx="12" cy="10" r="2.5" {...common} />
        </>
      )}
      {name === 'plus' && <Path d="M12 5v14M5 12h14" {...common} />}
      {name === 'chevron-right' && <Path d="m9 18 6-6-6-6" {...common} />}
      {name === 'motorcycle' && (
        <>
          <Circle cx="5.5" cy="16.5" r="3.5" {...common} />
          <Circle cx="18.5" cy="16.5" r="3.5" {...common} />
          <Path
            d="M5.5 16.5 9 10h5l4.5 6.5M14 10l-1-3h3M9 10l2 6.5h2"
            {...common}
          />
        </>
      )}
    </Svg>
  );
}
