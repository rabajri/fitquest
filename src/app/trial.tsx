import { foodStyles, GameButton, GameField } from '@/components/food/food-ui';
import { MonthReportView } from '@/components/game/month-report';
import { GAME } from '@/constants/game-theme';
import { type NextTrial, rankLabel, WEIGHT_LIMITS_KG } from '@/engine';
import {
  fetchTrialPlan,
  fetchTrials,
  runTrial,
  type TrialPlan,
  type TrialRecord,
  type TrialResult,
  upcomingTrial,
} from '@/lib/monthly-trial';
import { parseDecimal } from '@/lib/numbers';
import { parseLocalDate } from '@/lib/plan-builder';
import { supabase } from '@/lib/supabase';
import { kgToLb, lbToKg } from '@/lib/units';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

function formatDate(date: string) {
  return parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** The Monthly Trial: one weigh-in, then the month's score, rank and next month's plan. */
export default function TrialScreen() {
  // force=1 runs the trial before its date (testing only)
  const force = useLocalSearchParams<{ force?: string }>().force === '1';
  const [plan, setPlan] = useState<TrialPlan | null | undefined>(undefined);
  const [trials, setTrials] = useState<TrialRecord[]>([]);
  const [imperial, setImperial] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<TrialResult | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        const [loadedPlan, profile] = await Promise.all([
          fetchTrialPlan(),
          supabase.from('user_profiles').select('unit_system').eq('user_id', user?.id ?? '').maybeSingle(),
        ]);
        setImperial(profile.data?.unit_system === 'imperial');
        setPlan(loadedPlan);
        if (loadedPlan) setTrials(await fetchTrials(loadedPlan.id));
      } catch (e) {
        setMessage(`Could not load your trial: ${(e as Error).message}`);
      }
    }
    load();
  }, []);

  const unit = imperial ? 'lb' : 'kg';
  const showWeight = (kg: number) => `${round1(imperial ? kgToLb(kg) : kg)} ${unit}`;
  const next: NextTrial | null = plan ? upcomingTrial(plan, trials) : null;

  async function handleSubmit() {
    const typed = parseDecimal(weightInput);
    const kg = imperial ? lbToKg(typed) : typed;
    if (!(kg >= WEIGHT_LIMITS_KG.min && kg <= WEIGHT_LIMITS_KG.max)) {
      setMessage(`Please enter your weight as a number, e.g. ${imperial ? '172' : '78.5'}.`);
      return;
    }
    setSaving(true);
    setMessage('Scoring your month...');
    try {
      setResult(await runTrial(kg, force));
      setMessage('');
    } catch (e) {
      setMessage(`Could not save: ${(e as Error).message}`);
    }
    setSaving(false);
  }

  return (
    <View style={foodStyles.screen}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={foodStyles.header}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              style={({ pressed }) => [foodStyles.iconButton, pressed && foodStyles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Close">
              <Text style={foodStyles.iconButtonLabel}>✕</Text>
            </Pressable>
            <Text style={foodStyles.headerTitle}>Monthly Trial</Text>
          </View>

          <ScrollView contentContainerStyle={foodStyles.content} keyboardShouldPersistTaps="handled">
            {plan === undefined && !message && <ActivityIndicator color={GAME.colors.primary} />}

            {plan === null && (
              <View style={foodStyles.card}>
                <Text style={foodStyles.title}>No trials yet</Text>
                <Text style={foodStyles.muted}>Set your goal date and target in your profile first.</Text>
              </View>
            )}

            {result ? (
              <ResultView result={result} showWeight={showWeight} />
            ) : (
              plan && (
                <>
                  {!next && (
                    <View style={foodStyles.card}>
                      <Text style={styles.emoji}>🏆</Text>
                      <Text style={foodStyles.title}>Every trial is done</Text>
                      <Text style={foodStyles.muted}>
                        You finished all {trials.length} trials of this plan as {rankLabel(plan.current_rank)}.
                        Set a new target to start a new journey.
                      </Text>
                      <GameButton
                        label="Set a new target"
                        onPress={() => router.push('/goal-change')}
                      />
                    </View>
                  )}

                  {next && !next.due && !force && (
                    <View style={foodStyles.card}>
                      <Text style={styles.emoji}>⏳</Text>
                      <Text style={foodStyles.title}>
                        Month {next.number} trial: {formatDate(next.date)}
                      </Text>
                      <Text style={foodStyles.muted}>
                        In {next.daysUntil} day{next.daysUntil === 1 ? '' : 's'}. Keep up your daily quests, then weigh
                        in that morning.
                      </Text>
                    </View>
                  )}

                  {next && (next.due || force) && (
                    <View style={foodStyles.card}>
                      <Text style={styles.emoji}>⚔️</Text>
                      <Text style={styles.eyebrow}>
                        MONTH {next.number} OF {next.total}
                      </Text>
                      <Text style={foodStyles.title}>Time for your trial</Text>
                      <Text style={foodStyles.muted}>
                        Weigh yourself this morning, after the toilet and before eating. Enter the number and we&apos;ll
                        score your month. You are {rankLabel(plan.current_rank)} now.
                      </Text>
                      <GameField
                        placeholder={imperial ? 'e.g. 172' : 'e.g. 78.5'}
                        value={weightInput}
                        onChangeText={setWeightInput}
                        keyboardType="decimal-pad"
                        suffix={unit}
                      />
                      {!!message && <Text style={styles.message}>{message}</Text>}
                      <GameButton
                        label={saving ? 'Scoring…' : 'Submit my weight'}
                        onPress={handleSubmit}
                        disabled={saving || !weightInput}
                      />
                    </View>
                  )}
                </>
              )
            )}

            {!!message && !(next && (next.due || force)) && <Text style={foodStyles.error}>{message}</Text>}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

/** The month's result in plain words: what was lost, the rank, the XP and next month's calories. */
function ResultView({ result, showWeight }: { result: TrialResult; showWeight: (kg: number) => string }) {
  const { score, rebuild } = result;
  const rankedUp = score.rankAfter !== score.rankBefore;
  const percent = Math.round(score.attainment);

  let emoji = '💪';
  let title = 'Keep going';
  let text = `You keep your rank as ${rankLabel(score.rankAfter)}. Next month is a fresh start.`;

  switch (score.band) {
    case 'regression':
      emoji = '💙';
      title = 'A tough month';
      text = `Your weight went up a little. That happens: water, stress, busy weeks. You keep your rank as ${rankLabel(score.rankAfter)}, and next month's plan is updated to help.`;
      break;
    case 'hold':
      emoji = '🛡️';
      title = 'Rank held';
      text = `Solid month. You stay ${rankLabel(score.rankAfter)}. A little more next month and you rank up.`;
      break;
    case 'rank_up':
    case 'strong_rank_up':
      emoji = '⭐';
      title = rankedUp ? `Rank up: ${rankLabel(score.rankAfter)}!` : 'Great month!';
      text = rankedUp
        ? `You moved up from ${rankLabel(score.rankBefore)}. Well earned.`
        : `You're already at the top rank, ${rankLabel(score.rankAfter)}.`;
      break;
    case 'overperforming':
      emoji = '🚀';
      title = rankedUp ? `Rank up: ${rankLabel(score.rankAfter)}!` : 'Amazing month!';
      text =
        'You lost faster than planned. Great work, but make sure you eat your full calorie target and feel well. Losing too fast isn’t the goal.';
      break;
  }

  return (
    <>
      <View style={[foodStyles.card, styles.resultCard]}>
        <Text style={styles.bigEmoji}>{emoji}</Text>
        <Text style={styles.eyebrow}>
          MONTH {result.number} OF {result.total}
        </Text>
        <Text style={[foodStyles.title, styles.center]}>{title}</Text>
        <Text style={[foodStyles.muted, styles.center]}>{text}</Text>
      </View>

      <View style={foodStyles.card}>
        {score.band !== 'regression' && (
          <Row
            label="This month"
            value={`${showWeight(Math.max(score.actualKg, 0))} lost of ${showWeight(score.expectedKg)} (${percent}%)`}
          />
        )}
        <Row label="Rank" value={rankedUp ? `${rankLabel(score.rankBefore)} → ${rankLabel(score.rankAfter)}` : rankLabel(score.rankAfter)} />
        <Row label="XP" value={score.xp > 0 ? `+${score.xp}` : 'None this month'} />
        {result.newGoal && (
          <Row
            label="New goal"
            value={`${showWeight(result.newGoal.targetKg)} by ${parseLocalDate(result.newGoal.endDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`}
          />
        )}
        {rebuild.ok && result.newCalorieTarget !== null && (
          <Row label="Next month" value={`${result.newCalorieTarget.toLocaleString()} kcal a day`} />
        )}
      </View>

      {result.report && <MonthReportView report={result.report} />}

      {!rebuild.ok && (
        <View style={foodStyles.card}>
          <Text style={foodStyles.muted}>{rebuild.message}</Text>
          <GameButton
            label={rebuild.goalReached ? 'Set a new target' : 'Pick a new goal'}
            onPress={() => router.push({ pathname: '/goal-change', params: { fix: '1' } })}
          />
        </View>
      )}

      <GameButton label="Done" onPress={() => router.back()} />
    </>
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
  emoji: { fontSize: 36 },
  bigEmoji: { fontSize: 56 },
  eyebrow: { color: GAME.colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
  message: { color: GAME.colors.text, fontSize: 14, lineHeight: 20 },
  resultCard: { alignItems: 'center' },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  rowLabel: { color: GAME.colors.textMuted, fontSize: 14 },
  rowValue: { flex: 1, color: GAME.colors.text, fontSize: 14, fontWeight: '600', textAlign: 'right' },
});
