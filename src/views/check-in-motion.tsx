import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useEffect, useRef } from 'react';
import { Animated, AppState, Easing, StyleSheet } from 'react-native';

import { motion, nativeMotion, ReducedMotion } from '../motion';
import { createThemedStyles, useTheme } from '../theme';

export function CheckInEmblem({ icon, active = true, idle = false, accent = false }: {
  icon: 'weather-night' | 'lightning-bolt' | 'weather-night-partly-cloudy' | 'feather';
  active?: boolean;
  idle?: boolean;
  accent?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const arrival = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    arrival.setValue(reduced ? 1 : 0);
    if (reduced) return;
    const animation = Animated.spring(arrival, { ...motion.release, toValue: 1, useNativeDriver: nativeMotion, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [arrival, reduced, icon]);

  useEffect(() => {
    if (!active || !idle || reduced) return;
    const breathe = (toValue: number) => Animated.timing(drift, {
      toValue, duration: 1650, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeMotion, isInteraction: false,
    });
    const loop = Animated.loop(Animated.sequence([breathe(1), breathe(0)]));
    const sync = (state: string | null) => {
      if (state === 'active' || state === null) loop.start();
      else { loop.stop(); drift.setValue(0); }
    };
    sync(AppState.currentState ?? null);
    const listener = AppState.addEventListener('change', sync);
    return () => { listener.remove(); loop.stop(); drift.setValue(0); };
  }, [active, drift, idle, reduced]);

  return (
    <Animated.View aria-hidden style={[styles.emblem, accent && styles.accent, { transform: [
      { scale: arrival.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) },
      { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
      { rotate: drift.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '6deg'] }) },
    ] }]}>
      <MaterialCommunityIcons name={icon} size={24} color={accent ? colors.onSecondaryContainer : colors.onPrimaryContainer} />
    </Animated.View>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  accent: { backgroundColor: colors.secondaryContainer, borderRadius: 24 },
  emblem: { width: 44, height: 44, borderRadius: 16, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' },
}));
