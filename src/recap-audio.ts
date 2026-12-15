import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useContext, useLayoutEffect, useRef, createContext } from 'react';
import { AppState } from 'react-native';

// Independent voices let a short hit sound over a ringing chord. Alternate hits
// so fast sets don't seek the previous voice while it's still playing.
const samples = {
  promotion: require('../assets/sounds/promotion.wav'),
  finish: require('../assets/sounds/finish.wav'),
  record: require('../assets/sounds/record.wav'),
  beat: require('../assets/sounds/beat.wav'),
  ticks: require('../assets/sounds/ticks.wav'),
  land: require('../assets/sounds/land.wav'),
  glide: require('../assets/sounds/glide.wav'),
  goal: require('../assets/sounds/goal.wav'),
  charge: require('../assets/sounds/charge.wav'),
  level: require('../assets/sounds/level.wav'),
  shine: require('../assets/sounds/shine.wav'),
};

type Cue = keyof typeof samples;
type Play = (cue: Cue, pitch?: number, volume?: number) => void;
export const RecapSound = createContext<Play>(() => {});
export const useRecapSound = () => useContext(RecapSound);

export function useRecapAudio(muted: boolean, promotion = false) {
  const bank = useRef(new Map<Cue, AudioPlayer[]>());
  const stopped = useRef(false);

  const stop = useCallback(() => {
    stopped.current = true;
    for (const voices of bank.current.values()) {
      for (const player of voices) player.pause();
    }
  }, []);

  useLayoutEffect(() => {
    if (muted) return;
    stopped.current = false;
    const players = bank.current;
    for (const key of Object.keys(samples) as Cue[]) {
      if ((key === 'promotion') !== promotion) continue;
      const voices: AudioPlayer[] = [];
      players.set(key, voices);
      try {
        for (let i = 0; i < (key === 'beat' ? 2 : 1); i++) {
          const player = createAudioPlayer(samples[key]);
          voices.push(player);
          player.shouldCorrectPitch = false;
        }
      } catch {
        // A missing decoder must not interrupt the saved workout.
      }
    }
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') stop();
    });
    return () => {
      subscription.remove();
      stopped.current = true;
      for (const voices of players.values()) {
        for (const player of voices) player.remove();
      }
      players.clear();
    };
  }, [muted, promotion, stop]);

  const play = useCallback<Play>((cue, pitch = 1, volume = 1) => {
    const voices = bank.current.get(cue);
    if (stopped.current || !voices?.length) return;
    const player = voices.shift()!;
    voices.push(player);
    player.volume = volume;
    player.setPlaybackRate(pitch);
    void player.seekTo(0).then(() => {
      if (!stopped.current && bank.current.get(cue) === voices) player.play();
    }).catch(() => {});
  }, []);
  return { play, stop };
}
