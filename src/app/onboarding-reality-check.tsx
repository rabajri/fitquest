import {
  FormMessage,
  FormScreen,
  FormTitle,
  isBusyMessage,
  LinkButton,
  Notice,
  PrimaryButton,
  SectionLabel,
} from '@/components/form/form-ui';
import { WELCOME } from '@/constants/welcome-theme';
import { earliestSafeDays } from '@/engine';
import { addDays } from '@/lib/dates';
import { parseLocalDate, rebuildPlan } from '@/lib/plan-builder';
import { supabase } from '@/lib/supabase';
import { setPlanStart } from '@/lib/weigh-ins';
import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function OnboardingRealityCheckScreen() {
  // edit=1 when opened from the profile: the saved date is filled in and Save goes back there
  const isEditing = useLocalSearchParams<{ edit?: string }>().edit === '1';
  const [goalDate, setGoalDate] = useState<Date | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [message, setMessage] = useState('');
  const [earliestDate, setEarliestDate] = useState<Date | null>(null);

  // Work out the earliest safe date as soon as the screen opens
  useEffect(() => {
    async function loadEarliest() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: plan } = await supabase
        .from('user_plans')
        .select('current_weight_kg, target_weight_kg, end_date')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (isEditing && plan?.end_date) setGoalDate(parseLocalDate(plan.end_date));
      if (!plan?.current_weight_kg || !plan?.target_weight_kg) return;

      const days = earliestSafeDays({
        currentWeightKg: plan.current_weight_kg,
        targetWeightKg: plan.target_weight_kg,
      });
      setEarliestDate(addDays(new Date(), days));
    }
    loadEarliest();
  }, [isEditing]);

  function handlePick(_event: unknown, selected: Date) {
    setShowPicker(false);
    setGoalDate(selected);
    setMessage('');
  }

  async function handleFinish() {
    if (!goalDate) {
      setMessage('Please pick a date.');
      return;
    }

    setMessage('Checking...');
    // Checks the date is safe, works out the plan and saves it (same code as editing the profile)
    const result = await rebuildPlan(goalDate);
    if (!result.ok) {
      if (result.earliestDate) {
        setEarliestDate(result.earliestDate);
        setMessage(`${result.message} The earliest safe date for this goal is ${formatDate(result.earliestDate)}.`);
      } else {
        setMessage(result.message);
      }
      return;
    }

    // Editing from the profile: go back there
    if (isEditing) {
      setMessage('');
      router.dismissTo('/profile');
      return;
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setMessage('Not logged in.');
      return;
    }
    // The journey is measured from today's weight
    try {
      await setPlanStart();
    } catch (e) {
      setMessage(`Error: ${(e as Error).message}`);
      return;
    }
    const { error: profileError } = await supabase
      .from('user_profiles')
      .update({ onboarding_completed: true })
      .eq('user_id', user.id);

    if (profileError) {
      setMessage(`Error: ${profileError.message}`);
      return;
    }

    // Clear the onboarding steps so Back can't return to them from the dashboard
    if (router.canDismiss()) router.dismissAll();
    router.replace('/dashboard-placeholder');
  }

  return (
    <FormScreen step={{ current: 4, total: 4 }}>
      <FormTitle
        eyebrow="REALITY CHECK"
        title="When do you want to get there?"
        subtitle="We'll check your date is safe: at most 1% of your body weight a week."
      />

      <SectionLabel>Goal date</SectionLabel>
      {/* Editing keeps the saved date: goal changes wait for the Monthly Trial */}
      <Pressable
        onPress={() => setShowPicker(true)}
        disabled={isEditing}
        style={({ pressed }) => [
          styles.dateBox,
          showPicker && styles.dateBoxActive,
          isEditing && styles.locked,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button">
        <Text style={goalDate ? styles.dateText : styles.datePlaceholder}>
          {goalDate ? formatDate(goalDate) : 'Pick a date'}
        </Text>
        <Text style={styles.dateIcon}>📅</Text>
      </Pressable>

      {showPicker && (
        <DateTimePicker
          value={goalDate ?? earliestDate ?? addDays(new Date(), 1)}
          mode="date"
          minimumDate={addDays(new Date(), 1)}
          onValueChange={handlePick}
          onDismiss={() => setShowPicker(false)}
          themeVariant="dark"
          accentColor={WELCOME.accent}
          textColor={WELCOME.text}
        />
      )}

      {isEditing && (
        <Notice text="Your plan is worked out again with your new answers. To change your goal date, use Change my goal in your profile." />
      )}

      {earliestDate && !isEditing && (
        <>
          <Notice text={`Earliest safe date for your goal: ${formatDate(earliestDate)}`} />
          {goalDate?.getTime() !== earliestDate.getTime() && (
            <LinkButton
              label="Go as fast as is safe?"
              strong="Use this date"
              align="left"
              onPress={() => {
                setGoalDate(earliestDate);
                setMessage('');
              }}
            />
          )}
        </>
      )}

      <FormMessage text={message} />

      <PrimaryButton
        label={isEditing ? 'Update my plan' : 'Build my plan'}
        onPress={handleFinish}
        loading={isBusyMessage(message)}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  locked: { opacity: 0.6 },
  dateBox: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WELCOME.cardBorder,
    backgroundColor: WELCOME.card,
    paddingHorizontal: 16,
  },
  dateBoxActive: { borderColor: WELCOME.accent },
  dateText: { color: WELCOME.text, fontSize: 16 },
  datePlaceholder: { color: WELCOME.placeholder, fontSize: 16 },
  dateIcon: { fontSize: 18 },
});
