import { trainingDay } from './history.ts';
import { recapPinKgPerLevel, workingVolume } from './workout.ts';
import type { AssessmentWorkout } from './ranking/workout-results.ts';

export const ageBands = ['12–17', '18–35', '36–59', '60–79', '80+'] as const;
export type Comparison = { sex: 'female' | 'male'; ageBand: typeof ageBands[number] };
export type StrengthContext = Comparison & { bodyweightKg: number };
export type Profile = {
  name: string;
  bio?: string;
  photo?: string;
  coverPhoto?: string;
  bodyweightKg?: number;
  comparison?: Comparison;
  weighIns: { day: string; kg: number }[];
  checkedWeek?: string;
  haptics?: boolean;
};

export type ProfileAction =
  | { type: 'edit'; name: string; bio?: string; photo?: string; coverPhoto?: string | null; bodyweightKg?: number; comparison?: Comparison }
  | { type: 'same' | 'skip' }
  | { type: 'weigh'; kg: number }
  | { type: 'haptics'; enabled: boolean };

export const defaultProfile: Profile = { name: 'lxdi', weighIns: [] };
export const profileBioLimit = 80;

export function summarizeProfileWorkouts(history: AssessmentWorkout[]) {
  let durationSeconds = 0;
  let volumeKg = 0;
  let estimatedVolume = false;
  const workoutsByDay: Record<string, number> = {};
  for (const workout of history) {
    const day = workout.localTrainingDay ?? trainingDay(new Date(workout.completedAt));
    workoutsByDay[day] = (workoutsByDay[day] ?? 0) + 1;
    durationSeconds += workout.durationSeconds;
    volumeKg += workingVolume(workout.exercises, recapPinKgPerLevel);
    estimatedVolume ||= workout.exercises.some(lift => lift.sets.some(set => !set.isWarmup && set.pinLevel !== undefined));
  }
  return { workouts: history.length, durationSeconds, volumeKg, ...(estimatedVolume && { estimatedVolume }), workoutsByDay };
}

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
  const isLocalPhoto = (photo?: string | null) => !photo || /^data:image\/(jpeg|png|webp);base64,[\w+/]+=*$/.test(photo);
  if (action.type === 'edit' && (!isLocalPhoto(action.photo) || !isLocalPhoto(action.coverPhoto))) {
    throw new Error('Choose a local image file.');
  }
  const next = action.type === 'edit'
    ? { ...profile, name: action.name.trim(), photo: action.photo, bodyweightKg: kg, comparison: action.comparison,
      ...(action.bio !== undefined && { bio: action.bio.trim().slice(0, profileBioLimit) || undefined }),
      ...(action.coverPhoto !== undefined && { coverPhoto: action.coverPhoto ?? undefined }) }
    : { ...profile, bodyweightKg: kg };
  if (kg === undefined || (action.type === 'edit' && kg === profile.bodyweightKg)) return next;
  return { ...next, checkedWeek: week, weighIns: [...profile.weighIns.filter((point) => point.day !== day), { day, kg }] };
}

export function profileContext(profile: Profile): StrengthContext | undefined {
  return profile.comparison && profile.bodyweightKg
    ? { ...profile.comparison, bodyweightKg: profile.bodyweightKg }
    : undefined;
}
