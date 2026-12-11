import { useContext, useEffect, useMemo, useRef, type MouseEvent, type ReactNode } from 'react';
import { Animated, I18nManager, PanResponder, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type ViewProps, type ViewStyle } from 'react-native';

import { MotionPressable, nativeMotion, ReducedMotion } from '../motion';
import { createThemedStyles } from '../theme';

type SetAction = {
  label: string;
  onPress: () => void;
};

const direction = I18nManager.isRTL ? 1 : -1;
const overdrag = 12;
const swipeSpring = { stiffness: 600, damping: 29, mass: 0.8, useNativeDriver: nativeMotion, isInteraction: false };

function settleSwipe(position: Animated.Value, target: number, velocity: number, reduced: boolean) {
  if (reduced) {
    position.setValue(target);
    return;
  }
  return Animated.spring(position, { ...swipeSpring, toValue: target, velocity });
}

export function WorkoutSwipeRow({ children, open, disabled, deleteAction, onOpen }: {
  children: ReactNode;
  open: boolean;
  disabled: boolean;
  deleteAction?: SetAction;
  onOpen: (open: boolean) => void;
}) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const reduced = useContext(ReducedMotion);
  const width = deleteAction ? Math.max(92, 64 * fontScale) : 0;
  const position = useRef(new Animated.Value(0)).current;
  const drag = useRef({ start: 0, delta: 0, velocity: 0, active: false });
  const current = useRef({ open, disabled, width, onOpen, reduced });
  current.current = { open, disabled, width, onOpen, reduced };

  const gesture = useMemo(() => {
    let claimedDistance = 0;

    function settle(openRow: boolean, velocity: number) {
      const row = current.current;
      settleSwipe(position, openRow ? row.width : 0, velocity, row.reduced)?.start();
    }

    function move() {
      const { width, reduced } = current.current;
      const { start, delta } = drag.current;
      const distance = Math.max(0, start + delta);
      const overshoot = reduced ? 0 : Math.max(0, distance - width);
      position.setValue(Math.min(width, distance) + overdrag * overshoot / (overshoot + 32));
    }

    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => {
        const row = current.current;
        const shouldClaim = row.width > 0 && !row.disabled && (row.open || dx * direction > 0)
          && Math.abs(dx) >= 6 && Math.abs(dx) > Math.abs(dy) * 1.3;
        // PanResponder resets dx on grant, so keep the distance that triggered the swipe.
        if (shouldClaim) claimedDistance = dx * direction;
        return shouldClaim;
      },
      onPanResponderGrant: () => {
        drag.current = { start: current.current.open ? current.current.width : 0, active: true, delta: claimedDistance, velocity: 0 };
        position.stopAnimation((value) => {
          if (!drag.current.active) return;
          drag.current.start = value;
          move();
        });
      },
      onPanResponderMove: (_, { dx }) => {
        drag.current.delta = claimedDistance + dx * direction;
        move();
      },
      onPanResponderRelease: (_, { dx, vx }) => {
        const row = current.current;
        drag.current.active = false;
        const distance = claimedDistance + dx * direction;
        const velocity = Math.max(-500, Math.min(500, vx * direction * 1000));
        const threshold = Math.min(28, row.width * 0.32);
        const next = row.open
          ? distance > -threshold && !(distance < -14 && velocity < -300)
          : distance >= threshold || (distance >= 14 && velocity > 300);
        if (next === row.open) settle(next, velocity);
        else {
          drag.current.velocity = velocity;
          row.onOpen(next);
        }
      },
      onPanResponderTerminate: () => {
        drag.current.active = false;
        settle(current.current.open, 0);
      },
      onPanResponderTerminationRequest: () => true,
    });
  }, [position]);

  useEffect(() => {
    const toValue = open ? width : 0;
    const velocity = drag.current.velocity;
    drag.current.velocity = 0;
    const slide = settleSwipe(position, toValue, velocity, reduced);
    slide?.start();
    return () => slide?.stop();
  }, [open, position, reduced, width]);

  if (!deleteAction) return children;

  const onKeyDown: ViewProps['onKeyDown'] = (event) => {
    if (disabled) return;
    const { key, shiftKey } = event.nativeEvent;
    if (key === 'ContextMenu' || (shiftKey && key === 'F10')) {
      event.preventDefault();
      onOpen(true);
    } else if (key === 'Escape' && open) {
      event.stopPropagation();
      onOpen(false);
    }
  };
  const webActions = Platform.OS === 'web' ? {
    onContextMenu: (event: MouseEvent) => {
      if (disabled) return;
      event.preventDefault();
      onOpen(true);
    },
    onKeyDown,
  } : undefined;
  const visibleDistance = position.interpolate({
    inputRange: [0, width + overdrag], outputRange: [0, width + overdrag], extrapolate: 'clamp',
  });
  const translation = Animated.multiply(visibleDistance, direction);
  const revealOffset = Animated.multiply(Animated.subtract(visibleDistance, width), direction);
  const labelMotion = reduced ? undefined : {
    opacity: position.interpolate({ inputRange: [0, width * 0.25, width * 0.8], outputRange: [0, 0, 1], extrapolate: 'clamp' }),
    transform: [{ scale: position.interpolate({
      inputRange: [0, width * 0.75, width, width + overdrag], outputRange: [0.82, 0.96, 1, 1.06], extrapolate: 'clamp',
    }) }],
  };

  return (
    <View {...gesture.panHandlers} {...webActions} style={[styles.clip, webSwipe]}>
      <Animated.View style={[styles.foreground, { transform: [{ translateX: translation }] }]}>
        {children}
        {open && <Pressable accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill}
          onPress={() => onOpen(false)} />}
      </Animated.View>
      <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} aria-hidden={!open}
        style={[styles.actions, { width: width + overdrag, transform: [{ translateX: revealOffset }] }]}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={deleteAction.label}
          disabled={disabled || !open} onPress={deleteAction.onPress} pressCorners={[12, 8]} style={[styles.action, { width }]}>
          <Animated.Text style={[styles.actionText, labelMotion]}>Delete</Animated.Text>
        </MotionPressable>
      </Animated.View>
    </View>
  );
}

const webSwipe: ViewStyle | undefined = Platform.OS === 'web' ? { touchAction: 'pan-y', userSelect: 'none' } as ViewStyle : undefined;

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  clip: { borderRadius: 12, overflow: 'hidden' },
  foreground: { zIndex: 1 },
  actions: { position: 'absolute', end: -overdrag, top: 0, bottom: 0, borderRadius: 12, backgroundColor: colors.error },
  action: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 6, borderRadius: 12 },
  actionText: { color: colors.surface, textAlign: 'center', fontSize: 13, fontWeight: '800' },
}));
