import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusInput, MotionPressable, Reveal } from './motion';
import { MotionSheet } from './motion-sheet';
import { matchesExerciseSearch, type Exercise } from './exercises';
import { suggestExerciseSwaps } from './training-plan';
import { colors, depth } from './theme';

export function ExercisePicker({ selected, catalog, swapping, onSelect, onClose }: {
  selected: string;
  catalog: Exercise[];
  swapping?: Exercise;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const search = query.trim().toLowerCase();
  const suggestions = swapping ? suggestExerciseSwaps(swapping, catalog) : [];
  const showingSuggestions = !!swapping && !showAll && !search && suggestions.length > 0;
  const matches = showingSuggestions ? suggestions : catalog.filter(({ name }) => matchesExerciseSearch(name, search));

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
              placeholder={swapping ? 'Search all exercises' : 'Search exercises'}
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
              renderItem={({ item: { id, name, subTarget } }) => (
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: id === selected }}
                  android_ripple={{ color: id === selected ? colors.surfaceHigh : colors.primaryContainer }}
                  onPress={() => dismiss(() => onSelect(id))}
                  style={[styles.option, id === selected && styles.selected]}
                >
                  <View style={styles.optionCopy}>
                    <Text style={styles.optionText}>{name}</Text>
                    {swapping && <Text style={styles.context}>{subTarget}</Text>}
                  </View>
                  {id === selected && <MaterialCommunityIcons name="check" size={22} color={colors.primary} accessible={false} />}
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

const styles = StyleSheet.create({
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
});
