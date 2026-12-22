import { foodStyles, GameButton, GameField } from '@/components/food/food-ui';
import { GAME } from '@/constants/game-theme';
import { type NextTrial, WEIGHT_LIMITS_KG } from '@/engine';
import { getHealthyWeightRangeKg } from '@/lib/bmi';
import { addDays, toLocalDate } from '@/lib/dates';
import { checkGoal, correctGoal, fetchGoalState, type GoalState, savePendingGoal, startGoal } from '@/lib/goal-change';
import { fetchTrialPlan, fetchTrials, upcomingTrial } from '@/lib/monthly-trial';
import { parseDecimal } from '@/lib/numbers';
import { parseLocalDate } from '@/lib/plan-builder';
import { supabase } from '@/lib/supabase';
import { kgToLb, lbToKg } from '@/lib/units';
import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

function formatDate(date: Date) {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Change the target weight or goal date, once per Monthly Trial. Between trials the new goal
 * waits for the next trial; right after a trial (or once every trial is done) it starts straight away.
 * fix=1 (from a trial whose plan couldn't be worked out) allows a change even if this month's is used.
 * In the first week of a goal (the setup window) a change is a correction: it starts now and
 * doesn't use up the monthly change.
 */
export default function GoalChangeScreen() {
  const isFix = useLocalSearchParams<{ fix?: string }>().fix === '1';
  const [state, setState] = useState<GoalState | null>(null);
  const [next, setNext] = useState<NextTrial | null>(null);
  const [imperial, setImperial] = useState(false);
  const [healthyMinKg, setHealthyMinKg] = useState<number | null>(null);
  const [targetInput, setTargetInput] = useState('');
  const [goalDate, setGoalDate] = useState<Date | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [earliestDate, setEarliestDate] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        const [plan, profile] = await Promise.all([
          fetchTrialPlan(),
          supabase
            .from('user_profiles')
            .select('unit_system, height_cm')
            .eq('user_id', user?.id ?? '')
            .maybeSingle(),
        ]);
        const upcoming = plan ? upcomingTrial(plan, await fetchTrials(plan.id)) : null;
        const goal = await fetchGoalState(upcoming?.due ?? false, upcoming !== null);
        const isImperial = profile.data?.unit_system === 'imperial';
        setImperial(isImperial);
        if (profile.data?.height_cm) setHealthyMinKg(getHealthyWeightRangeKg(profile.data.height_cm).min);
        setNext(upcoming);
        setState(goal);
        // Start from the pending goal if there is one, otherwise the current one
        const startKg = goal.pendingTargetKg ?? goal.targetWeightKg;
        if (startKg) setTargetInput(String(round1(isImperial ? kgToLb(startKg) : startKg)));
        const startDate = goal.pendingEndDate ?? goal.endDate;
        if (startDate) setGoalDate(parseLocalDate(startDate));
      } catch (e) {
        setMessage(`Could not load your goal: ${(e as Error).message}`);
      }
    }
    load();
  }, []);

  const unit = imperial ? 'lb' : 'kg';
  const showWeight = (kg: number) => `${round1(imperial ? kgToLb(kg) : kg)} ${unit}`;

  async function handleSave() {
    if (!state) return;
    const typed = parseDecimal(targetInput);
    const targetKg = imperial ? lbToKg(typed) : typed;
    if (!(targetKg >= WEIGHT_LIMITS_KG.min && targetKg <= WEIGHT_LIMITS_KG.max)) {
      setMessage(`Please enter your target as a number, e.g. ${imperial ? '150' : '68'}.`);
      return;
    }
    if (healthyMinKg && targetKg < healthyMinKg) {
      setMessage(`That's below a healthy weight for your height (${showWeight(healthyMinKg)}).`);
      return;
    }
    if (!goalDate) {
      setMessage('Please pick a goal date.');
      return;
    }
    const check = checkGoal(state.currentWeightKg, targetKg, goalDate);
    if (!check.ok) {
      if (check.earliestDate) setEarliestDate(check.earliestDate);
      setMessage(
        check.earliestDate
          ? `${check.message} The earliest safe date is ${formatDate(check.earliestDate)}.`
          : check.message,
      );
      return;
    }

    const summary = `${showWeight(targetKg)} by ${formatDate(goalDate)}`;
    const detail = state.inSetupWindow
      ? `You're still in your first week, so this starts today and doesn't count as your monthly change. You can keep adjusting it until ${windowEnd}.`
      : `You can change your goal once a month, so you won't be able to change it again until ${
          state.canApplyNow ? 'your next Monthly Trial' : 'after your next Monthly Trial'
        }.`;
    Alert.alert(
      'Change your goal?',
      `New goal: ${summary}.\n\n${detail}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Yes, change it', onPress: () => save(targetKg, goalDate) },
      ],
    );
  }

  async function save(targetKg: number, goalDate: Date) {
    if (!state) return;
    setSaving(true);
    setMessage('Saving...');
    try {
      if (state.canApplyNow) {
        const apply = state.inSetupWindow ? correctGoal : startGoal;
        const result = await apply(state.planId, targetKg, toLocalDate(goalDate));
        if (!result.ok) {
          setMessage(result.message);
          setSaving(false);
          return;
        }
      } else {
        await savePendingGoal(state.planId, targetKg, goalDate);
      }
      router.back();
    } catch (e) {
      setMessage(`Could not save: ${(e as Error).message}`);
      setSaving(false);
    }
  }

  const hasPending = !!state && state.pendingTargetKg !== null && !!state.pendingEndDate;
  const locked = !!state && state.changeUsed && !isFix;
  const nextDate = next ? formatDate(parseLocalDate(next.date)) : null;
  const windowEnd = state?.setupWindowLastDay ? formatDate(parseLocalDate(state.setupWindowLastDay)) : null;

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
            <Text style={foodStyles.headerTitle}>Change my goal</Text>
          </View>

          <ScrollView contentContainerStyle={foodStyles.content} keyboardShouldPersistTaps="handled">
            {!state && !message && <ActivityIndicator color={GAME.colors.primary} />}

            {state && (
              <>
                <View style={foodStyles.card}>
                  <Text style={styles.eyebrow}>NOW</Text>
                  <Text style={foodStyles.title}>
                    {state.targetWeightKg ? showWeight(state.targetWeightKg) : '?'}
                    {state.endDate ? ` by ${formatDate(parseLocalDate(state.endDate))}` : ''}
                  </Text>
                  {hasPending && (
                    <>
                      <Text style={styles.eyebrow}>
                        FROM YOUR NEXT TRIAL
                        {next ? ` · ${formatDate(parseLocalDate(next.date)).toUpperCase()}` : ''}
                      </Text>
                      <Text style={foodStyles.title}>
                        {showWeight(state.pendingTargetKg!)} by {formatDate(parseLocalDate(state.pendingEndDate!))}
                      </Text>
                    </>
                  )}
                </View>

                {locked && (
                  <View style={foodStyles.card}>
                    <Text style={styles.emoji}>🔒</Text>
                    <Text style={foodStyles.title}>Goal change used</Text>
                    <Text style={foodStyles.muted}>
                      {hasPending
                        ? `Your new goal starts at your Monthly Trial${nextDate ? ` on ${nextDate}` : ''}. You can change your goal once a month, so the next change opens after that trial.`
                        : `You changed your goal at your last trial. You can change it again after your next Monthly Trial${nextDate ? ` on ${nextDate}` : ''}.`}
                    </Text>
                  </View>
                )}

                {!locked && (
                  <View style={foodStyles.card}>
                    <Text style={styles.note}>
                      {state.inSetupWindow
                        ? `✏️ First week: adjust your goal freely until ${windowEnd}.`
                        : '⚠️ You can change your goal once a month.'}
                    </Text>
                    <Text style={foodStyles.muted}>
                      {state.inSetupWindow
                        ? "Your new goal starts today. Your start date and start weight stay the same, so everything you've done so far still counts. After this week, changes wait for your next Monthly Trial."
                        : state.canApplyNow
                        ? 'Your new goal starts today, from your current weight.'
                        : `Your new goal starts at your next Monthly Trial${nextDate ? ` on ${nextDate}` : ''}. This month is still scored on your current goal, so it stays fair.`}
                    </Text>

                    <GameField
                      label="Target weight"
                      placeholder={imperial ? 'e.g. 150' : 'e.g. 68'}
                      value={targetInput}
                      onChangeText={(text) => {
                        setTargetInput(text);
                        setMessage('');
                      }}
                      keyboardType="decimal-pad"
                      suffix={unit}
                    />

                    <Text style={styles.label}>Goal date</Text>
                    <Pressable
                      onPress={() => setShowPicker(true)}
                      style={({ pressed }) => [styles.dateBox, pressed && foodStyles.pressed]}
                      accessibilityRole="button">
                      <Text style={goalDate ? styles.dateText : styles.datePlaceholder}>
                        {goalDate ? formatDate(goalDate) : 'Pick a date'}
                      </Text>
                      <Text>📅</Text>
                    </Pressable>
                    {showPicker && (
                      <DateTimePicker
                        value={goalDate ?? addDays(new Date(), 30)}
                        mode="date"
                        minimumDate={addDays(new Date(), 1)}
                        onValueChange={(_event: unknown, selected: Date) => {
                          setShowPicker(false);
                          setGoalDate(selected);
                          setMessage('');
                        }}
                        onDismiss={() => setShowPicker(false)}
                        themeVariant="dark"
                        accentColor={GAME.colors.primary}
                        textColor={GAME.colors.text}
                      />
                    )}
                    {earliestDate && goalDate?.getTime() !== earliestDate.getTime() && (
                      <GameButton
                        label={`Use the earliest safe date (${formatDate(earliestDate)})`}
                        tone="quiet"
                        onPress={() => {
                          setGoalDate(earliestDate);
                          setMessage('');
                        }}
                      />
                    )}

                    {!!message && <Text style={styles.message}>{message}</Text>}
                    <GameButton
                      label={
                        saving
                          ? 'Saving…'
                          : state.inSetupWindow
                            ? 'Update my goal'
                            : state.canApplyNow
                              ? 'Start my new goal'
                              : 'Save for my next trial'
                      }
                      onPress={handleSave}
                      disabled={saving || !targetInput || !goalDate}
                    />
                  </View>
                )}
              </>
            )}

            {!state && !!message && <Text style={foodStyles.error}>{message}</Text>}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  emoji: { fontSize: 36 },
  note: { color: GAME.colors.reward, fontSize: 14, fontWeight: '700' },
  eyebrow: {
    color: GAME.colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  label: { color: GAME.colors.textMuted, fontSize: 14, fontWeight: '600' },
  message: { color: GAME.colors.text, fontSize: 14, lineHeight: 20 },
  dateBox: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: GAME.radius.button,
    borderWidth: 1,
    borderColor: GAME.colors.border,
    backgroundColor: GAME.colors.surfaceRaised,
    paddingHorizontal: 16,
  },
  dateText: { color: GAME.colors.text, fontSize: 16 },
  datePlaceholder: { color: GAME.colors.textMuted, fontSize: 16 },
});
