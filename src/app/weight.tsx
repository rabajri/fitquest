import { foodStyles, GameButton, GameField } from '@/components/food/food-ui';
import { WeightChart } from '@/components/game/weight-chart';
import { GAME } from '@/constants/game-theme';
import { type TrackStatus, trackStatus, WEIGHT_LIMITS_KG, WEIGHT_LOSS, weighInDue } from '@/engine';
import { todayLocalDate } from '@/lib/dates';
import { parseDecimal } from '@/lib/numbers';
import { supabase } from '@/lib/supabase';
import { kgToLb, lbToKg } from '@/lib/units';
import { fetchWeighIns, saveWeighIn, type WeighIn } from '@/lib/weigh-ins';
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

const editParams = { edit: '1' };

/** Kept simple: one weight box, one "am I on track?" line, and the chart. */
export default function WeightScreen() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [imperial, setImperial] = useState(false);
  const [weighIns, setWeighIns] = useState<WeighIn[] | undefined>(undefined);
  const [weightInput, setWeightInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  // Set when a new weight needs a new goal date or target
  const [fixGoal, setFixGoal] = useState<'date' | 'target' | null>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setMessage('Not logged in.');
      return;
    }
    try {
      const [planRes, profileRes, list] = await Promise.all([
        supabase
          .from('user_plans')
          .select('current_weight_kg, target_weight_kg, start_weight_kg, start_date, end_date')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase.from('user_profiles').select('unit_system').eq('user_id', user.id).maybeSingle(),
        fetchWeighIns(),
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
    setFixGoal(null);
    setMessage('Saving and updating your plan...');
    try {
      const result = await saveWeighIn(kg);
      setWeightInput('');
      if (result.ok) {
        setMessage('Weigh-in saved. Your daily targets are updated.');
      } else {
        setMessage(`Weigh-in saved. ${result.message}`);
        setFixGoal(result.goalReached ? 'target' : 'date');
      }
    } catch (e) {
      setMessage(`Could not save: ${(e as Error).message}`);
    }
    setSaving(false);
    load();
  }

  const today = todayLocalDate();
  const first = weighIns?.[0];
  const latest = weighIns?.length ? weighIns[weighIns.length - 1]! : null;
  // Older plans may have no saved start: use the first weigh-in instead
  const startKg = plan?.start_weight_kg ?? first?.weight_kg ?? plan?.current_weight_kg ?? null;
  const startDate = plan?.start_date ?? first?.weighed_on ?? today;
  const due = weighIns ? weighInDue(latest?.weighed_on ?? null, today) : null;
  const weighedToday = latest?.weighed_on === today;

  const track: TrackStatus | null =
    plan?.target_weight_kg && plan.end_date && startKg !== null
      ? trackStatus({
          startKg,
          targetKg: plan.target_weight_kg,
          startDate,
          endDate: plan.end_date,
          latest: latest ? { date: latest.weighed_on, kg: latest.weight_kg } : null,
          today,
        })
      : null;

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

            <View style={foodStyles.card}>
              <Text style={styles.cardTitle}>
                {weighedToday ? 'Weighed in today ✓' : due?.due ? 'Weigh-in day' : 'Weigh-in'}
              </Text>
              <Text style={foodStyles.muted}>
                Once a week, in the morning before you eat.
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
                label={saving ? 'Saving…' : 'Save weigh-in'}
                onPress={handleSave}
                disabled={saving || !weightInput}
              />
              {fixGoal === 'date' && (
                <GameButton
                  label="Pick a new goal date"
                  tone="quiet"
                  onPress={() => router.push({ pathname: '/onboarding-reality-check', params: editParams })}
                />
              )}
              {fixGoal === 'target' && (
                <GameButton
                  label="Set a new target"
                  tone="quiet"
                  onPress={() => router.push({ pathname: '/onboarding-goal', params: editParams })}
                />
              )}
            </View>

            {plan && startKg !== null && latest && latest.weight_kg !== startKg && (
              <Text style={styles.lost}>
                {latest.weight_kg < startKg
                  ? `${showWeight(startKg - latest.weight_kg)} lost since you started`
                  : `${showWeight(latest.weight_kg - startKg)} up since you started`}
              </Text>
            )}

            {track && <TrackCard track={track} showWeight={showWeight} />}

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
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

/** The "am I on track?" answer in plain words, with a way to fix it when needed. */
function TrackCard({ track, showWeight }: { track: TrackStatus; showWeight: (kg: number) => string }) {
  const newDate = () => router.push({ pathname: '/onboarding-reality-check', params: editParams });
  const newTarget = () => router.push({ pathname: '/onboarding-goal', params: editParams });

  let title = '';
  let text = '';
  let action: { label: string; onPress: () => void } | null = null;
  let tone: 'good' | 'warn' | 'neutral' = 'neutral';

  switch (track.status) {
    case 'goal_reached':
      title = 'You reached your goal! 🎉';
      text = 'Set a new target to keep going.';
      action = { label: 'Set a new target', onPress: newTarget };
      tone = 'good';
      break;
    case 'too_early':
      title = 'Am I on track?';
      text =
        track.daysToGo > 0
          ? `We'll tell you in ${track.daysToGo} day${track.daysToGo === 1 ? '' : 's'}.`
          : 'Weigh in to find out.';
      break;
    case 'on_track':
      title = 'On track 👍';
      text = `About ${showWeight(track.kgPerWeek)} a week, right on plan.`;
      tone = 'good';
      break;
    case 'ahead':
      title = 'Ahead of plan 🚀';
      text = `About ${showWeight(track.kgPerWeek)} a week. Keep eating your full calorie target.`;
      tone = 'good';
      break;
    case 'behind':
      title = 'A little behind';
      text = `Your calories were adjusted to catch up. Too hard? Move your goal date.`;
      action = { label: 'Move my goal date', onPress: newDate };
      tone = 'warn';
      break;
    case 'too_fast':
      title = 'Losing too fast';
      text = `${showWeight(track.kgPerWeek)} a week is over the safe ${WEIGHT_LOSS.maxPercentPerWeek * 100}%. Eat your full calorie target.`;
      action = { label: 'Move my goal date', onPress: newDate };
      tone = 'warn';
      break;
    case 'not_losing':
      title = 'No weight lost yet';
      text = 'Make sure you log everything you eat, snacks too.';
      action = { label: 'Move my goal date', onPress: newDate };
      tone = 'warn';
      break;
  }

  return (
    <View
      style={[
        foodStyles.card,
        tone === 'good' && styles.trackGood,
        tone === 'warn' && styles.trackWarn,
      ]}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={foodStyles.muted}>{text}</Text>
      {action && <GameButton label={action.label} tone="quiet" onPress={action.onPress} />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lost: { color: GAME.colors.primary, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  cardTitle: { color: GAME.colors.text, fontSize: 17, fontWeight: '700' },
  message: { color: GAME.colors.text, fontSize: 14, lineHeight: 20 },
  trackGood: { borderColor: GAME.colors.primary },
  trackWarn: { borderColor: GAME.colors.reward },
});
