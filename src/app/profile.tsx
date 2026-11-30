import { foodStyles, GameButton, GameField } from '@/components/food/food-ui';
import { GAME } from '@/constants/game-theme';
import { BODY_ZONES, FOCUS, levelFromXp, WEIGHT_LIMITS_KG } from '@/engine';
import { dailyActivityLabel } from '@/lib/daily-activity';
import { parseDecimal } from '@/lib/numbers';
import { parseLocalDate, rebuildPlan } from '@/lib/plan-builder';
import { supabase } from '@/lib/supabase';
import { cmToInches, kgToLb, lbToKg } from '@/lib/units';
import { WORKOUT_SETUP_COLUMNS, type WorkoutSetup } from '@/lib/workout-log';
import { type Href, router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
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

type Profile = {
  age: number | null;
  gender: 'male' | 'female' | null;
  height_cm: number | null;
  unit_system: 'metric' | 'imperial' | null;
  daily_activity: string | null;
};

type Plan = WorkoutSetup & {
  current_weight_kg: number;
  target_weight_kg: number | null;
  end_date: string | null;
  current_calorie_target: number | null;
  protein_grams: number | null;
  fat_grams: number | null;
  carb_grams: number | null;
  water_liters: number | null;
  step_goal: number | null;
  initial_bmr: number | null;
  initial_tdee: number | null;
  activity_level: string | null;
  dumbbell_weights_kg: number[] | null;
};

type Account = { email: string; joined: string; xp: number };

const PLAN_COLUMNS = `current_weight_kg, target_weight_kg, end_date, current_calorie_target, protein_grams, fat_grams, carb_grams, water_liters, step_goal, initial_bmr, initial_tdee, activity_level, dumbbell_weights_kg, ${WORKOUT_SETUP_COLUMNS}`;

const ACTIVITY_LABEL: Record<string, string> = {
  sedentary: 'Not active',
  light: 'Lightly active',
  moderate: 'Moderately active',
  heavy: 'Very active',
};

/** What's still to come in the profile (from the profile list). Shown so users know it's planned. */
const COMING_SOON = [
  'Experience level',
  'Allergies and dietary preference',
  'Motivation',
  'Measurements, muscle mass and fat distribution',
  'Injuries',
  'Foods you like and dislike',
  'Blood results',
];

function formatDate(date: Date) {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

/** Everything the user told us, the plan worked out from it, and ways to change both. */
export default function ProfileScreen() {
  const [account, setAccount] = useState<Account | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [message, setMessage] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [savingWeight, setSavingWeight] = useState(false);
  // Set when a new weight needs a new goal date or target
  const [fixGoal, setFixGoal] = useState<'date' | 'target' | null>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setMessage('Not logged in.');
      return;
    }
    const [profileRes, planRes, logsRes] = await Promise.all([
      supabase.from('user_profiles').select('age, gender, height_cm, unit_system, daily_activity').eq('user_id', user.id).maybeSingle(),
      supabase
        .from('user_plans')
        .select(PLAN_COLUMNS)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from('daily_logs').select('points_earned').eq('user_id', user.id),
    ]);
    const error = profileRes.error ?? planRes.error ?? logsRes.error;
    if (error) {
      setMessage(`Could not load your profile: ${error.message}`);
      return;
    }
    setProfile(profileRes.data);
    setPlan(planRes.data);
    setAccount({
      email: user.email ?? '',
      joined: formatDate(new Date(user.created_at)),
      xp: Math.round((logsRes.data ?? []).reduce((sum, row) => sum + Number(row.points_earned), 0)),
    });
    setMessage('');
  }, []);

  // Reload whenever the screen appears, e.g. after editing
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const imperial = profile?.unit_system === 'imperial';
  const unit = imperial ? 'lb' : 'kg';
  const showWeight = (kg: number) => `${round1(imperial ? kgToLb(kg) : kg)} ${unit}`;

  async function handleSaveWeight() {
    if (!plan) return;
    const typed = parseDecimal(weightInput);
    const kg = imperial ? lbToKg(typed) : typed;
    if (!(kg >= WEIGHT_LIMITS_KG.min && kg <= WEIGHT_LIMITS_KG.max)) {
      setMessage('Please enter your weight as a number, e.g. 78.5.');
      return;
    }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setSavingWeight(true);
    setFixGoal(null);
    setMessage('Updating your plan...');

    const { error } = await supabase
      .from('user_plans')
      .update({ current_weight_kg: Math.round(kg * 10) / 10 })
      .eq('user_id', user.id);
    if (error) {
      setMessage(`Could not save: ${error.message}`);
      setSavingWeight(false);
      return;
    }

    // Lighter body = fewer calories needed, so the plan is worked out again
    const result = plan.end_date
      ? await rebuildPlan(parseLocalDate(plan.end_date))
      : ({ ok: false, message: 'No goal date yet. Tap Edit to set one.' } as const);
    setSavingWeight(false);
    setWeightInput('');
    if (result.ok) {
      setMessage('Weight saved. Your daily targets are updated.');
    } else {
      setMessage(`Weight saved. ${result.message}`);
      setFixGoal('goalReached' in result && result.goalReached ? 'target' : 'date');
    }
    load();
  }

  async function handleUnits(next: 'metric' | 'imperial') {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('user_profiles').update({ unit_system: next }).eq('user_id', user.id);
    if (error) {
      setMessage(`Could not save: ${error.message}`);
      return;
    }
    setProfile((p) => (p ? { ...p, unit_system: next } : p));
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    if (router.canDismiss()) router.dismissAll();
    router.replace('/login');
  }

  const edit = (pathname: Href) => () =>
    router.push({ pathname: pathname as never, params: { edit: '1' } });

  const level = account ? levelFromXp(account.xp) : null;
  const focusZones =
    plan?.target_muscles && !plan.target_muscles.includes(FOCUS.fullBodyId)
      ? BODY_ZONES.filter((z) => z.muscles.every((m) => plan.target_muscles!.includes(m))).map((z) => z.label)
      : [];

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
            <Text style={foodStyles.headerTitle}>Profile</Text>
          </View>

          <ScrollView contentContainerStyle={foodStyles.content} keyboardShouldPersistTaps="handled">
            {!!message && <Text style={styles.message}>{message}</Text>}
            {!account && !message && <ActivityIndicator color={GAME.colors.primary} />}

            {account && (
              <View style={[foodStyles.card, styles.you]}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarLetter}>{(account.email[0] ?? '?').toUpperCase()}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.email} numberOfLines={1}>
                    {account.email}
                  </Text>
                  {level && (
                    <Text style={foodStyles.muted}>
                      Level {level.level} · {account.xp.toLocaleString()} XP
                    </Text>
                  )}
                  <Text style={foodStyles.muted}>Joined {account.joined}</Text>
                </View>
              </View>
            )}

            {plan && (
              <Section title="Your daily plan">
                <Row label="Calories" value={`${plan.current_calorie_target?.toLocaleString() ?? '?'} kcal`} />
                <Row label="Protein" value={`${plan.protein_grams ?? '?'} g`} />
                <Row label="Fat" value={`${plan.fat_grams ?? '?'} g`} />
                <Row label="Carbs" value={`${plan.carb_grams ?? '?'} g`} />
                <Row label="Water" value={`${plan.water_liters ?? '?'} L`} />
                {plan.step_goal !== null ? (
                  <Row label="Steps" value={plan.step_goal.toLocaleString()} />
                ) : (
                  <Row label="Workouts" value={`${plan.selected_days?.length ?? 0} a week`} />
                )}
                {plan.initial_tdee && plan.initial_bmr && (
                  <Text style={styles.note}>
                    Your body burns about {plan.initial_tdee.toLocaleString()} kcal a day (
                    {plan.initial_bmr.toLocaleString()} at rest,{' '}
                    {(ACTIVITY_LABEL[plan.activity_level ?? ''] ?? 'your activity').toLowerCase()}). Your
                    calorie target is lower so you lose weight safely by your goal date. Protein protects your
                    muscle while you lose fat.
                  </Text>
                )}
              </Section>
            )}

            {plan && profile && (
              <Section title="Body and goal" onEdit={edit('/onboarding-metrics')}>
                <Row label="Age" value={profile.age ? `${profile.age} years` : '?'} />
                <Row label="Gender" value={profile.gender === 'male' ? 'Male' : profile.gender === 'female' ? 'Female' : '?'} />
                <Row
                  label="Height"
                  value={
                    profile.height_cm
                      ? imperial
                        ? `${round1(cmToInches(profile.height_cm))} in`
                        : `${round1(profile.height_cm)} cm`
                      : '?'
                  }
                />
                <Row label="Typical day" value={dailyActivityLabel(profile.daily_activity) ?? 'Not set · tap Edit'} />
                <Row label="Goal" value="Lose weight" />
                <Row label="Current weight" value={showWeight(plan.current_weight_kg)} />
                {plan.target_weight_kg && <Row label="Target weight" value={showWeight(plan.target_weight_kg)} />}
                {plan.end_date && <Row label="Goal date" value={formatDate(parseLocalDate(plan.end_date))} />}

                <View style={styles.weightRow}>
                  <GameField
                    label="New weigh-in"
                    placeholder={imperial ? 'e.g. 172' : 'e.g. 78.5'}
                    value={weightInput}
                    onChangeText={setWeightInput}
                    keyboardType="decimal-pad"
                    suffix={unit}
                    containerStyle={styles.flex}
                  />
                </View>
                <GameButton
                  label={savingWeight ? 'Saving…' : 'Update my weight'}
                  onPress={handleSaveWeight}
                  disabled={savingWeight || !weightInput}
                />
                {fixGoal === 'date' && (
                  <GameButton label="Pick a new goal date" tone="quiet" onPress={edit('/onboarding-reality-check')} />
                )}
                {fixGoal === 'target' && (
                  <GameButton label="Set a new target" tone="quiet" onPress={edit('/onboarding-goal')} />
                )}
              </Section>
            )}

            {plan && (
              <Section
                title="Training"
                onEdit={edit(plan.wants_workout ? '/onboarding-gym-setup' : '/onboarding-goal')}>
                <Row label="Workout plan" value={plan.wants_workout ? 'On' : 'Off · steps instead'} />
                {plan.wants_workout && (
                  <>
                    <Row label="Days" value={plan.selected_days?.join(', ') || 'None'} />
                    <Row label="Session" value={`${plan.session_duration_minutes ?? '?'} min`} />
                    <Row
                      label="Equipment"
                      value={plan.equipment && plan.equipment.length > 0 ? plan.equipment.join(', ') : 'Bodyweight only'}
                    />
                    {!!plan.dumbbell_weights_kg?.length && (
                      <Row
                        label="Dumbbells"
                        value={plan.dumbbell_weights_kg.map((kg) => showWeight(kg)).join(', ')}
                      />
                    )}
                    {!!plan.machine_types?.length && <Row label="Machines" value={plan.machine_types.join(', ')} />}
                    <Row label="Focus" value={focusZones.length > 0 ? focusZones.join(', ') : 'Full body'} />
                  </>
                )}
              </Section>
            )}

            {plan && (
              <Section title="More about you · coming soon">
                {COMING_SOON.map((item) => (
                  <Text key={item} style={foodStyles.muted}>
                    • {item}
                  </Text>
                ))}
              </Section>
            )}

            {profile && (
              <Section title="Settings">
                <Text style={styles.rowLabel}>Units</Text>
                <View style={styles.unitRow}>
                  {(['metric', 'imperial'] as const).map((u) => (
                    <Pressable
                      key={u}
                      onPress={() => handleUnits(u)}
                      style={({ pressed }) => [
                        styles.unit,
                        (profile.unit_system ?? 'metric') === u && styles.unitSelected,
                        pressed && foodStyles.pressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: (profile.unit_system ?? 'metric') === u }}>
                      <Text
                        style={[styles.unitLabel, (profile.unit_system ?? 'metric') === u && styles.unitLabelSelected]}>
                        {u === 'metric' ? 'kg, cm' : 'lb, in'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <GameButton label="Log out" tone="danger" onPress={handleLogout} />
              </Section>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

function Section({ title, onEdit, children }: { title: string; onEdit?: () => void; children: ReactNode }) {
  return (
    <View style={foodStyles.card}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {onEdit && (
          <Pressable onPress={onEdit} hitSlop={10} accessibilityRole="button">
            <Text style={styles.editLabel}>Edit</Text>
          </Pressable>
        )}
      </View>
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
  message: { color: GAME.colors.text, fontSize: 14, lineHeight: 20 },
  you: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: GAME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { color: GAME.colors.onPrimary, fontSize: 24, fontWeight: '800' },
  email: { color: GAME.colors.text, fontSize: 16, fontWeight: '700' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: GAME.colors.text, fontSize: 17, fontWeight: '700' },
  editLabel: { color: GAME.colors.primary, fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  rowLabel: { color: GAME.colors.textMuted, fontSize: 14 },
  rowValue: { flex: 1, color: GAME.colors.text, fontSize: 14, fontWeight: '600', textAlign: 'right' },
  note: { color: GAME.colors.textMuted, fontSize: 13, lineHeight: 19 },
  weightRow: { flexDirection: 'row' },
  unitRow: { flexDirection: 'row', gap: 10 },
  unit: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: GAME.radius.button,
    borderWidth: 1,
    borderColor: GAME.colors.border,
    alignItems: 'center',
  },
  unitSelected: { borderColor: GAME.colors.primary, backgroundColor: GAME.colors.surfaceRaised },
  unitLabel: { color: GAME.colors.textMuted, fontSize: 14, fontWeight: '600' },
  unitLabelSelected: { color: GAME.colors.text },
});
