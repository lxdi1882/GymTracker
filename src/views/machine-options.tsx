import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { machineLabel, type Exercise } from '../exercises';
import { FocusInput, MotionPressable, Reveal } from '../motion';
import { createThemedStyles, useTheme } from '../theme';

export type MachinePicker = {
  lastUsed: Readonly<Record<string, string>>;
  create: (exerciseId: string, name: string) => Promise<Exercise>;
  remember: (exerciseId: string) => void;
};

export function MachineOptions({ machines, selected, excluded, onSelect, onCreate }: {
  machines: Exercise[];
  selected?: string;
  excluded?: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onCreate?: (name: string) => Promise<Exercise>;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [name, setName] = useState<string>();
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState('');
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function add() {
    if (!name?.trim() || !onCreate || pending.current) return;
    pending.current = true;
    setError('');
    setSaving(true);
    try {
      const machine = await onCreate(name);
      if (!mounted.current) return;
      if (excluded?.has(machine.id)) {
        setError('Already added.');
        return;
      }
      onSelect(machine.id);
    } catch {
      if (mounted.current) setError('Couldn’t add the machine. Try again.');
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <View style={styles.group}>
      {machines.map((machine) => {
        const active = selected === machine.id;
        return (
          <MotionPressable key={machine.id} accessibilityRole="radio" accessibilityState={{ checked: active }}
            pressCorners={[18, 12]} disabled={saving} onPress={() => onSelect(machine.id)}
            style={[styles.row, active && styles.selected]}>
            <Text style={[styles.name, active && styles.selectedText]}>{machineLabel(machine)}</Text>
            {active && <MaterialCommunityIcons name="check" size={21} color={colors.onPrimaryContainer} accessible={false} />}
          </MotionPressable>
        );
      })}
      {onCreate && (name === undefined ? (
        <MotionPressable accessibilityRole="button" pressCorners={[18, 12]} style={styles.add} onPress={() => setName('')}>
          <MaterialCommunityIcons name="plus" size={21} color={colors.primary} accessible={false} />
          <Text style={styles.actionText}>Add machine</Text>
        </MotionPressable>
      ) : (
        <Reveal change="add machine" distance={5} style={styles.form}>
          <Text style={styles.name}>Machine name</Text>
          <FocusInput accessibilityLabel="Machine name" focusColor={colors.primary} value={name} maxLength={40}
            editable={!saving} onChangeText={setName} onSubmitEditing={() => void add()} returnKeyType="done"
            placeholder="e.g. HOIST" placeholderTextColor={colors.onSurfaceVariant} style={styles.input} />
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <View style={styles.actions}>
            <MotionPressable accessibilityRole="button" disabled={saving} style={styles.cancel} onPress={() => { setName(undefined); setError(''); }}>
              <Text style={styles.actionText}>Cancel</Text>
            </MotionPressable>
            <MotionPressable accessibilityRole="button" accessibilityState={{ busy: saving, disabled: saving || !name.trim() }}
              disabled={saving || !name.trim()} pressCorners={[24, 16]}
              style={[styles.save, (saving || !name.trim()) && styles.disabled]} onPress={() => void add()}>
              <Text style={styles.saveText}>{saving ? 'Adding…' : 'Add'}</Text>
            </MotionPressable>
          </View>
        </Reveal>
      ))}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  group: { gap: 8, padding: 8, borderRadius: 24, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  row: { minHeight: 48, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.surfaceContainer,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  selected: { backgroundColor: colors.primaryContainer, boxShadow: depth.compact },
  name: { color: colors.onSurface, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  selectedText: { color: colors.onPrimaryContainer },
  add: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 18 },
  actionText: { color: colors.primary, fontSize: 15, fontWeight: '800' },
  form: { padding: 8, gap: 8 },
  input: { minHeight: 48, borderRadius: 16, paddingHorizontal: 12, color: colors.onSurface, fontSize: 16,
    backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
  cancel: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
  save: { minHeight: 48, paddingHorizontal: 22, justifyContent: 'center', borderRadius: 24, backgroundColor: colors.primary },
  saveText: { color: colors.onPrimary, fontSize: 15, fontWeight: '800' },
  disabled: { opacity: 0.5 },
  error: { color: colors.error, fontSize: 14 },
}));
