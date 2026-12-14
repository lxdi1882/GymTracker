import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated, Easing, Platform, Pressable, StyleSheet, TextInput, View,
  type PressableProps, type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';

export const ReducedMotion = createContext(true);
export const nativeMotion = Platform.OS !== 'web';
export const motion = {
  press: { stiffness: 680, damping: 40, mass: 0.7 },
  release: { stiffness: 495, damping: 19, mass: 0.8 },
  spatial: { stiffness: 360, damping: 25, mass: 0.9 },
  effects: { stiffness: 1600, damping: 80, mass: 1 },
  enter: Easing.out(Easing.cubic),
  exit: Easing.inOut(Easing.cubic),
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function MotionPressable({ style, disabled, accessibilityState, onPressIn, onPressOut, pressCorners, pressFill, ...props }:
  Omit<PressableProps, 'style'> & {
    style?: StyleProp<ViewStyle>;
    pressCorners?: [rest: number, pressed: number];
    pressFill?: [rest: string, pressed: string];
  }) {
  const reduced = useContext(ReducedMotion);
  const pressure = useRef(new Animated.Value(0)).current;

  useLayoutEffect(() => {
    if (disabled) pressure.setValue(0);
    return () => pressure.stopAnimation();
  }, [disabled, pressure]);

  function animate(pressed: boolean) {
    if (reduced) {
      pressure.setValue(pressed ? 1 : 0);
      return;
    }
    if (pressed) pressure.setValue(0.45);
    Animated.spring(pressure, {
      ...(pressed ? motion.press : motion.release),
      overshootClamping: pressed,
      toValue: pressed ? 1 : 0,
      useNativeDriver: nativeMotion,
      isInteraction: false,
    }).start();
  }

  return (
    <AnimatedPressable
      {...props}
      accessibilityState={accessibilityState}
      aria-checked={props['aria-checked'] ?? accessibilityState?.checked}
      aria-disabled={props['aria-disabled'] ?? accessibilityState?.disabled}
      aria-expanded={props['aria-expanded'] ?? accessibilityState?.expanded}
      aria-selected={props['aria-selected'] ?? accessibilityState?.selected}
      disabled={disabled}
      onPressIn={(event) => { animate(true); onPressIn?.(event); }}
      onPressOut={(event) => { animate(false); onPressOut?.(event); }}
      style={[
        style,
        pressCorners && { borderRadius: pressure.interpolate({
          inputRange: [0, 1], outputRange: pressCorners, extrapolate: 'clamp',
        }) },
        pressFill && { backgroundColor: pressure.interpolate({
          inputRange: [0.35, 1], outputRange: pressFill, extrapolate: 'clamp',
        }) },
        !disabled && { opacity: pressure.interpolate({ inputRange: [0, 1], outputRange: [1, 0.78], extrapolate: 'clamp' }) },
        !disabled && !reduced && { transform: [{ scale: pressure.interpolate({ inputRange: [0, 1], outputRange: [1, 0.943] }) }] },
      ]}
    />
  );
}

export function FocusInput({ style, focusColor, onFocus, onBlur, ...props }: TextInputProps & { focusColor: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      {...props}
      onFocus={(event) => { setFocused(true); onFocus?.(event); }}
      onBlur={(event) => { setFocused(false); onBlur?.(event); }}
      style={[style, styles.input, { borderColor: focused ? focusColor : 'transparent' }]}
    />
  );
}

export function Reveal({ change, children, distance = 8, style, springFade = false, popIn = false }: {
  change: string | number;
  children: ReactNode;
  distance?: number;
  style?: StyleProp<ViewStyle>;
  springFade?: boolean;
  popIn?: boolean;
}) {
  const reduced = useContext(ReducedMotion);
  const opacity = useRef(new Animated.Value(1)).current;
  const offset = useRef(new Animated.Value(0)).current;
  useLayoutEffect(() => {
    opacity.setValue(reduced ? 0.85 : 0.58);
    offset.setValue(reduced ? 0 : distance);
    const fadeConfig = { toValue: 1, useNativeDriver: nativeMotion, isInteraction: false };
    const animation = Animated.parallel([
      springFade && !reduced
        ? Animated.spring(opacity, { ...fadeConfig, ...motion.effects, overshootClamping: true })
        : Animated.timing(opacity, { ...fadeConfig, duration: reduced ? 90 : 185, easing: motion.enter }),
      Animated.spring(offset, { toValue: 0, ...motion.spatial, useNativeDriver: nativeMotion, isInteraction: false }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [change, distance, opacity, offset, reduced, springFade]);
  return <Animated.View style={[style, { opacity, transform: [
    { translateY: offset },
    { scale: popIn && !reduced ? offset.interpolate({ inputRange: [0, distance], outputRange: [1, 0.46] }) : 1 },
  ] }]}>{children}</Animated.View>;
}

export function Disclosure({ open, children, onOpened, spring = false, change }: {
  open: boolean; children: ReactNode; onOpened?: () => void; spring?: boolean; change?: string | number;
}) {
  const reduced = useContext(ReducedMotion);
  const [retained, setRetained] = useState(false);
  const [measured, setMeasured] = useState(0);
  const lastContent = useRef<ReactNode>(null);
  const height = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const afterOpen = useRef(onOpened);
  useLayoutEffect(() => { afterOpen.current = onOpened; }, [onOpened]);

  useLayoutEffect(() => {
    if (open) {
      lastContent.current = children;
      setRetained(true);
    }
  }, [children, open]);

  useLayoutEffect(() => {
    if (open && measured === 0) return;
    if (!open && !retained) return;
    if (reduced) {
      height.setValue(open ? measured : 0);
      opacity.setValue(open ? 1 : 0);
      if (!open) {
        setRetained(false);
        return;
      }
      const frame = requestAnimationFrame(() => afterOpen.current?.());
      return () => cancelAnimationFrame(frame);
    }
    const layout = { toValue: open ? measured : 0, useNativeDriver: false, isInteraction: false };
    const resize = spring
      ? Animated.spring(height, { ...layout, ...motion.spatial, overshootClamping: true })
      : Animated.timing(height, { ...layout, duration: open ? 230 : 195, easing: open ? motion.enter : motion.exit });
    const animation = Animated.parallel([
      resize,
      Animated.timing(opacity, {
        toValue: open ? 1 : 0, duration: open ? 180 : 135,
        easing: motion.enter, useNativeDriver: nativeMotion, isInteraction: false,
      }),
    ]);
    animation.start(({ finished }) => {
      if (!finished) return;
      if (open) {
        afterOpen.current?.();
      } else {
        setRetained(false);
        setMeasured(0);
      }
    });
    return () => animation.stop();
  }, [change, height, measured, opacity, open, reduced, retained, spring]);

  if (!open && !retained) return null;

  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      aria-hidden={!open}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      style={[styles.clip, { height }]}
    >
      <Animated.View style={[styles.measure, { opacity }]}>
        <View onLayout={(event) => setMeasured(event.nativeEvent.layout.height)}>
          {open ? children : lastContent.current}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 10 },
  clip: { overflow: 'hidden' },
  measure: { position: 'absolute', top: 0, left: 0, right: 0 },
});
