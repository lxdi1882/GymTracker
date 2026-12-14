import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react';
import { AppState } from 'react-native';

type Cue = 'step' | 'set' | 'finish' | 'record';
const Sounds = createContext<(cue: Cue) => void>(() => {});
export const useAppSound = () => useContext(Sounds);

export function AppSounds({ muted, children }: { muted: boolean; children: ReactNode }) {
  const step = useAudioPlayer(require('../assets/sounds/step.wav'));
  const set = useAudioPlayer(require('../assets/sounds/set.wav'));
  const finish = useAudioPlayer(require('../assets/sounds/finish.wav'));
  const record = useAudioPlayer(require('../assets/sounds/record.wav'));
  const ready = useRef(false);

  useEffect(() => {
    // Leave the lifter's music playing. Audio failure should never block logging.
    let active = true;
    void setAudioModeAsync({ interruptionMode: 'mixWithOthers', playsInSilentMode: false })
      .then(() => { ready.current = active; }).catch(() => {});
    return () => { active = false; ready.current = false; };
  }, []);

  const play = useCallback((cue: Cue) => {
    if (muted || !ready.current || AppState.currentState === 'background') return;
    const player = { step, set, finish, record }[cue];
    void player.seekTo(0).then(() => {
      if (ready.current) player.play();
    }).catch(() => {});
  }, [muted, step, set, finish, record]);

  return <Sounds.Provider value={play}>{children}</Sounds.Provider>;
}
