import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusInput, MotionPressable } from './motion';
import { MotionSheet } from './motion-sheet';
import type { Exercise } from './exercises';
import { colors, depth } from './theme';

export function ExercisePicker({ selected, catalog, onSelect, onClose }: {
  selected: string;
  catalog: Exercise[];
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const matches = catalog.filter(({ name }) => name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <MotionSheet onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.content}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>Choose exercise</Text>
            <MotionPressable accessibilityLabel="Close exercise picker" accessibilityRole="button" onPress={() => dismiss()} style={styles.close}>
              <MaterialCommunityIcons name="close" size={24} color={colors.onSurface} />
            </MotionPressable>
          </View>
          <View style={styles.search}>
            <MaterialCommunityIcons name="magnify" size={22} color={colors.onSurfaceVariant} accessible={false} />
            <FocusInput
              focusColor={colors.primary}
              accessibilityLabel="Search exercises"
              placeholder="Search exercises"
              placeholderTextColor={colors.onSurfaceVariant}
              value={query}
              onChangeText={setQuery}
              style={styles.searchInput}
            />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            {matches.map(({ id, name }) => (
              <MotionPressable
                key={id}
                accessibilityRole="button"
                accessibilityState={{ selected: id === selected }}
                onPress={() => dismiss(() => onSelect(id))}
                style={[styles.option, id === selected && styles.selected]}
              >
                <Text style={styles.optionText}>{name}</Text>
                {id === selected && <MaterialCommunityIcons name="check" size={22} color={colors.primary} accessible={false} />}
              </MotionPressable>
            ))}
            {matches.length === 0 && <Text style={styles.empty}>No exercises match your search.</Text>}
          </ScrollView>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, gap: 12, paddingHorizontal: 20, paddingTop: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { color: colors.onSurface, fontSize: 24, fontWeight: '700', flexShrink: 1 },
  close: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  search: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, backgroundColor: colors.surfaceHigh, borderRadius: 26, boxShadow: depth.recessed, borderWidth: 1, borderColor: colors.outline },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.onSurface, fontSize: 16 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  selected: { backgroundColor: colors.primaryContainer },
  optionText: { color: colors.onSurface, fontSize: 16, flexShrink: 1 },
  empty: { color: colors.onSurfaceVariant, fontSize: 16, padding: 14 },
});
