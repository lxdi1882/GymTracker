import { trainingDay } from './history.ts';

export const ageBands = ['12–17', '18–35', '36–59', '60–79', '80+'] as const;
export type Comparison = { sex: 'female' | 'male'; ageBand: typeof ageBands[number] };
export type StrengthContext = Comparison & { bodyweightKg: number };
export type Profile = {
  name: string;
  photo?: string;
  bodyweightKg?: number;
  comparison?: Comparison;
  weighIns: { day: string; kg: number }[];
  checkedWeek?: string;
  haptics?: boolean;
};

export type ProfileAction =
  | { type: 'edit'; name: string; photo?: string; bodyweightKg?: number; comparison?: Comparison }
  | { type: 'same' | 'skip' }
  | { type: 'weigh'; kg: number }
  | { type: 'haptics'; enabled: boolean };

export const defaultProfile: Profile = { name: 'lxdi', weighIns: [] };

export function checkInWeek(now: Date) {
  const monday = new Date(now);
  monday.setDate(now.getDate() - (now.getDay() + 6) % 7);
  return trainingDay(monday);
}

export function updateProfile(profile: Profile, action: ProfileAction, now: Date): Profile {
  if (action.type === 'haptics') return { ...profile, haptics: action.enabled };
  const week = checkInWeek(now);
  if (action.type !== 'edit' && profile.checkedWeek === week) return profile;
  if (action.type === 'skip') return { ...profile, checkedWeek: week };
  const day = trainingDay(now);
  const kg = action.type === 'edit' ? action.bodyweightKg : action.type === 'weigh' ? action.kg : profile.bodyweightKg;
  if (kg !== undefined && (!Number.isFinite(kg) || kg <= 0)) throw new Error('Enter a positive bodyweight.');
  if (action.type !== 'edit' && kg === undefined) throw new Error('Enter your bodyweight first.');
  if (action.type === 'edit' && !action.name.trim()) throw new Error('Enter a name.');
  if (action.type === 'edit' && action.photo && !/^data:image\/(jpeg|png|webp);base64,[\w+/]+=*$/.test(action.photo)) {
    throw new Error('Choose a local image file.');
  }
  const next = action.type === 'edit'
    ? { ...profile, name: action.name.trim(), photo: action.photo, bodyweightKg: kg, comparison: action.comparison }
    : { ...profile, bodyweightKg: kg };
  if (kg === undefined || (action.type === 'edit' && kg === profile.bodyweightKg)) return next;
  return { ...next, checkedWeek: week, weighIns: [...profile.weighIns.filter((point) => point.day !== day), { day, kg }] };
}

export function profileContext(profile: Profile): StrengthContext | undefined {
  return profile.comparison && profile.bodyweightKg
    ? { ...profile.comparison, bodyweightKg: profile.bodyweightKg }
    : undefined;
}
