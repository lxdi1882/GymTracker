import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MotionPressable, Reveal } from '../motion';
import { createThemedStyles, useTheme } from '../theme';

export type MachineLoadPreferences = {
  pinIds: readonly string[];
  saving: boolean;
  change: (exerciseId: string, pinMode: boolean) => Promise<boolean>;
};

export function MachineLoadChoice({ name, pinMode, disabled, onChange, menu = false }: {
  name: string;
  pinMode: boolean;
  disabled: boolean;
  onChange: (pinMode: boolean) => Promise<boolean>;
  menu?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState('');

  async function choose(next: boolean) {
    if (next === pinMode || await onChange(next)) setExpanded(false);
    else setError('Couldn’t save the load type. Try again.');
  }

  return (
    <View>
      <MotionPressable accessibilityRole="button" accessibilityLabel={`${name} load type, ${pinMode ? 'Pin level' : 'Weight'}`}
        accessibilityState={{ expanded }} disabled={disabled} style={[styles.toggle, menu && styles.menuToggle]}
        onPress={() => { setError(''); setExpanded(!expanded); }}>
        {menu && <MaterialCommunityIcons name={pinMode ? 'tune-vertical' : 'weight'} size={20} color={colors.primary} accessible={false} />}
        <Text style={[styles.label, menu && styles.menuLabel]}>{pinMode ? 'Pin level' : 'Weight'}</Text>
        <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.primary} accessible={false} />
      </MotionPressable>
      {expanded && (
        <Reveal change="load type choices" distance={5} style={styles.choices}>
          {[false, true].map((next) => (
            <MotionPressable key={String(next)} pressCorners={[14, 10]} accessibilityRole="radio" accessibilityState={{ checked: next === pinMode }}
              disabled={disabled} onPress={() => void choose(next)} style={[styles.choice, next === pinMode && styles.selected]}>
              <Text style={[styles.label, next === pinMode && styles.selectedLabel]}>{next ? 'Pin level' : 'Weight'}</Text>
              {next === pinMode && <MaterialCommunityIcons name="check" size={18} color={colors.onPrimaryContainer} accessible={false} />}
            </MotionPressable>
          ))}
          <Text style={styles.hint}>Top slot is 1.</Text>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        </Reveal>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  toggle: { minHeight: 48, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4 },
  menuToggle: { alignSelf: 'stretch', paddingHorizontal: 10, gap: 8 },
  menuLabel: { flex: 1, color: colors.onSurface },
  choices: { padding: 8, gap: 8, borderRadius: 20, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  choice: { minHeight: 48, paddingHorizontal: 10, borderRadius: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selected: { backgroundColor: colors.primaryContainer },
  label: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  selectedLabel: { color: colors.onPrimaryContainer },
  hint: { color: colors.onSurfaceVariant, paddingHorizontal: 10, paddingBottom: 4 },
  error: { color: colors.error, paddingHorizontal: 10 },
}));
