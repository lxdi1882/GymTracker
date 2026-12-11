import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated, Keyboard, KeyboardAvoidingView, Modal, Platform, StyleSheet, useWindowDimensions,
} from 'react-native';

import { MotionPressable, ReducedMotion, motion, nativeMotion } from './motion';
import { createThemedStyles } from './theme';

type Dismiss = (afterClose?: () => void) => void;

export function MotionSheet({ children, onClose, onBack, expanded = false, compact = false, fullScreen = false, fade = false, busy = false, maxHeight }: {
  children: (dismiss: Dismiss) => ReactNode;
  onClose: () => void;
  onBack?: () => void;
  expanded?: boolean;
  compact?: boolean;
  fullScreen?: boolean;
  fade?: boolean;
  busy?: boolean;
  maxHeight?: number;
}) {
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const shown = useRef(new Animated.Value(0)).current;
  const offset = useRef(new Animated.Value(1)).current;
  const { height } = useWindowDimensions();

  useEffect(() => () => {
    shown.stopAnimation();
    offset.stopAnimation();
  }, [offset, shown]);

  function enter() {
    if (closingRef.current) return;
    Animated.parallel([
      Animated.timing(shown, { toValue: 1, duration: reduced ? 100 : 210, easing: motion.enter, useNativeDriver: nativeMotion }),
      Animated.spring(offset, { toValue: 0, ...motion.spatial, overshootClamping: true, useNativeDriver: nativeMotion }),
    ]).start();
  }

  function dismiss(afterClose = onClose) {
    if (closingRef.current || (busy && afterClose === onClose)) return;
    closingRef.current = true;
    setClosing(true);
    Keyboard.dismiss();
    const duration = reduced ? 100 : 220;
    Animated.parallel([
      Animated.timing(shown, { toValue: 0, duration, easing: motion.exit, useNativeDriver: nativeMotion }),
      Animated.timing(offset, { toValue: 1, duration, easing: motion.exit, useNativeDriver: nativeMotion }),
    ]).start(({ finished }) => { if (finished) afterClose(); });
  }

  return (
    <Modal transparent animationType="none" onShow={enter} onRequestClose={() => {
      if (closingRef.current || busy) return;
      if (onBack) onBack();
      else dismiss();
    }} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <Animated.View pointerEvents="none" style={[styles.scrim, { opacity: shown }]} />
        <MotionPressable accessible={false} onPress={() => { if (onBack) onBack(); else dismiss(); }}
          disabled={closing || busy} style={StyleSheet.absoluteFill} />
        <Animated.View accessibilityViewIsModal pointerEvents={closing ? 'none' : 'auto'} style={[
          styles.sheet, !compact && styles.standardHeight, expanded && styles.expanded, compact && styles.compact, fullScreen && styles.fullScreen,
          maxHeight !== undefined && { maxHeight },
          reduced || fade
            ? { opacity: shown }
            : { transform: [{ translateY: offset.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) }] },
        ]}>
          {children(dismiss)}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.surfaceContainer, borderTopLeftRadius: 32, borderTopRightRadius: 32, width: '100%', maxWidth: 600, alignSelf: 'center' },
  standardHeight: { height: '72%' },
  expanded: { height: '91%' },
  compact: { maxHeight: '75%' },
  fullScreen: { height: '100%', maxWidth: '100%', borderTopLeftRadius: 0, borderTopRightRadius: 0 },
}));
