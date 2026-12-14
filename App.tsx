import { useFonts } from 'expo-font';
import { Outfit_800ExtraBold } from '@expo-google-fonts/outfit/800ExtraBold';
import { GymTrackerScreen } from './src/views/gym-tracker-screen';

export default function App() {
  const [loaded, error] = useFonts({ OutfitBold: Outfit_800ExtraBold });
  if (!loaded && !error) return null;
  return <GymTrackerScreen />;
}
