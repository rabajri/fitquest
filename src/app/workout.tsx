import { foodStyles, GameButton } from '@/components/food/food-ui';
import { ExerciseAnimation } from '@/components/workout/exercise-animation';
import { GAME } from '@/constants/game-theme';
import { type Exercise, MUSCLE_LABEL, movementPoints, POINTS, type TodayWorkout } from '@/engine';
import { todayLocalDate } from '@/lib/dates';
import {
  doneCount,
  fetchTodayWorkoutLog,
  fetchWorkoutSetup,
  saveWorkoutDone,
  todayWorkout,
} from '@/lib/workout-log';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const DAY_NAME: Record<string, string> = {
  Sun: 'Sunday',
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
};

/** Today's workout: the planned exercises, ticked off one by one. Ticks save straight away. */
export default function WorkoutScreen() {
  // undefined = still loading, null = the user chose step tracking instead
  const [workout, setWorkout] = useState<TodayWorkout | null | undefined>(undefined);
  const [logId, setLogId] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    Promise.all([fetchWorkoutSetup(), fetchTodayWorkoutLog(todayLocalDate())])
      .then(([setup, log]) => {
        setWorkout(todayWorkout(setup));
        setLogId(log.id);
        setDone(log.done);
      })
      .catch((e: Error) => setMessage(`Could not load your workout: ${e.message}`));
  }, []);

  async function toggle(exercise: Exercise) {
    if (!logId) return;
    const before = done;
    const next = done.includes(exercise.id)
      ? done.filter((id) => id !== exercise.id)
      : [...done, exercise.id];
    setDone(next);
    try {
      await saveWorkoutDone(logId, next);
      setMessage('');
    } catch (e) {
      setDone(before);
      setMessage(`Could not save: ${(e as Error).message}`);
    }
  }

  const total = workout?.kind === 'workout' ? workout.exercises.length : 0;
  const finished = doneCount(workout ?? null, done);
  const points = Math.round(movementPoints(finished, total) * 10) / 10;

  return (
    <View style={foodStyles.screen}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <View style={foodStyles.header}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={({ pressed }) => [foodStyles.iconButton, pressed && foodStyles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Close">
            <Text style={foodStyles.iconButtonLabel}>✕</Text>
          </Pressable>
          <Text style={foodStyles.headerTitle}>{"Today's workout"}</Text>
        </View>

        <ScrollView contentContainerStyle={foodStyles.content}>
          {!!message && <Text style={foodStyles.error}>{message}</Text>}

          {workout === undefined && !message && <ActivityIndicator color={GAME.colors.primary} />}

          {workout === null && (
            <View style={foodStyles.card}>
              <Text style={foodStyles.title}>No workout plan</Text>
              <Text style={foodStyles.muted}>
                You chose step tracking instead, so your movement points come from steps.
              </Text>
            </View>
          )}

          {workout?.kind === 'rest' && (
            <View style={foodStyles.card}>
              <Text style={styles.restEmoji}>😴</Text>
              <Text style={foodStyles.title}>Rest day</Text>
              <Text style={foodStyles.muted}>
                Muscles grow while you recover, so rest is part of the plan. You get the full{' '}
                {POINTS.movementMax} movement points today. A light walk is still a good idea.
              </Text>
              <Text style={foodStyles.muted}>
                {workout.nextDay
                  ? `Next workout: ${DAY_NAME[workout.nextDay] ?? workout.nextDay}.`
                  : 'No training days are set in your plan yet.'}
              </Text>
            </View>
          )}

          {workout?.kind === 'workout' && (
            <>
              <View style={foodStyles.card}>
                <Text style={styles.eyebrow}>
                  SESSION {workout.sessionNumber} OF {workout.sessionsPerWeek} THIS WEEK
                </Text>
                <Text style={foodStyles.title}>{workout.label}</Text>
                {workout.focus.length > 0 && (
                  <Text style={foodStyles.muted}>
                    Extra work for your focus: {workout.focus.map((m) => MUSCLE_LABEL[m]).join(', ')}
                  </Text>
                )}
                <View style={styles.progressRow}>
                  <Text style={styles.progressText}>
                    {finished} / {total} done
                  </Text>
                  <Text style={styles.pointsText}>
                    {points} / {POINTS.movementMax} pts
                  </Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${total ? (finished / total) * 100 : 0}%` }]} />
                </View>
              </View>

              <Text style={foodStyles.muted}>
                Warm up for 5 minutes first. Rest about a minute between sets. Pick a weight where the last
                2 reps feel hard.
              </Text>

              {workout.exercises.map((exercise, i) => (
                <ExerciseRow
                  key={exercise.id}
                  number={i + 1}
                  exercise={exercise}
                  done={done.includes(exercise.id)}
                  onToggle={() => toggle(exercise)}
                />
              ))}

              <GameButton
                label={finished === total ? 'All done 🎉' : 'Save and close'}
                onPress={() => router.back()}
              />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function ExerciseRow({
  number,
  exercise,
  done,
  onToggle,
}: {
  number: number;
  exercise: Exercise;
  done: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      onPress={onToggle}
      style={({ pressed }) => [styles.exercise, done && styles.exerciseDone, pressed && foodStyles.pressed]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}>
      <View style={[styles.check, done && styles.checkDone]}>
        <Text style={[styles.checkLabel, done && styles.checkLabelDone]}>{done ? '✓' : number}</Text>
      </View>
      <View style={styles.exerciseText}>
        <Text style={[styles.exerciseName, done && styles.exerciseNameDone]}>{exercise.name}</Text>
        <Text style={styles.exerciseDetail}>
          {exercise.sets} sets × {exercise.reps} · {MUSCLE_LABEL[exercise.muscle]}
        </Text>
        {!done && (
          <>
            <ExerciseAnimation exerciseId={exercise.id} label={exercise.name} />
            <Text style={styles.tip}>{exercise.tip}</Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  restEmoji: { fontSize: 40 },
  eyebrow: { color: GAME.colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between' },
  progressText: { color: GAME.colors.text, fontSize: 15, fontWeight: '700' },
  pointsText: { color: GAME.colors.reward, fontSize: 15, fontWeight: '700' },
  track: {
    height: 6,
    borderRadius: GAME.radius.pill,
    backgroundColor: GAME.colors.surfaceRaised,
    overflow: 'hidden',
  },
  fill: { height: 6, backgroundColor: GAME.colors.primary },
  exercise: {
    flexDirection: 'row',
    gap: 14,
    padding: 14,
    borderRadius: GAME.radius.card,
    backgroundColor: GAME.colors.surface,
    borderWidth: 1,
    borderColor: GAME.colors.border,
  },
  exerciseDone: { borderColor: GAME.colors.primary, opacity: 0.8 },
  check: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: GAME.colors.edgeLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDone: { backgroundColor: GAME.colors.primary, borderColor: GAME.colors.primary },
  checkLabel: { color: GAME.colors.textMuted, fontSize: 14, fontWeight: '700' },
  checkLabelDone: { color: GAME.colors.onPrimary, fontSize: 17 },
  exerciseText: { flex: 1, gap: 6 },
  exerciseName: { color: GAME.colors.text, fontSize: 16, fontWeight: '700' },
  exerciseNameDone: { textDecorationLine: 'line-through' },
  exerciseDetail: { color: GAME.colors.text, fontSize: 14, opacity: 0.85 },
  tip: { color: GAME.colors.textMuted, fontSize: 13, lineHeight: 18 },
});
