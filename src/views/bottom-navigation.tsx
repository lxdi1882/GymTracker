import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, useState } from 'react';
import { Animated, I18nManager, StyleSheet, Text, View } from 'react-native';

import { bold, ink, mango, paper } from './rhythm';
import { MotionPressable, motion, nativeMotion } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import type { NavigationTab } from '../view-models/use-gym-tracker-view-model';

const destinations = [
  { id: 'home', label: 'Home', icon: 'home-variant-outline', activeIcon: 'home-variant' },
  { id: 'history', label: 'History', icon: 'clipboard-text-clock-outline', activeIcon: 'clipboard-text-clock' },
  { id: 'profile', label: 'Profile', icon: 'account-outline', activeIcon: 'account' },
] as const;

export function BottomNavigation({ current, disabled, reduceMotion, onSelect }: {
  current: NavigationTab;
  disabled: boolean;
  reduceMotion: boolean;
  onSelect: (destination: NavigationTab) => void;
}) {
  const { colors, pop } = useTheme();
  const styles = useStyles();
  const index = destinations.findIndex(({ id }) => id === current);
  const position = useRef(new Animated.Value(index)).current;
  const [width, setWidth] = useState(0);
  const itemWidth = width / destinations.length;
  const travel = I18nManager.isRTL ? -itemWidth : itemWidth;

  useEffect(() => {
    if (reduceMotion) {
      position.setValue(index);
      return;
    }

    const animation = Animated.spring(position, {
      toValue: index,
      ...motion.release,
      useNativeDriver: nativeMotion,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [index, position, reduceMotion]);

  return (
    <SafeAreaView edges={['bottom']} style={pop ? styles.popBar : styles.bar}>
      <View
        accessibilityRole="tablist"
        style={[styles.destinations, pop && styles.dock]}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {itemWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.indicatorSlot, pop && { top: 6 },
              { width: itemWidth, transform: [{ translateX: Animated.multiply(position, travel) }] },
            ]}
          >
            <View style={[styles.indicator, pop && styles.bubble]} />
          </Animated.View>
        )}
        {destinations.map(({ id, icon, activeIcon, label }, i) => {
          const selected = current === id;
          return (
            <MotionPressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
              onPress={() => onSelect(id)}
              style={[styles.tab]}
            >
              <Animated.View style={[styles.icon, pop && !reduceMotion && {
                transform: [{ translateY: position.interpolate({ inputRange: [i - 1, i - 0.3, i, i + 0.3, i + 1],
                  outputRange: [0, -4, 0, -4, 0], extrapolate: 'clamp' }) },
                  { scale: position.interpolate({
                  inputRange: [i - 1, i - 0.24, i, i + 0.24, i + 1],
                  outputRange: [1, 1.19, 1.07, 1.19, 1], extrapolate: 'clamp',
                }) }],
              }]}>
                <MaterialCommunityIcons
                  name={selected ? activeIcon : icon}
                  size={pop ? 21 : 24}
                  color={pop ? selected ? ink : paper : selected ? colors.onPrimaryContainer : colors.onSurfaceVariant}
                  accessible={false}
                />
                {pop && <Text maxFontSizeMultiplier={1.3} style={[styles.label, { color: selected ? ink : paper }]}>{label}</Text>}
              </Animated.View>
            </MotionPressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  popBar: { backgroundColor: colors.surface, paddingHorizontal: 20, paddingVertical: 6 },
  dock: { borderRadius: 36, backgroundColor: colors.navigationSurface, maxWidth: 440, minHeight: 62 },
  label: { ...bold, fontSize: 12 },
  bubble: { borderRadius: 26, width: '90%', maxWidth: 128, height: 50, backgroundColor: mango },
  bar: {
    backgroundColor: colors.navigationSurface,
    borderTopColor: colors.outlineVariant,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  destinations: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    flexDirection: 'row',
  },
  indicatorSlot: { position: 'absolute', top: 7, start: 0, alignItems: 'center' },
  indicator: { width: 57, height: 34, borderRadius: 17, backgroundColor: colors.primaryContainer, boxShadow: depth.recessed },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  icon: { alignItems: 'center', height: 32, justifyContent: 'center' },
}));
