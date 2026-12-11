import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useState } from 'react';
import { I18nManager, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MotionPressable, ReducedMotion } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import { MachineLoadChoice } from './machine-load-choice';

export type ExerciseMenuAnchor = { x: number; y: number; width: number; height: number };

export function WorkoutExerciseMenu({ anchor, name, load, onSwap, onClose }: {
  anchor: ExerciseMenuAnchor;
  name: string;
  load?: { pinMode: boolean; disabled: boolean; onChange: (pinMode: boolean) => Promise<boolean> };
  onSwap?: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const [swapping, setSwapping] = useState(false);
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const leftEdge = insets.left + 8;
  const rightEdge = width - insets.right - 8;
  const menuWidth = Math.min(rightEdge - leftEdge, Math.max(208, 166 * fontScale));
  const anchorX = I18nManager.isRTL ? anchor.x : anchor.x + anchor.width - menuWidth;
  const left = Math.max(leftEdge, Math.min(anchorX, rightEdge - menuWidth));
  const top = insets.top + 8;
  const bottom = height - insets.bottom - 8;
  const below = Math.max(0, bottom - anchor.y - anchor.height - 4);
  const above = Math.max(0, anchor.y - 4 - top);
  const opensBelow = below >= (load ? 236 : 64) || below >= above;
  const maxHeight = opensBelow ? below : above;

  return (
    <Modal transparent visible={!swapping} animationType={reduced ? 'none' : 'fade'}
      onRequestClose={onClose} onDismiss={swapping ? onSwap : undefined} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close exercise options"
          style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityViewIsModal style={[styles.menu, {
          left,
          width: menuWidth,
          ...(opensBelow ? { top: anchor.y + anchor.height + 4 } : { bottom: height - anchor.y + 4 }),
        }]}>
          <ScrollView style={{ maxHeight, flexGrow: 0 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {load && <MachineLoadChoice name={name} pinMode={load.pinMode} disabled={load.disabled} menu
              onChange={async (pinMode) => {
                const saved = await load.onChange(pinMode);
                if (saved) onClose();
                return saved;
              }} />}
            {onSwap && <MotionPressable accessibilityRole="button" accessibilityLabel={`Swap ${name}`}
              onPress={Platform.OS === 'ios' ? () => setSwapping(true) : onSwap} style={styles.item}>
              <MaterialCommunityIcons name="swap-horizontal" size={20} color={colors.primary} accessible={false} />
              <Text style={styles.label}>Swap exercise</Text>
            </MotionPressable>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  overlay: { flex: 1 },
  menu: { position: 'absolute', borderRadius: 16, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  content: { padding: 4 },
  item: { minHeight: 48, paddingHorizontal: 10, gap: 8, flexDirection: 'row', alignItems: 'center' },
  label: { flexShrink: 1, color: colors.onSurface, fontSize: 14, fontWeight: '800' },
}));
