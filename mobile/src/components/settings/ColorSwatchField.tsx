import React, { useId, useRef, useState } from 'react';
import { View, Text, GestureResponderEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAppTheme } from '@/theme';
import { contrastText, parseHexRgb, rgbToHex } from '@/config/theme';
import { useI18n } from '@/i18n';

interface ColorSwatchFieldProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

type Channel = 'r' | 'g' | 'b';

export function ColorSwatchField({ label, value, onChange }: ColorSwatchFieldProps) {
  const { colors, styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
  const parsed = parseHexRgb(value);
  const rgb = parsed ?? { r: 63, g: 81, b: 181 };
  const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
  const channels: { key: Channel; label: string; color: string }[] = [
    { key: 'r', label: 'R', color: colors.red },
    { key: 'g', label: 'G', color: colors.green },
    { key: 'b', label: 'B', color: colors.indigo },
  ];

  const setChannel = (channel: Channel, next: number) => {
    onChange(
      rgbToHex(channel === 'r' ? next : rgb.r, channel === 'g' ? next : rgb.g, channel === 'b' ? next : rgb.b),
    );
  };

  return (
    <View style={ui.rgbCard}>
      <View style={ui.rgbHeader}>
        <Text style={ui.rgbLabel}>{label}</Text>
        <Text style={ui.rgbHex}>{hex}</Text>
      </View>
      <View style={[ui.rgbPreview, { backgroundColor: hex }]} />
      {channels.map((channel) => (
        <RgbSpectrumBar
          key={channel.key}
          label={channel.label}
          accent={channel.color}
          value={rgb[channel.key]}
          current={hex}
          start={spectrumEnd(rgb, channel.key, 0)}
          end={spectrumEnd(rgb, channel.key, 255)}
          onChange={(next) => setChannel(channel.key, next)}
        />
      ))}
    </View>
  );
}

function spectrumEnd(rgb: { r: number; g: number; b: number }, channel: Channel, amount: number): string {
  return rgbToHex(channel === 'r' ? amount : rgb.r, channel === 'g' ? amount : rgb.g, channel === 'b' ? amount : rgb.b);
}

function RgbSpectrumBar({
  label,
  accent,
  value,
  current,
  start,
  end,
  onChange,
}: {
  label: string;
  accent: string;
  value: number;
  current: string;
  start: string;
  end: string;
  onChange: (value: number) => void;
}) {
  const { styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
  const { t } = useI18n();
  const reactId = useId().replace(/:/g, '');
  const gradientId = `${reactId}-${label}`;
  const trackRef = useRef<View>(null);
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const originXRef = useRef(0);

  const measureTrack = () => {
    trackRef.current?.measureInWindow((x, _y, measuredWidth) => {
      originXRef.current = x;
      if (measuredWidth > 0) {
        widthRef.current = measuredWidth;
        setWidth(measuredWidth);
      }
    });
  };

  const apply = (event: GestureResponderEvent) => {
    const trackWidth = widthRef.current;
    if (trackWidth <= 0) return;
    const x = event.nativeEvent.pageX - originXRef.current;
    const ratio = Math.max(0, Math.min(1, x / trackWidth));
    onChange(Math.round(ratio * 255));
  };

  return (
    <View style={ui.rgbRow}>
      <Text style={[ui.rgbChannel, { color: accent }]}>{label}</Text>
      <View
        ref={trackRef}
        collapsable={false}
        style={ui.rgbTrackWrap}
        onLayout={(event) => {
          const next = event.nativeEvent.layout.width;
          widthRef.current = next;
          setWidth(next);
          measureTrack();
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(event) => {
          measureTrack();
          apply(event);
        }}
        onResponderMove={apply}
        accessibilityRole="adjustable"
        accessibilityLabel={t('color.channel', { label })}
        accessibilityValue={{ min: 0, max: 255, now: value }}
      >
        {width > 0 ? (
          <Svg width={width} height={22} pointerEvents="none">
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={start} />
                <Stop offset="1" stopColor={end} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={4} width={width} height={14} rx={7} fill={`url(#${gradientId})`} />
          </Svg>
        ) : null}
        <View
          pointerEvents="none"
          style={[
            ui.rgbThumb,
            {
              left: width > 0 ? (value / 255) * width : 0,
              backgroundColor: current,
              borderColor: contrastText(current),
            },
          ]}
        />
      </View>
      <Text style={ui.rgbValue}>{value}</Text>
    </View>
  );
}
