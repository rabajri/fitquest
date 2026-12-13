import { foodStyles } from '@/components/food/food-ui';
import { GAME } from '@/constants/game-theme';
import { POINTS } from '@/engine';
import {
  type DayLog,
  dayLabel,
  exercisesDone,
  fetchHistory,
  HISTORY_DAYS,
  type HistoryDay,
  moodEmoji,
} from '@/lib/day-history';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** Past days, newest first. Tap a day to see what was eaten and logged. */
export default function HistoryScreen() {
  // undefined = still loading
  const [days, setDays] = useState<HistoryDay[] | undefined>(undefined);
  const [message, setMessage] = useState('');

  useFocusEffect(
    useCallback(() => {
      fetchHistory()
        .then((list) => {
          setDays(list);
          setMessage('');
        })
        .catch((e: Error) => setMessage(`Could not load your history: ${e.message}`));
    }, [])
  );

  const logged = (days ?? []).filter((d) => d.log && d.log.points_earned > 0);
  const average = logged.length
    ? Math.round(logged.reduce((sum, d) => sum + d.log!.points_earned, 0) / logged.length)
    : 0;
  const goodDays = logged.filter((d) => d.log!.points_earned >= POINTS.goodDayBase).length;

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
          <Text style={foodStyles.headerTitle}>History</Text>
        </View>

        <ScrollView contentContainerStyle={foodStyles.content}>
          {!!message && <Text style={foodStyles.error}>{message}</Text>}
          {days === undefined && !message && <ActivityIndicator color={GAME.colors.primary} />}

          {days?.length === 0 && (
            <View style={foodStyles.card}>
              <Text style={foodStyles.title}>Nothing yet</Text>
              <Text style={foodStyles.muted}>Your days will show up here once you start logging.</Text>
            </View>
          )}

          {!!days?.length && (
            <>
              <View style={[foodStyles.card, styles.summary]}>
                <Stat value={String(logged.length)} label="days logged" />
                <Stat value={String(average)} label="average points" />
                <Stat value={String(goodDays)} label={`good days (${POINTS.goodDayBase}+)`} />
              </View>

              {days.map((day) => (
                <DayRow key={day.date} day={day} />
              ))}

              <Text style={styles.footnote}>Showing up to the last {HISTORY_DAYS} days.</Text>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/** The day's main numbers in one short line. */
function daySummary(log: DayLog): string {
  const parts: string[] = [];
  if (log.calorie_logged > 0) {
    parts.push(`${Math.round(log.calorie_logged).toLocaleString()} / ${log.calorie_target?.toLocaleString() ?? '?'} kcal`);
  }
  if (log.water_logged_liters > 0) parts.push(`${log.water_logged_liters} L water`);
  if (log.steps_target !== null && log.steps_logged > 0) parts.push(`${log.steps_logged.toLocaleString()} steps`);
  const exercises = exercisesDone(log);
  if (exercises > 0) parts.push(`${exercises} exercise${exercises === 1 ? '' : 's'}`);
  if (log.sleep_hours != null) parts.push(`${log.sleep_hours} h sleep`);
  if (log.habit_done) parts.push('habit ✓');
  return parts.length ? parts.join(' · ') : 'Nothing logged';
}

function DayRow({ day }: { day: HistoryDay }) {
  const { log } = day;
  const points = log ? Math.round(log.points_earned) : 0;
  const good = points >= POINTS.goodDayBase;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/history-day', params: { date: day.date } })}
      style={({ pressed }) => [styles.day, !log && styles.dayEmpty, pressed && foodStyles.pressed]}
      accessibilityRole="button">
      <View style={styles.dayText}>
        <Text style={styles.dayName}>
          {dayLabel(day.date)}
          {log && moodEmoji(log.mood_rating) ? `  ${moodEmoji(log.mood_rating)}` : ''}
        </Text>
        <Text style={styles.dayDetail} numberOfLines={2}>
          {log ? daySummary(log) : 'App not opened'}
        </Text>
      </View>
      <View style={[styles.points, good && styles.pointsGood]}>
        <Text style={[styles.pointsValue, good && styles.pointsValueGood]}>{points}</Text>
        <Text style={[styles.pointsUnit, good && styles.pointsValueGood]}>pts</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  summary: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { color: GAME.colors.text, fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { color: GAME.colors.textMuted, fontSize: 12, textAlign: 'center' },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: GAME.radius.card,
    backgroundColor: GAME.colors.surface,
    borderWidth: 1,
    borderColor: GAME.colors.border,
  },
  dayEmpty: { opacity: 0.5 },
  dayText: { flex: 1, gap: 3 },
  dayName: { color: GAME.colors.text, fontSize: 16, fontWeight: '700' },
  dayDetail: { color: GAME.colors.textMuted, fontSize: 13, lineHeight: 18 },
  points: {
    minWidth: 58,
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: GAME.radius.pill,
    backgroundColor: GAME.colors.surfaceRaised,
  },
  pointsGood: { backgroundColor: GAME.colors.primary },
  pointsValue: { color: GAME.colors.text, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pointsUnit: { color: GAME.colors.textMuted, fontSize: 11, fontWeight: '600' },
  pointsValueGood: { color: GAME.colors.onPrimary },
  footnote: { color: GAME.colors.textMuted, fontSize: 12, textAlign: 'center' },
});
