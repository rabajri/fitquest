import { FoodRow, foodStyles } from '@/components/food/food-ui';
import { GAME } from '@/constants/game-theme';
import { habitById, POINTS } from '@/engine';
import { type DayLog, exercisesDone, fetchDay, longDayLabel, moodEmoji } from '@/lib/day-history';
import { formatClock, timeToDate } from '@/lib/dates';
import { describeServing, fetchEntries, type FoodEntry, MEALS, scaleNutrition } from '@/lib/food-log';
import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** One past day, read-only: points, food by meal, water, movement and sleep. */
export default function HistoryDayScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  // undefined = still loading, null = nothing saved that day
  const [log, setLog] = useState<DayLog | null | undefined>(undefined);
  const [foods, setFoods] = useState<FoodEntry[]>([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!date) return;
    Promise.all([fetchDay(date), fetchEntries(date)])
      .then(([day, entries]) => {
        setLog(day);
        setFoods(entries);
      })
      .catch((e: Error) => setMessage(`Could not load this day: ${e.message}`));
  }, [date]);

  return (
    <View style={foodStyles.screen}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <View style={foodStyles.header}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={({ pressed }) => [foodStyles.iconButton, pressed && foodStyles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Back">
            <Text style={foodStyles.iconButtonLabel}>‹</Text>
          </Pressable>
          <Text style={foodStyles.headerTitle} numberOfLines={1}>
            {date ? longDayLabel(date) : 'Day'}
          </Text>
        </View>

        <ScrollView contentContainerStyle={foodStyles.content}>
          {!!message && <Text style={foodStyles.error}>{message}</Text>}
          {log === undefined && !message && <ActivityIndicator color={GAME.colors.primary} />}

          {log === null && (
            <View style={foodStyles.card}>
              <Text style={foodStyles.title}>Nothing saved</Text>
              <Text style={foodStyles.muted}>The app wasn&apos;t opened this day, so nothing was logged.</Text>
            </View>
          )}

          {log && (
            <>
              <View style={[foodStyles.card, styles.pointsCard]}>
                <Text style={styles.pointsValue}>{Math.round(log.points_earned)}</Text>
                <Text style={foodStyles.muted}>
                  points ·{' '}
                  {log.points_earned >= POINTS.goodDayBase ? 'a good day 🎉' : `a good day is ${POINTS.goodDayBase}+`}
                </Text>
              </View>

              <Card title="Food">
                <Row label="Calories" value={`${amount(log.calorie_logged)} / ${amount(log.calorie_target)} kcal`} />
                <Row label="Protein" value={`${amount(log.protein_logged)} / ${amount(log.protein_target)} g`} />
                <Row label="Fat" value={`${amount(log.fat_logged)} / ${amount(log.fat_target)} g`} />
                <Row label="Carbs" value={`${amount(log.carb_logged)} / ${amount(log.carb_target)} g`} />
              </Card>

              {MEALS.map((meal) => {
                const entries = foods.filter((f) => f.meal === meal.id);
                if (entries.length === 0) return null;
                return (
                  <View key={meal.id} style={styles.meal}>
                    <Text style={styles.mealTitle}>{meal.label}</Text>
                    {entries.map((entry) => (
                      <FoodRow
                        key={entry.id}
                        name={entry.name}
                        detail={describeServing(entry.portion, entry.servings)}
                        calories={scaleNutrition(entry, entry.servings).calories}
                      />
                    ))}
                  </View>
                );
              })}
              {foods.length === 0 && <Text style={foodStyles.muted}>No foods logged this day.</Text>}

              <Card title="Daily tasks">
                <Row
                  label="Water"
                  value={`${log.water_logged_liters} / ${log.water_target_liters ?? '?'} L`}
                />
                <Row label="Habit" value={habitText(log)} />
                <Row label="Mood" value={moodEmoji(log.mood_rating) ?? 'Not rated'} />
              </Card>

              <Card title="Movement and sleep">
                {log.steps_target !== null ? (
                  <Row
                    label="Steps"
                    value={`${log.steps_logged.toLocaleString()} / ${log.steps_target.toLocaleString()}`}
                  />
                ) : (
                  <Row label="Workout" value={workoutText(log)} />
                )}
                <Row label="Sleep" value={sleepText(log)} />
              </Card>

              <Text style={styles.footnote}>Past days can&apos;t be changed, so points stay fair.</Text>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function amount(n: number | null): string {
  return n == null ? '?' : Math.round(n).toLocaleString();
}

function habitText(log: DayLog): string {
  const habit = habitById(log.habit_id);
  if (!habit) return 'None';
  return `${log.habit_done ? '✓' : '✗'} ${habit.text}`;
}

function workoutText(log: DayLog): string {
  const done = exercisesDone(log);
  if (done === 0) return 'No exercises ticked';
  return `${done} exercise${done === 1 ? '' : 's'} done`;
}

function sleepText(log: DayLog): string {
  if (log.sleep_hours == null) return 'Not logged';
  if (!log.sleep_bedtime || !log.sleep_wake_time) return `${log.sleep_hours} h`;
  const bed = formatClock(timeToDate(log.sleep_bedtime));
  const wake = formatClock(timeToDate(log.sleep_wake_time));
  return `${log.sleep_hours} h (${bed} – ${wake})`;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={foodStyles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pointsCard: { alignItems: 'center' },
  pointsValue: { color: GAME.colors.reward, fontSize: 44, fontWeight: '800', fontVariant: ['tabular-nums'] },
  cardTitle: { color: GAME.colors.text, fontSize: 17, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  rowLabel: { color: GAME.colors.textMuted, fontSize: 14 },
  rowValue: { flex: 1, color: GAME.colors.text, fontSize: 14, fontWeight: '600', textAlign: 'right' },
  meal: { gap: 8 },
  mealTitle: { color: GAME.colors.textMuted, fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  footnote: { color: GAME.colors.textMuted, fontSize: 12, textAlign: 'center' },
});
