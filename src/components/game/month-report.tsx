import { foodStyles } from '@/components/food/food-ui';
import { GAME } from '@/constants/game-theme';
import type { FocusItem, MetricId, MetricSummary, MetricVerdict, MonthReport } from '@/engine';
import { parseLocalDate } from '@/lib/plan-builder';
import { StyleSheet, Text, View } from 'react-native';

const METRIC: Record<MetricId, { emoji: string; label: string; unit: string; decimals: number }> = {
  calories: { emoji: '🍽️', label: 'Calories', unit: 'kcal', decimals: 0 },
  protein: { emoji: '🥩', label: 'Protein', unit: 'g', decimals: 0 },
  fat: { emoji: '🧈', label: 'Fat', unit: 'g', decimals: 0 },
  carbs: { emoji: '🍞', label: 'Carbs', unit: 'g', decimals: 0 },
  water: { emoji: '💧', label: 'Water', unit: 'L', decimals: 1 },
  steps: { emoji: '👟', label: 'Steps', unit: 'steps', decimals: 0 },
};

function amount(id: MetricId, value: number): string {
  const { unit, decimals } = METRIC[id];
  const n = decimals === 0 ? Math.round(value).toLocaleString() : value.toFixed(decimals);
  return `${n} ${unit}`;
}

function shortDate(date: string): string {
  return parseLocalDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function verdictText(m: MetricSummary): { text: string; tone: 'good' | 'warn' | 'bad' | 'muted' } {
  const pct = Math.round(m.adherence);
  const off = Math.abs(pct - 100);
  const labels: Record<MetricVerdict, { text: string; tone: 'good' | 'warn' | 'bad' | 'muted' }> = {
    on_track: { text: '✅ On track', tone: 'good' },
    a_bit_low: { text: `⚠️ A bit low (${pct}%)`, tone: 'warn' },
    low: { text: `🔻 Low (${pct}%)`, tone: 'bad' },
    a_bit_over: { text: `⚠️ A bit over (+${off}%)`, tone: 'warn' },
    far_over: { text: `🔻 Far over (+${off}%)`, tone: 'bad' },
    a_bit_under: { text: `⚠️ A bit under (−${off}%)`, tone: 'warn' },
    far_under: { text: `🔻 Far under (−${off}%)`, tone: 'bad' },
    not_enough_data: { text: '❔ Not enough data', tone: 'muted' },
    no_data: { text: 'Not logged', tone: 'muted' },
  };
  return labels[m.verdict];
}

function list(words: string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

function focusText(item: FocusItem, report: MonthReport): string {
  switch (item.kind) {
    case 'log_more': {
      const names = item.metrics.map((id) => METRIC[id].label.toLowerCase());
      const first = METRIC[item.metrics[0]!].label;
      if (item.daysLogged === 0) {
        return `Log your ${list(names)} every day. ${first} wasn't logged this month, so we couldn't check it.`;
      }
      return `Log your ${list(names)} every day. ${first} was logged on only ${item.daysLogged} of ${report.daysInPeriod} days, so we had little to go on.`;
    }
    case 'adherence': {
      const gap = item.avgTarget - item.avgLogged;
      const label = METRIC[item.metric].label.toLowerCase();
      const more = gap > 0;
      return `${more ? 'Get closer to' : 'Bring down'} your ${label}: about ${amount(item.metric, Math.abs(gap))} ${more ? 'more' : 'less'} a day.`;
    }
    case 'workouts':
      return `Make it to more workouts: you did ${item.done} of ${item.planned} this month. Even a short session counts.`;
    case 'sleep':
      return `Aim for 7+ hours of sleep. You averaged ${item.avgHours.toFixed(1)} h a night.`;
    case 'keep_going':
      return "Everything's on track. Keep doing what you're doing!";
  }
}

/** The month behind a trial, in numbers (spec 2.8): averages, adherence, gaps and what to focus on. */
export function MonthReportView({ report }: { report: MonthReport }) {
  const loggedPct = report.daysInPeriod > 0 ? Math.round((report.daysLogged / report.daysInPeriod) * 100) : 0;
  const main = report.metrics.filter((m) => m.id !== 'fat' && m.id !== 'carbs');
  const macros = report.metrics.filter((m) => m.id === 'fat' || m.id === 'carbs');
  const gaps = report.metrics.filter(
    (m) => m.id !== 'fat' && m.id !== 'carbs' && (m.verdict === 'not_enough_data' || m.verdict === 'no_data')
  );
  const sleepGap = report.sleep && report.sleep.nightsLogged / report.daysInPeriod < 0.5;

  return (
    <>
      <View style={foodStyles.card}>
        <Text style={styles.eyebrow}>YOUR MONTH IN NUMBERS</Text>
        <Text style={foodStyles.muted}>
          {shortDate(report.from)} – {shortDate(report.to)} · you logged {report.daysLogged} of {report.daysInPeriod}{' '}
          days ({loggedPct}%)
        </Text>

        {main.map((m) => (
          <MetricRow key={m.id} metric={m} />
        ))}

        {macros.map((m) => (
          <MetricRow key={m.id} metric={m} small />
        ))}

        {report.workouts && report.workouts.planned > 0 && (
          <View style={styles.row}>
            <Text style={styles.label}>🏋️ Workouts</Text>
            <View style={styles.right}>
              <Text style={styles.value}>
                {report.workouts.done} of {report.workouts.planned} sessions
              </Text>
              {report.workouts.mostSkippedDay && (
                <Text style={styles.note}>{report.workouts.mostSkippedDay}s were skipped most</Text>
              )}
            </View>
          </View>
        )}

        {report.sleep && (
          <View style={styles.row}>
            <Text style={styles.label}>😴 Sleep</Text>
            <View style={styles.right}>
              <Text style={styles.value}>avg {report.sleep.avgHours.toFixed(1)} h a night</Text>
              <Text style={[styles.note, report.sleep.verdict === 'in_range' ? styles.good : styles.warn]}>
                {report.sleep.verdict === 'in_range'
                  ? '✅ In the 7–9 h range'
                  : report.sleep.verdict === 'short'
                    ? '⚠️ Below 7–9 h'
                    : '⚠️ Above 7–9 h'}
              </Text>
            </View>
          </View>
        )}
      </View>

      {(gaps.length > 0 || sleepGap) && (
        <View style={foodStyles.card}>
          <Text style={styles.eyebrow}>NOT LOGGED ENOUGH</Text>
          {gaps.map((m) => (
            <Text key={m.id} style={foodStyles.muted}>
              {METRIC[m.id].emoji} {METRIC[m.id].label}: {m.daysLogged === 0 ? 'not logged' : `only ${m.daysLogged} of ${report.daysInPeriod} days`}
            </Text>
          ))}
          {sleepGap && (
            <Text style={foodStyles.muted}>
              😴 Sleep: only {report.sleep!.nightsLogged} of {report.daysInPeriod} days
            </Text>
          )}
        </View>
      )}

      <View style={foodStyles.card}>
        <Text style={styles.eyebrow}>FOCUS ON THESE THIS MONTH</Text>
        {report.focus.map((item, i) => (
          <View key={i} style={styles.focusRow}>
            <Text style={styles.focusNumber}>{report.focus.length > 1 ? `${i + 1}.` : '⭐'}</Text>
            <Text style={styles.focusText}>{focusText(item, report)}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

function MetricRow({ metric, small = false }: { metric: MetricSummary; small?: boolean }) {
  const { emoji, label } = METRIC[metric.id];
  const verdict = verdictText(metric);
  return (
    <View style={styles.row}>
      <Text style={[styles.label, small && styles.small]}>
        {emoji} {label}
      </Text>
      <View style={styles.right}>
        {metric.daysLogged > 0 && (
          <Text style={[styles.value, small && styles.small]}>
            avg {amount(metric.id, metric.avgLogged)} of {amount(metric.id, metric.avgTarget)}
          </Text>
        )}
        <Text style={[styles.note, styles[verdict.tone]]}>{verdict.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { color: GAME.colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  label: { color: GAME.colors.text, fontSize: 15, fontWeight: '600' },
  right: { flex: 1, alignItems: 'flex-end', gap: 2 },
  value: { color: GAME.colors.text, fontSize: 14, textAlign: 'right' },
  small: { fontSize: 13, color: GAME.colors.textMuted },
  note: { fontSize: 13, fontWeight: '600', textAlign: 'right' },
  good: { color: GAME.colors.primary },
  warn: { color: GAME.colors.reward },
  bad: { color: foodStyles.error.color },
  muted: { color: GAME.colors.textMuted },
  focusRow: { flexDirection: 'row', gap: 8 },
  focusNumber: { color: GAME.colors.reward, fontSize: 15, fontWeight: '700', minWidth: 20 },
  focusText: { flex: 1, color: GAME.colors.text, fontSize: 15, lineHeight: 21 },
});
