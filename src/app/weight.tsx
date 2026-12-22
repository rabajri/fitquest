import { foodStyles, GameButton, GameField } from '@/components/food/food-ui';
import { WeightChart } from '@/components/game/weight-chart';
import { GAME } from '@/constants/game-theme';
import { type NextTrial, rankLabel, WEIGHT_LIMITS_KG } from '@/engine';
import { todayLocalDate } from '@/lib/dates';
import {
  fetchTrialPlan,
  fetchTrials,
  resetTrials,
  type TrialPlan,
  type TrialRecord,
  upcomingTrial,
} from '@/lib/monthly-trial';
import { parseDecimal } from '@/lib/numbers';
import { parseLocalDate } from '@/lib/plan-builder';
import { supabase } from '@/lib/supabase';
import { kgToLb, lbToKg } from '@/lib/units';
import { fetchWeighIns, recordWeighIn, type WeighIn } from '@/lib/weigh-ins';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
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

type Plan = {
  current_weight_kg: number;
  target_weight_kg: number | null;
  start_weight_kg: number | null;
  start_date: string | null;
  end_date: string | null;
};

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

function formatDate(date: string) {
  return parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * Your weight: the next Monthly Trial, the chart and past trial results.
 * Extra weigh-ins are optional: they add a dot to the chart; only the Monthly Trial changes the plan.
 */
export default function WeightScreen() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [trialPlan, setTrialPlan] = useState<TrialPlan | null>(null);
  const [trials, setTrials] = useState<TrialRecord[]>([]);
  const [imperial, setImperial] = useState(false);
  const [weighIns, setWeighIns] = useState<WeighIn[] | undefined>(undefined);
  const [weightInput, setWeightInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setMessage('Not logged in.');
      return;
    }
    try {
      const [planRes, profileRes, list, loadedTrialPlan] = await Promise.all([
        supabase
          .from('user_plans')
          .select('current_weight_kg, target_weight_kg, start_weight_kg, start_date, end_date')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase.from('user_profiles').select('unit_system').eq('user_id', user.id).maybeSingle(),
        fetchWeighIns(),
        fetchTrialPlan(),
      ]);
      const error = planRes.error ?? profileRes.error;
      if (error) throw new Error(error.message);
      setPlan(
        planRes.data && {
          ...planRes.data,
          current_weight_kg: Number(planRes.data.current_weight_kg),
          target_weight_kg: planRes.data.target_weight_kg == null ? null : Number(planRes.data.target_weight_kg),
          start_weight_kg: planRes.data.start_weight_kg == null ? null : Number(planRes.data.start_weight_kg),
        }
      );
      setImperial(profileRes.data?.unit_system === 'imperial');
      setWeighIns(list);
      setTrialPlan(loadedTrialPlan);
      setTrials(loadedTrialPlan ? await fetchTrials(loadedTrialPlan.id) : []);
    } catch (e) {
      setMessage(`Could not load your weight: ${(e as Error).message}`);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const unit = imperial ? 'lb' : 'kg';
  const showWeight = (kg: number) => `${round1(imperial ? kgToLb(kg) : kg)} ${unit}`;

  async function handleSave() {
    const typed = parseDecimal(weightInput);
    const kg = imperial ? lbToKg(typed) : typed;
    if (!(kg >= WEIGHT_LIMITS_KG.min && kg <= WEIGHT_LIMITS_KG.max)) {
      setMessage(`Please enter your weight as a number, e.g. ${imperial ? '172' : '78.5'}.`);
      return;
    }
    setSaving(true);
    try {
      await recordWeighIn(kg);
      setWeightInput('');
      setMessage('Saved to your chart. Your plan updates at the Monthly Trial.');
    } catch (e) {
      setMessage(`Could not save: ${(e as Error).message}`);
    }
    setSaving(false);
    load();
  }

  async function handleResetTrials() {
    if (!trialPlan) return;
    try {
      await resetTrials(trialPlan.id);
      setMessage('Test: trials cleared, rank back to Recruit.');
    } catch (e) {
      setMessage(`Could not reset: ${(e as Error).message}`);
    }
    load();
  }

  const today = todayLocalDate();
  const first = weighIns?.[0];
  const latest = weighIns?.length ? weighIns[weighIns.length - 1]! : null;
  // Older plans may have no saved start: use the first weigh-in instead
  const startKg = plan?.start_weight_kg ?? first?.weight_kg ?? plan?.current_weight_kg ?? null;
  const startDate = plan?.start_date ?? first?.weighed_on ?? today;
  const next: NextTrial | null = trialPlan ? upcomingTrial(trialPlan, trials) : null;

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
              accessibilityLabel="Back">
              <Text style={foodStyles.iconButtonLabel}>‹</Text>
            </Pressable>
            <Text style={foodStyles.headerTitle}>Your weight</Text>
          </View>

          <ScrollView contentContainerStyle={foodStyles.content} keyboardShouldPersistTaps="handled">
            {weighIns === undefined && !message && <ActivityIndicator color={GAME.colors.primary} />}

            {trialPlan && (
              <View style={[foodStyles.card, next?.due && styles.trialDue]}>
                <Text style={styles.cardTitle}>
                  {next
                    ? next.due
                      ? 'Monthly Trial day ⚔️'
                      : `Next Monthly Trial: ${formatDate(next.date)}`
                    : 'Every trial is done 🏆'}
                </Text>
                <Text style={foodStyles.muted}>
                  {next
                    ? next.due
                      ? `Month ${next.number} of ${next.total}. Weigh in to score your month and update your plan.`
                      : `Month ${next.number} of ${next.total}, in ${next.daysUntil} day${next.daysUntil === 1 ? '' : 's'}. Your plan and rank update then.`
                    : 'Set a new target in your profile to start a new journey.'}
                </Text>
                {next?.due && <GameButton label="Start my trial" onPress={() => router.push('/trial')} />}
              </View>
            )}

            {plan && startKg !== null && latest && latest.weight_kg !== startKg && (
              <Text style={styles.lost}>
                {latest.weight_kg < startKg
                  ? `${showWeight(startKg - latest.weight_kg)} lost since you started`
                  : `${showWeight(latest.weight_kg - startKg)} up since you started`}
              </Text>
            )}

            {plan?.target_weight_kg && plan.end_date && startKg !== null && (
              <WeightChart
                startKg={startKg}
                targetKg={plan.target_weight_kg}
                startDate={startDate}
                endDate={plan.end_date}
                weighIns={(weighIns ?? []).map((w) => ({ date: w.weighed_on, kg: w.weight_kg }))}
                formatWeight={showWeight}
              />
            )}

            {trials.length > 0 && (
              <View style={foodStyles.card}>
                <Text style={styles.cardTitle}>Trial results</Text>
                {trials.map((t) => (
                  <View key={t.trial_number} style={styles.row}>
                    <Text style={styles.rowLabel}>Month {t.trial_number}</Text>
                    <Text style={styles.rowValue}>
                      {t.band === 'regression' ? 'Tough month' : `${Math.round(t.attainment)}%`}
                      {t.rank_after !== t.rank_before ? ` · ⭐ ${rankLabel(t.rank_after)}` : ''}
                      {t.xp_earned > 0 ? ` · +${t.xp_earned} XP` : ''}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <View style={foodStyles.card}>
              <Text style={styles.cardTitle}>Extra weigh-in (optional)</Text>
              <Text style={foodStyles.muted}>
                Like to check between trials? It adds a dot to your chart. It doesn&apos;t change your plan or rank.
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
                label={saving ? 'Saving…' : 'Save'}
                tone="quiet"
                onPress={handleSave}
                disabled={saving || !weightInput}
              />
            </View>

            {/* Testing only: never shown in the store version */}
            {__DEV__ && trialPlan && (
              <View style={styles.devBox}>
                <Text style={styles.devTitle}>TEST TOOLS (only in development)</Text>
                {next && (
                  <GameButton
                    label="Run the next trial now"
                    tone="quiet"
                    onPress={() => router.push({ pathname: '/trial', params: { force: '1' } })}
                  />
                )}
                {trials.length > 0 && <GameButton label="Clear trials and rank" tone="danger" onPress={handleResetTrials} />}
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lost: { color: GAME.colors.primary, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  cardTitle: { color: GAME.colors.text, fontSize: 17, fontWeight: '700' },
  message: { color: GAME.colors.text, fontSize: 14, lineHeight: 20 },
  trialDue: { borderColor: GAME.colors.reward },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  rowLabel: { color: GAME.colors.textMuted, fontSize: 14 },
  rowValue: { flex: 1, color: GAME.colors.text, fontSize: 14, fontWeight: '600', textAlign: 'right' },
  devBox: {
    gap: 8,
    padding: 12,
    borderRadius: GAME.radius.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: GAME.colors.border,
  },
  devTitle: { color: GAME.colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
});
