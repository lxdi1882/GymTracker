import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

import { MotionPressable } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import type { CheckInMetric } from '../workout-check-in';

const options = [
  { metric: 'sleepRating', label: 'Sleep', icon: 'weather-night' },
  { metric: 'energyRating', label: 'Energy', icon: 'lightning-bolt' },
] as const;

export function CheckInMetricSwitch({ metric, onChange, label }: {
  metric: CheckInMetric;
  onChange: (metric: CheckInMetric) => void;
  label: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.switch}>
      {options.map((option) => {
        const selected = metric === option.metric;
        return (
          <MotionPressable key={option.metric} accessibilityRole="tab" accessibilityLabel={option.label}
            accessibilityState={{ selected }} onPress={() => onChange(option.metric)}
            pressCorners={[selected ? 24 : 14, 12]} style={[styles.tab, selected && styles.active]}>
            <MaterialCommunityIcons aria-hidden name={option.icon} size={20}
              color={selected ? colors.onPrimaryContainer : colors.onSurfaceVariant} />
            <Text style={[styles.label, selected && styles.activeLabel]}>{option.label}</Text>
          </MotionPressable>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  switch: { flexDirection: 'row', gap: 4, backgroundColor: colors.surfaceHigh, borderRadius: 28, padding: 4 },
  tab: { flex: 1, minHeight: 48, gap: 7, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 5 },
  active: { backgroundColor: colors.primaryContainer },
  label: { color: colors.onSurface, fontWeight: '800', fontSize: 14 },
  activeLabel: { color: colors.onPrimaryContainer },
}));
