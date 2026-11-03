import { GAME } from '@/constants/game-theme';
import { EXERCISE_FRAMES } from '@/data/exercise-images';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

/** How long each position shows, and how long the fade between them takes (ms). */
const FRAME_MS = 1000;
const FADE_MS = 300;

/** The exercise's start and end photos, fading back and forth to show the movement. Nothing if there's no photo. */
export function ExerciseAnimation({ exerciseId, label }: { exerciseId: string; label: string }) {
  const frames = EXERCISE_FRAMES[exerciseId];
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (!frames) return;
    const timer = setInterval(() => setFrame((f) => 1 - f), FRAME_MS);
    return () => clearInterval(timer);
  }, [frames]);

  if (!frames) return null;
  return (
    <Image
      source={frames[frame]}
      style={styles.image}
      contentFit="cover"
      transition={FADE_MS}
      accessibilityLabel={`How to do ${label}`}
    />
  );
}

const styles = StyleSheet.create({
  image: {
    width: '100%',
    aspectRatio: 3 / 2,
    borderRadius: GAME.radius.button,
    backgroundColor: GAME.colors.surfaceRaised,
  },
});
