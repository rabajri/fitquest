import { foodStyles, GameButton } from '@/components/food/food-ui';
import { ExerciseAnimation } from '@/components/workout/exercise-animation';
import { GAME } from '@/constants/game-theme';
import {
  type Exercise,
  type ExerciseSwaps,
  MUSCLE_LABEL,
  movementPoints,
  nextSwap,
  POINTS,
  recordSwap,
  type TodayWorkout,
  WORKOUT,
} from '@/engine';
import { todayLocalDate } from '@/lib/dates';
import {
  doneCount,
  fetchTodayWorkoutLog,
  fetchWorkoutSetup,
  plannedWorkout,
  saveWorkoutDone,
  saveWorkoutSwaps,
  todayWorkout,
  type WorkoutSetup,
} from '@/lib/workout-log';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, Vibration, View } from 'react-native';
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
  const [setup, setSetup] = useState<WorkoutSetup | null>(null);
  const [swaps, setSwaps] = useState<ExerciseSwaps>({});
  // Sets ticked so far per exercise (only kept while the screen is open)
  const [setsDone, setSetsDone] = useState<Record<string, number>>({});
  // When the rest between sets ends (a timestamp), or null when not resting
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([fetchWorkoutSetup(), fetchTodayWorkoutLog(todayLocalDate())])
      .then(([loadedSetup, log]) => {
        setSetup(loadedSetup);
        setSwaps(log.swaps);
        setWorkout(todayWorkout(loadedSetup, undefined, log.swaps));
        setLogId(log.id);
        setDone(log.done);
      })
      .catch((e: Error) => setMessage(`Could not load your workout: ${e.message}`));
  }, []);

  async function swap(exercise: Exercise) {
    if (!setup || !logId || workout?.kind !== 'workout') return;
    const have = { equipment: setup.equipment ?? [], machines: setup.machine_types ?? [] };
    const other = nextSwap(
      exercise,
      workout.exercises.map((e) => e.id),
      have
    );
    if (!other) {
      setMessage(`No other ${MUSCLE_LABEL[exercise.muscle].toLowerCase()} exercise fits your equipment.`);
      return;
    }
    const planned = plannedWorkout(setup);
    const plannedIds = planned?.kind === 'workout' ? planned.exercises.map((e) => e.id) : [];
    const nextSwaps = recordSwap(swaps, plannedIds, exercise.id, other.id);
    const before = { workout, swaps };
    setSwaps(nextSwaps);
    setWorkout({ ...workout, exercises: workout.exercises.map((e) => (e.id === exercise.id ? other : e)) });
    setSetsDone((s) => ({ ...s, [exercise.id]: 0 }));
    try {
      await saveWorkoutSwaps(logId, nextSwaps);
      setMessage('');
    } catch (e) {
      setWorkout(before.workout);
      setSwaps(before.swaps);
      setMessage(`Could not save: ${(e as Error).message}`);
    }
  }

  /** One set finished: start the rest timer, and tick the exercise after its last set. */
  function finishSet(exercise: Exercise) {
    const count = Math.min((setsDone[exercise.id] ?? 0) + 1, exercise.sets);
    setSetsDone((s) => ({ ...s, [exercise.id]: count }));
    if (count >= exercise.sets) {
      setRestEndsAt(null);
      if (!done.includes(exercise.id)) toggle(exercise);
    } else {
      setRestEndsAt(Date.now() + WORKOUT.restSeconds * 1000);
    }
  }

  async function toggle(exercise: Exercise) {
    if (!logId) return;
    const before = done;
    const wasDone = done.includes(exercise.id);
    const next = wasDone ? done.filter((id) => id !== exercise.id) : [...done, exercise.id];
    setDone(next);
    setSetsDone((s) => ({ ...s, [exercise.id]: wasDone ? 0 : exercise.sets }));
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
                Warm up for 5 minutes first. Tap each set when you finish it and a rest timer starts. Pick a
                weight where the last 2 reps feel hard. Can&apos;t do an exercise? Tap Swap.
              </Text>

              {workout.exercises.map((exercise, i) => (
                <ExerciseRow
                  key={exercise.id}
                  number={i + 1}
                  exercise={exercise}
                  done={done.includes(exercise.id)}
                  setsDone={setsDone[exercise.id] ?? 0}
                  onToggle={() => toggle(exercise)}
                  onSet={() => finishSet(exercise)}
                  onSwap={() => swap(exercise)}
                />
              ))}

              <GameButton
                label={finished === total ? 'All done 🎉' : 'Save and close'}
                onPress={() => router.back()}
              />
            </>
          )}
        </ScrollView>
        {restEndsAt !== null && <RestTimer endsAt={restEndsAt} onChange={setRestEndsAt} />}
      </SafeAreaView>
    </View>
  );
}

/** Counts down the rest between sets; buzzes and says "Next set" when it's over. */
function RestTimer({ endsAt, onChange }: { endsAt: number; onChange: (endsAt: number | null) => void }) {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(Math.ceil((endsAt - now) / 1000), 0);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (left > 0) return;
    Vibration.vibrate(400);
    // Show "Next set" for a moment, then hide
    const hide = setTimeout(() => onChange(null), 2500);
    return () => clearTimeout(hide);
  }, [left === 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = WORKOUT.restStepSeconds * 1000;
  const minutes = Math.floor(left / 60);
  const seconds = String(left % 60).padStart(2, '0');

  return (
    <View style={styles.rest}>
      {left > 0 ? (
        <>
          <Pressable
            onPress={() => onChange(Math.max(endsAt - step, Date.now()))}
            hitSlop={8}
            style={({ pressed }) => [styles.restButton, pressed && foodStyles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${WORKOUT.restStepSeconds} seconds less`}>
            <Text style={styles.restButtonLabel}>−{WORKOUT.restStepSeconds}s</Text>
          </Pressable>
          <View style={styles.restMiddle}>
            <Text style={styles.restLabel}>REST</Text>
            <Text style={styles.restTime}>
              {minutes}:{seconds}
            </Text>
          </View>
          <Pressable
            onPress={() => onChange(endsAt + step)}
            hitSlop={8}
            style={({ pressed }) => [styles.restButton, pressed && foodStyles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${WORKOUT.restStepSeconds} seconds more`}>
            <Text style={styles.restButtonLabel}>+{WORKOUT.restStepSeconds}s</Text>
          </Pressable>
          <Pressable
            onPress={() => onChange(null)}
            hitSlop={8}
            style={({ pressed }) => [styles.restButton, pressed && foodStyles.pressed]}
            accessibilityRole="button">
            <Text style={styles.restButtonLabel}>Skip</Text>
          </Pressable>
        </>
      ) : (
        <Text style={styles.restGo}>Next set! 💪</Text>
      )}
    </View>
  );
}

function ExerciseRow({
  number,
  exercise,
  done,
  setsDone,
  onToggle,
  onSet,
  onSwap,
}: {
  number: number;
  exercise: Exercise;
  done: boolean;
  setsDone: number;
  onToggle: () => void;
  onSet: () => void;
  onSwap: () => void;
}) {
  return (
    <View style={[styles.exercise, done && styles.exerciseDone]}>
      <Pressable
        onPress={onToggle}
        hitSlop={10}
        style={({ pressed }) => [styles.check, done && styles.checkDone, pressed && foodStyles.pressed]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`${exercise.name}: mark ${done ? 'not done' : 'done'}`}>
        <Text style={[styles.checkLabel, done && styles.checkLabelDone]}>{done ? '✓' : number}</Text>
      </Pressable>
      <View style={styles.exerciseText}>
        <Text style={[styles.exerciseName, done && styles.exerciseNameDone]}>{exercise.name}</Text>
        <Text style={styles.exerciseDetail}>
          {exercise.sets} sets × {exercise.reps} · {MUSCLE_LABEL[exercise.muscle]}
        </Text>
        {!done && (
          <>
            <ExerciseAnimation exerciseId={exercise.id} label={exercise.name} />
            <Text style={styles.tip}>{exercise.tip}</Text>
            <View style={styles.setRow}>
              {Array.from({ length: exercise.sets }, (_, i) => {
                const isDone = i < setsDone;
                const isNext = i === setsDone;
                return (
                  <Pressable
                    key={i}
                    onPress={isNext ? onSet : undefined}
                    disabled={!isNext}
                    style={({ pressed }) => [
                      styles.set,
                      isDone && styles.setDone,
                      isNext && styles.setNext,
                      pressed && foodStyles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Set ${i + 1} ${isDone ? 'done' : isNext ? ', tap when finished' : ''}`}>
                    <Text style={[styles.setLabel, isDone && styles.setLabelDone]}>
                      {isDone ? '✓' : `Set ${i + 1}`}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={onSwap}
                hitSlop={6}
                style={({ pressed }) => [styles.swap, pressed && foodStyles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`Swap ${exercise.name} for another exercise`}>
                <Text style={styles.swapLabel}>⇄ Swap</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </View>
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
  setRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 },
  set: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: GAME.radius.pill,
    borderWidth: 1,
    borderColor: GAME.colors.border,
  },
  setNext: { borderColor: GAME.colors.primary },
  setDone: { backgroundColor: GAME.colors.primary, borderColor: GAME.colors.primary },
  setLabel: { color: GAME.colors.text, fontSize: 13, fontWeight: '700' },
  setLabelDone: { color: GAME.colors.onPrimary },
  swap: { marginLeft: 'auto', paddingVertical: 7, paddingHorizontal: 4 },
  swapLabel: { color: GAME.colors.primary, fontSize: 13, fontWeight: '700' },
  rest: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginHorizontal: GAME.spacing.screen,
    marginBottom: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: GAME.radius.card,
    backgroundColor: GAME.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: GAME.colors.primary,
  },
  restMiddle: { flex: 1, alignItems: 'center' },
  restLabel: { color: GAME.colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  restTime: { color: GAME.colors.text, fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  restButton: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: GAME.radius.pill,
    backgroundColor: GAME.colors.surface,
  },
  restButtonLabel: { color: GAME.colors.text, fontSize: 13, fontWeight: '700' },
  restGo: { color: GAME.colors.primary, fontSize: 20, fontWeight: '800', paddingVertical: 8 },
});
