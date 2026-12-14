import { useFonts } from 'expo-font';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Outfit_800ExtraBold } from '@expo-google-fonts/outfit/800ExtraBold';
import { GymTrackerScreen } from './src/views/gym-tracker-screen';

export default function App() {
  const [loaded, error] = useFonts({ OutfitBold: Outfit_800ExtraBold, OutfitMedium: Outfit_600SemiBold });
  if (!loaded && !error) return null;
  return <GymTrackerScreen />;
}
