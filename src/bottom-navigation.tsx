import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, useState } from 'react';
import { Animated, I18nManager, StyleSheet, View } from 'react-native';

import { MotionPressable, motion, nativeMotion } from './motion';
import { createThemedStyles, useTheme } from './theme';
import type { NavigationTab } from './view-models/use-gym-tracker-view-model';

const destinations = [
  { id: 'home', label: 'Home', icon: 'home-variant-outline', activeIcon: 'home-variant' },
  { id: 'history', label: 'History', icon: 'clipboard-text-clock-outline', activeIcon: 'clipboard-text-clock' },
  { id: 'progress', label: 'Progress', icon: 'chart-line', activeIcon: 'chart-box' },
  { id: 'profile', label: 'Profile', icon: 'account-outline', activeIcon: 'account' },
] as const;

export function BottomNavigation({ current, disabled, reduceMotion, onSelect }: {
  current: NavigationTab;
  disabled: boolean;
  reduceMotion: boolean;
  onSelect: (destination: NavigationTab) => void;
}) {
  const { colors } = useTheme();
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
    <SafeAreaView edges={['bottom']} style={styles.bar}>
      <View
        accessibilityRole="tablist"
        style={styles.destinations}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {itemWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.indicatorSlot,
              { width: itemWidth, transform: [{ translateX: Animated.multiply(position, travel) }] },
            ]}
          >
            <View style={styles.indicator} />
          </Animated.View>
        )}
        {destinations.map(({ id, icon, activeIcon, label }) => {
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
              <View style={styles.icon}>
                <MaterialCommunityIcons
                  name={selected ? activeIcon : icon}
                  size={24}
                  color={selected ? colors.onPrimaryContainer : colors.onSurfaceVariant}
                  accessible={false}
                />
              </View>
            </MotionPressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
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
  icon: { height: 32, justifyContent: 'center' },
}));
