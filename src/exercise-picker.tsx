import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusInput, MotionPressable, Reveal } from './motion';
import { MotionSheet } from './motion-sheet';
import { matchesExerciseSearch, type Exercise } from './exercises';
import { exerciseGoalMuscles, muscleName, suggestExerciseSwaps } from './training-plan';
import { createThemedStyles, useTheme } from './theme';

function exerciseTargetLabel(exercise: Exercise) {
  const goals = exerciseGoalMuscles(exercise);
  const isBack = exercise.muscleGroup.trim().toLowerCase() === 'back';
  return goals.length > 1 || (isBack && goals.length === 1)
    ? goals.map((muscle) => muscleName[muscle]).join(' · ')
    : exercise.subTarget;
}

export function ExercisePicker({ selected, catalog, swapping, onSelect, onClose }: {
  selected?: string;
  catalog: Exercise[];
  swapping?: Exercise;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const search = query.trim().toLowerCase();
  const suggestions = swapping ? suggestExerciseSwaps(swapping, catalog) : [];
  const showingSuggestions = !!swapping && !showAll && !search && suggestions.length > 0;
  const matches = showingSuggestions ? suggestions : catalog.filter((exercise) =>
    matchesExerciseSearch(`${exercise.name} ${exercise.muscleGroup} ${exerciseTargetLabel(exercise)}`, search));

  return (
    <MotionSheet onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.content}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>{swapping ? 'Swap exercise' : 'Choose exercise'}</Text>
            <MotionPressable accessibilityLabel="Close exercise picker" accessibilityRole="button" onPress={() => dismiss()} style={styles.close}>
              <MaterialCommunityIcons name="close" size={24} color={colors.onSurface} accessible={false} />
            </MotionPressable>
          </View>
          {swapping && <Text style={styles.context}>{swapping.name}</Text>}
          <View style={styles.search}>
            <MaterialCommunityIcons name="magnify" size={22} color={colors.onSurfaceVariant} accessible={false} />
            <FocusInput
              focusColor={colors.primary}
              accessibilityLabel="Search exercises"
              placeholder="Search exercises or muscles"
              placeholderTextColor={colors.onSurfaceVariant}
              value={query}
              onChangeText={setQuery}
              style={styles.searchInput}
            />
          </View>
          <Reveal change={showingSuggestions ? 'suggestions' : search ? 'search' : 'catalog'} style={styles.results}>
            <FlatList
              data={matches}
              keyExtractor={({ id }) => id}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={showingSuggestions
                ? <Text accessibilityRole="header" style={styles.context}>Similar exercises</Text>
                : undefined}
              renderItem={({ item }) => (
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: item.id === selected }}
                  android_ripple={{ color: item.id === selected ? colors.surfaceHigh : colors.primaryContainer }}
                  onPress={() => dismiss(() => onSelect(item.id))}
                  style={[styles.option, item.id === selected && styles.selected]}
                >
                  <View style={styles.optionCopy}>
                    <Text style={styles.optionText}>{item.name}</Text>
                    {!!item.subTarget && <Text style={styles.context}>{exerciseTargetLabel(item)}</Text>}
                  </View>
                  {item.id === selected && <MaterialCommunityIcons name="check" size={22} color={colors.primary} accessible={false} />}
                </MotionPressable>
              )}
              ListFooterComponent={showingSuggestions ? (
                <MotionPressable accessibilityRole="button" android_ripple={{ color: colors.primaryContainer }}
                  onPress={() => setShowAll(true)} style={styles.option}>
                  <Text style={styles.browse}>Browse all exercises</Text>
                </MotionPressable>
              ) : undefined}
              ListEmptyComponent={<Text style={styles.empty}>{search ? 'No exercises match your search.' : 'No exercises available.'}</Text>}
            />
          </Reveal>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  content: { flex: 1, gap: 12, paddingHorizontal: 20, paddingTop: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { color: colors.onSurface, fontSize: 24, fontWeight: '700', flexShrink: 1 },
  close: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  search: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, backgroundColor: colors.surfaceHigh, borderRadius: 26, boxShadow: depth.recessed, borderWidth: 1, borderColor: colors.outline },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.onSurface, fontSize: 16 },
  results: { flex: 1 },
  option: { overflow: 'hidden', minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  selected: { backgroundColor: colors.primaryContainer },
  optionCopy: { flex: 1, gap: 2 },
  context: { color: colors.onSurfaceVariant, fontSize: 14 },
  browse: { color: colors.primary, fontSize: 16, fontWeight: '700' },
  optionText: { color: colors.onSurface, fontSize: 16, flexShrink: 1 },
  empty: { color: colors.onSurfaceVariant, fontSize: 16, padding: 14 },
}));
