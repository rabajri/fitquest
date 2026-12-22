import { FoodRow } from '@/components/food/food-ui';
import { JourneyPath } from '@/components/game/journey-path';
import { QuestCard } from '@/components/game/quest-card';
import { FoodIcon, SleepIcon, StepsIcon, TasksIcon } from '@/components/game/quest-icons';
import { RankCard } from '@/components/game/rank-card';
import { ScoreRing } from '@/components/game/score-ring';
import { StreakRow } from '@/components/game/streak-row';
import { GAME } from '@/constants/game-theme';
import {
  FOOD_POINTS,
  LOGGING,
  PERFECT_DAY_POINTS,
  POINTS,
  SLEEP,
  STREAK,
  type StreakDay,
  calculateStreak,
  foodPoints,
  levelFromXp,
  loggedItemCount,
  loggingPoints,
  movementPoints,
  WORKOUT,
  TASKS,
  type NextTrial,
  type RankId,
  daysBetween,
  habitById,
  pickHabit,
  taskPoints,
  tasksDone,
  rankLabel,
  sleepHoursBetween,
  sleepPoints,
  streakPoints,
  waterFullBonusItems,
  weightPath,
} from '@/engine';
import { ABOUT_YOU_TOTAL, type AboutYou, aboutYouDone, fetchAboutYou, injuryIds, saveAboutYou } from '@/lib/about-you';
import { dateToTime, formatClock, timeToDate, todayLocalDate } from '@/lib/dates';
import { describeServing, fetchEntries, type FoodEntry, MEALS, scaleNutrition } from '@/lib/food-log';
import { supabase } from '@/lib/supabase';
import { MOOD_EMOJI } from '@/lib/day-history';
import { fetchTrialPlan, fetchTrials, fetchTrialXp, upcomingTrial } from '@/lib/monthly-trial';
import { doneCount, todayWorkout, WORKOUT_SETUP_COLUMNS, type WorkoutSetup } from '@/lib/workout-log';
import DateTimePicker from '@react-native-community/datetimepicker';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type PlanSummary = WorkoutSetup & {
  id: string;
  current_weight_kg: number;
  target_weight_kg: number | null;
  start_weight_kg: number | null;
  start_date: string | null;
  current_rank: RankId | null;
  deadline_weeks: number | null;
  end_date: string | null;
  current_calorie_target: number | null;
  protein_grams: number | null;
  fat_grams: number | null;
  carb_grams: number | null;
  water_liters: number | null;
  step_goal: number | null;
};

type TodayLog = {
  id: string;
  calorie_target: number | null;
  calorie_logged: number;
  protein_target: number | null;
  protein_logged: number;
  fat_target: number | null;
  fat_logged: number;
  carb_target: number | null;
  carb_logged: number;
  water_target_liters: number | null;
  water_logged_liters: number;
  steps_target: number | null;
  steps_logged: number;
  meals_logged: number;
  points_earned: number;
  /** Local "HH:MM:SS" from the database, or null if sleep isn't logged yet. */
  sleep_bedtime: string | null;
  sleep_wake_time: string | null;
  sleep_hours: number | null;
  /** Ids of today's exercises that are ticked. */
  workout_done: string[] | null;
  /** Exercises the user swapped today: planned id → chosen id. */
  workout_swaps: Record<string, string> | null;
  /** Today's habit (from the habit bank), whether it's ticked, and the 1–5 mood rating. */
  habit_id: string | null;
  habit_done: boolean;
  mood_rating: number | null;
};

const LOG_COLUMNS =
  'id, calorie_target, calorie_logged, protein_target, protein_logged, fat_target, fat_logged, carb_target, carb_logged, water_target_liters, water_logged_liters, steps_target, steps_logged, meals_logged, points_earned, sleep_bedtime, sleep_wake_time, sleep_hours, workout_done, workout_swaps, habit_id, habit_done, mood_rating';

type SleepField = 'bedtime' | 'wake';

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

/** Share from 0 to 1, safe when there is no target. */
function share(logged: number, target: number | null) {
  return target && target > 0 ? Math.min(logged / target, 1) : 0;
}

export default function DashboardPlaceholder() {
  const [plan, setPlan] = useState<PlanSummary | null>(null);
  const [log, setLog] = useState<TodayLog | null>(null);
  const [message, setMessage] = useState('Loading your plan...');

  // Today's foods, one row each (the day's totals live in the log)
  const [foods, setFoods] = useState<FoodEntry[]>([]);
  const [foodError, setFoodError] = useState('');
  const [stepsInput, setStepsInput] = useState('');

  // Last night's sleep, picked as two clock times. Which picker is open, if any.
  const [bedtime, setBedtime] = useState(() => timeToDate(SLEEP.defaultBedtime));
  const [wakeTime, setWakeTime] = useState(() => timeToDate(SLEEP.defaultWakeTime));
  const [openPicker, setOpenPicker] = useState<SleepField | null>(null);

  // Earlier days, used to work out the streak (today is added live below)
  const [history, setHistory] = useState<StreakDay[]>([]);

  // XP from earlier days (the sum of their points), and the points already saved for today
  const [pastXp, setPastXp] = useState(0);
  const [savedPoints, setSavedPoints] = useState(0);

  // Monthly Trial: the next one (null = none left or no plan dates), finished count, and XP earned from trials
  const [trial, setTrial] = useState<{ next: NextTrial | null; done: number } | null>(null);
  const [trialXp, setTrialXp] = useState(0);
  const [aboutYou, setAboutYou] = useState<AboutYou | null>(null);

  // Reload every time the dashboard appears
  useFocusEffect(
    useCallback(() => {
      async function loadEverything() {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setMessage('Not logged in.');
          return;
        }

        const { data: planData, error: planError } = await supabase
          .from('user_plans')
          .select(
            `id, current_weight_kg, target_weight_kg, start_weight_kg, start_date, current_rank, deadline_weeks, end_date, current_calorie_target, protein_grams, fat_grams, carb_grams, water_liters, step_goal, ${WORKOUT_SETUP_COLUMNS}`
          )
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (planError) {
          setMessage(`Could not load your plan: ${planError.message}`);
          return;
        }
        if (!planData) {
          setMessage('No plan found yet.');
          return;
        }
        setPlan(planData);

        // Find today's log, or create it with today's targets copied from the plan
        const today = todayLocalDate();
        const { data: existing, error: logError } = await supabase
          .from('daily_logs')
          .select(LOG_COLUMNS)
          .eq('user_id', user.id)
          .eq('log_date', today)
          .maybeSingle();

        if (logError) {
          setMessage(`Could not load today's log: ${logError.message}`);
          return;
        }

        let todayLog = existing;
        if (!todayLog) {
          const { data: created, error: createError } = await supabase
            .from('daily_logs')
            .insert({
              user_id: user.id,
              plan_id: planData.id,
              log_date: today,
              calorie_target: planData.current_calorie_target,
              protein_target: planData.protein_grams,
              fat_target: planData.fat_grams,
              carb_target: planData.carb_grams,
              water_target_liters: planData.water_liters,
              steps_target: planData.step_goal,
            })
            .select(LOG_COLUMNS)
            .single();

          if (createError) {
            setMessage(`Could not start today's log: ${createError.message}`);
            return;
          }
          todayLog = created;
        }

        setLog(todayLog);
        setSavedPoints(Number(todayLog.points_earned));
        // Show the saved sleep times, or the usual defaults if nothing is logged yet
        setBedtime(timeToDate(todayLog.sleep_bedtime ?? SLEEP.defaultBedtime));
        setWakeTime(timeToDate(todayLog.sleep_wake_time ?? SLEEP.defaultWakeTime));

        fetchTrialPlan()
          .then(async (trialPlan) => {
            const trials = trialPlan ? await fetchTrials(trialPlan.id) : [];
            // Stops on the path count only trials of the current goal
            const doneThisGoal = trialPlan ? trials.length - Math.min(trialPlan.start_trials_done, trials.length) : 0;
            setTrial({ next: trialPlan ? upcomingTrial(trialPlan, trials) : null, done: doneThisGoal });
          })
          .catch(() => setTrial(null));
        fetchTrialXp()
          .then(setTrialXp)
          .catch(() => setTrialXp(0));

        fetchEntries(today)
          .then((entries) => {
            setFoods(entries);
            setFoodError('');
          })
          .catch((e: Error) => setFoodError(`Could not load today's foods: ${e.message}`));

        // Earlier days, for the streak and XP. A day with no row counts as nothing logged.
        const { data: pastRows } = await supabase
          .from('daily_logs')
          .select('log_date, meals_logged, water_logged_liters, water_target_liters, steps_logged, sleep_hours, workout_done, mood_rating, habit_id, points_earned')
          .eq('user_id', user.id)
          .lt('log_date', today)
          .order('log_date', { ascending: true });

        setPastXp((pastRows ?? []).reduce((sum, row) => sum + Number(row.points_earned), 0));

        setHistory(
          (pastRows ?? []).map((row) => ({
            date: row.log_date,
            itemsLogged: loggedItemCount({
              mealsLogged: row.meals_logged,
              waterLiters: row.water_logged_liters,
              waterTargetLiters: row.water_target_liters,
              steps: row.steps_logged,
              workoutDone: (row.workout_done ?? []).length > 0,
              sleepHours: row.sleep_hours,
              mood: row.mood_rating,
            }),
          }))
        );

        // Optional answers: injuries filter today's habit, and the card asks for missing ones
        const answers = await fetchAboutYou().catch(() => null);
        setAboutYou(answers);

        // Pick today's habit once and save it, so it stays the same all day
        if (!todayLog.habit_id) {
          const todaysWorkout = todayWorkout(planData);
          const habit = pickHabit({
            date: today,
            path: todaysWorkout ? 'workout_path' : 'step_path',
            isWorkoutDay: todaysWorkout?.kind === 'workout',
            recentIds: (pastRows ?? []).map((row) => row.habit_id).filter((id): id is string => !!id),
            injuries: injuryIds(answers),
          });
          const { error: habitError } = await supabase
            .from('daily_logs')
            .update({ habit_id: habit.id })
            .eq('id', todayLog.id);
          if (!habitError) setLog({ ...todayLog, habit_id: habit.id });
        }

        setMessage('');
      }

      loadEverything();
    }, [])
  );

  async function handleAddWater() {
    if (!log) return;
    const next = Math.round((log.water_logged_liters + LOGGING.waterStepLiters) * 100) / 100;

    const { error } = await supabase
      .from('daily_logs')
      .update({ water_logged_liters: next })
      .eq('id', log.id);

    if (error) {
      setMessage(`Could not save water: ${error.message}`);
      return;
    }
    setMessage('');
    setLog({ ...log, water_logged_liters: next });
  }

  async function handleToggleHabit() {
    if (!log) return;
    const next = !log.habit_done;
    setLog({ ...log, habit_done: next });
    const { error } = await supabase.from('daily_logs').update({ habit_done: next }).eq('id', log.id);
    if (error) {
      setLog({ ...log, habit_done: !next });
      setMessage(`Could not save: ${error.message}`);
    }
  }

  async function handleMood(rating: number) {
    if (!log) return;
    const before = log.mood_rating;
    setLog({ ...log, mood_rating: rating });
    const { error } = await supabase.from('daily_logs').update({ mood_rating: rating }).eq('id', log.id);
    if (error) {
      setLog({ ...log, mood_rating: before });
      setMessage(`Could not save: ${error.message}`);
    }
  }

  async function handleAddSteps() {
    if (!log) return;

    const steps = Number(stepsInput);
    if (!stepsInput || Number.isNaN(steps) || steps <= 0) {
      setMessage('Please enter the number of steps you walked.');
      return;
    }

    const next = Math.round(log.steps_logged + steps);

    const { error } = await supabase
      .from('daily_logs')
      .update({ steps_logged: next })
      .eq('id', log.id);

    if (error) {
      setMessage(`Could not save steps: ${error.message}`);
      return;
    }

    setMessage('');
    setLog({ ...log, steps_logged: next });
    setStepsInput('');
  }

  function handlePickTime(_event: unknown, selected: Date) {
    const field = openPicker;
    setOpenPicker(null);
    if (field === 'bedtime') setBedtime(selected);
    if (field === 'wake') setWakeTime(selected);
  }

  async function handleSaveSleep() {
    if (!log) return;

    const bed = dateToTime(bedtime);
    const wake = dateToTime(wakeTime);
    const hours = sleepHoursBetween(bed, wake);
    if (hours > SLEEP.maxHours) {
      setMessage(`That's ${hours} hours of sleep. Please check the times (AM / PM).`);
      return;
    }

    const next = {
      sleep_bedtime: bed,
      sleep_wake_time: wake,
      sleep_hours: hours,
    };

    const { error } = await supabase.from('daily_logs').update(next).eq('id', log.id);

    if (error) {
      setMessage(`Could not save sleep: ${error.message}`);
      return;
    }
    setMessage('');
    setLog({ ...log, ...next });
  }

  // Live preview of today's points (all the maths is in the engine)
  const food = log
    ? foodPoints({
        calories: { logged: log.calorie_logged, target: log.calorie_target },
        protein: { logged: log.protein_logged, target: log.protein_target },
        fat: { logged: log.fat_logged, target: log.fat_target },
        carbs: { logged: log.carb_logged, target: log.carb_target },
      })
    : null;
  const todayFoodPoints = food?.total ?? 0;
  const todayStepPoints =
    log && log.steps_target ? movementPoints(log.steps_logged, log.steps_target) : 0;
  // Workout users have no step goal: their movement points come from today's workout instead
  const workout = plan && log && log.steps_target === null ? todayWorkout(plan, undefined, log.workout_swaps) : null;
  const exercisesDone = doneCount(workout, log?.workout_done ?? []);
  const todayWorkoutPoints =
    workout?.kind === 'workout'
      ? movementPoints(exercisesDone, workout.exercises.length)
      : workout?.kind === 'rest' && WORKOUT.restDayEarnsFullPoints
        ? POINTS.movementMax
        : 0;
  const todayMovementPoints = workout ? todayWorkoutPoints : todayStepPoints;
  const sleepRange = `${SLEEP.fullFromHours}–${SLEEP.fullToHours} h`;
  const todaySleepPoints =
    log && log.sleep_hours != null ? sleepPoints(log.sleep_hours) : 0;
  // Daily tasks: water target, today's habit, mood rating
  const tasks = log
    ? tasksDone({
        waterLiters: log.water_logged_liters,
        waterTargetLiters: log.water_target_liters,
        habitDone: log.habit_done,
        mood: log.mood_rating,
      })
    : null;
  const todayTaskPoints = tasks ? Math.round(taskPoints(tasks.done, tasks.total) * 10) / 10 : 0;
  const habit = habitById(log?.habit_id);
  const todayTotalPoints = todayFoodPoints + todayMovementPoints + todayTaskPoints + todaySleepPoints;

  // Logging bonus and streak (rules live in the engine). Mood is not tracked yet.
  const loggedToday = log
    ? {
        mealsLogged: log.meals_logged,
        waterLiters: log.water_logged_liters,
        waterTargetLiters: log.water_target_liters,
        steps: log.steps_logged,
        workoutDone: exercisesDone > 0,
        sleepHours: log.sleep_hours,
        mood: log.mood_rating,
      }
    : null;
  const itemsLoggedToday = loggedToday ? loggedItemCount(loggedToday) : 0;
  // Finishing the water target earns one extra bonus point, but it doesn't count toward the streak
  const todayLoggingBonus = loggingPoints(
    itemsLoggedToday,
    loggedToday ? waterFullBonusItems(loggedToday) : 0
  );
  const today = todayLocalDate();
  const streakInfo = calculateStreak(
    [...history, { date: today, itemsLogged: itemsLoggedToday }],
    today
  );
  const todayStreakBonus = streakPoints(streakInfo.streakDays);

  // Everything earned today, and total XP (every earlier day plus today). 1 point = 1 XP.
  const totalPointsToday = todayTotalPoints + todayLoggingBonus + todayStreakBonus;
  const levelInfo = levelFromXp(Math.round(pastXp + trialXp + totalPointsToday));
  const rank = plan?.current_rank ?? 'recruit';

  // Save today's points whenever they change, so tomorrow they count toward XP
  const logId = log?.id;
  useEffect(() => {
    if (!logId) return;
    const rounded = Math.round(totalPointsToday * 10) / 10;
    if (rounded === savedPoints) return;

    supabase
      .from('daily_logs')
      .update({ points_earned: rounded })
      .eq('id', logId)
      .then(({ error }) => {
        if (!error) setSavedPoints(rounded);
      });
  }, [logId, totalPointsToday, savedPoints]);

  // The weights drawn on the journey path (from the engine)
  // Measured from the fixed start, so a new weigh-in moves "you", not the path
  const journeyDays =
    plan?.start_date && plan.end_date
      ? daysBetween(plan.start_date, plan.end_date)
      : plan?.deadline_weeks
        ? plan.deadline_weeks * 7
        : null;
  const journeyWeights =
    plan && plan.target_weight_kg && journeyDays && journeyDays > 0
      ? weightPath({
          goal: 'lose_weight',
          startKg: plan.start_weight_kg ?? plan.current_weight_kg,
          targetKg: plan.target_weight_kg,
          totalDays: journeyDays,
        })
      : null;


  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[GAME.colors.glowTop, GAME.colors.background]}
        style={styles.atmosphere}
        pointerEvents="none"
      />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.topRow}>
            <Text style={styles.eyebrow}>TODAY</Text>
            <View style={styles.topButtons}>
              <Pressable
                onPress={() => router.push('/history')}
                hitSlop={10}
                style={({ pressed }) => [styles.profileButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="History">
                <Text style={styles.profileLabel}>History</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/profile')}
                hitSlop={10}
                style={({ pressed }) => [styles.profileButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Profile">
                <Text style={styles.profileLabel}>Profile</Text>
              </Pressable>
            </View>
          </View>

          {!!message && <Text style={styles.message}>{message}</Text>}

          {log && food && (
            <>
              <RankCard
                rankId={rank}
                rankLabel={rankLabel(rank)}
                level={levelInfo.level}
                xpIntoLevel={levelInfo.xpIntoLevel}
                xpForNext={levelInfo.xpForNext}
              />

              <ScoreRing
                points={totalPointsToday}
                maxPoints={PERFECT_DAY_POINTS}
                questPoints={todayTotalPoints}
                goodDayAt={POINTS.goodDayBase}
              />

              <StreakRow
                loggingPoints={todayLoggingBonus}
                loggingMax={POINTS.loggingMax}
                streakDays={streakInfo.streakDays}
                streakBonus={todayStreakBonus}
                streakBonusMax={POINTS.streakCapPoints}
                atRisk={streakInfo.atRisk && itemsLoggedToday < STREAK.minItemsPerDay}
              />

              {trial?.next?.due && (
                <Pressable
                  onPress={() => router.push('/trial')}
                  style={({ pressed }) => [styles.weighIn, pressed && styles.pressed]}
                  accessibilityRole="button">
                  <Text style={styles.weighInEmoji}>⚔️</Text>
                  <View style={styles.weighInText}>
                    <Text style={styles.weighInTitle}>Monthly Trial day</Text>
                    <Text style={styles.weighInDetail}>
                      Month {trial.next.number} of {trial.next.total}: weigh in and see if you rank up.
                    </Text>
                  </View>
                  <Text style={styles.weighInArrow}>›</Text>
                </Pressable>
              )}

              {aboutYou && !aboutYou.about_you_dismissed && aboutYouDone(aboutYou) < ABOUT_YOU_TOTAL && (
                <View style={styles.weighIn}>
                  <Pressable
                    onPress={() => router.push('/about-you')}
                    style={({ pressed }) => [styles.aboutYouMain, pressed && styles.pressed]}
                    accessibilityRole="button">
                    <Text style={styles.weighInEmoji}>📝</Text>
                    <View style={styles.weighInText}>
                      <Text style={styles.weighInTitle}>
                        Tell us more about you · {aboutYouDone(aboutYou)} of {ABOUT_YOU_TOTAL}
                      </Text>
                      <Text style={styles.weighInDetail}>A few taps to make your plan safer and more personal.</Text>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setAboutYou({ ...aboutYou, about_you_dismissed: true });
                      saveAboutYou({ about_you_dismissed: true }).catch(() => {});
                    }}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Not now">
                    <Text style={styles.notNow}>Not now</Text>
                  </Pressable>
                </View>
              )}

              <Text style={styles.sectionTitle}>Daily quests</Text>

              <QuestCard
                icon={<FoodIcon />}
                accent={GAME.quest.food}
                title="Calories"
                subtitle={`${log.calorie_logged.toLocaleString()} / ${
                  log.calorie_target?.toLocaleString() ?? '?'
                } kcal · ${food.calories} / ${FOOD_POINTS.calories} pts`}
                chipText={`${todayFoodPoints} / ${POINTS.calorieMax}`}
                chipStyle={todayFoodPoints >= POINTS.calorieMax ? 'complete' : 'earning'}
                progress={share(log.calorie_logged, log.calorie_target)}
                actionLabel="Add food"
                onAction={() => router.push('/add-food')}
                actionStyle="secondary"
              >
                <View style={styles.macroRow}>
                  <MacroBar
                    label="Protein"
                    logged={log.protein_logged}
                    target={log.protein_target}
                    points={food.protein}
                    maxPoints={FOOD_POINTS.protein}
                  />
                  <MacroBar
                    label="Fat"
                    logged={log.fat_logged}
                    target={log.fat_target}
                    points={food.fat}
                    maxPoints={FOOD_POINTS.fat}
                  />
                  <MacroBar
                    label="Carbs"
                    logged={log.carb_logged}
                    target={log.carb_target}
                    points={food.carbs}
                    maxPoints={FOOD_POINTS.carbs}
                  />
                </View>
                {!!foodError && <Text style={styles.hint}>{foodError}</Text>}
                {foods.length === 0 && !foodError && (
                  <Text style={styles.hint}>Nothing logged yet today. Tap Add food to start.</Text>
                )}
                {MEALS.map((meal) => {
                  const mealFoods = foods.filter((f) => f.meal === meal.id);
                  if (mealFoods.length === 0) return null;
                  return (
                    <View key={meal.id} style={styles.mealGroup}>
                      <Text style={styles.mealTitle}>{meal.label}</Text>
                      {mealFoods.map((f) => (
                        <FoodRow
                          key={f.id}
                          name={f.name}
                          detail={describeServing(f.portion, f.servings)}
                          calories={scaleNutrition(f, f.servings).calories}
                          onPress={() => router.push({ pathname: '/edit-food', params: { id: f.id } })}
                        />
                      ))}
                    </View>
                  );
                })}
              </QuestCard>

              {log.steps_target !== null && (
                <QuestCard
                  icon={<StepsIcon />}
                  accent={GAME.quest.steps}
                  title="Steps"
                  subtitle={`${log.steps_logged.toLocaleString()} / ${log.steps_target.toLocaleString()} steps`}
                  chipText={`${round1(todayStepPoints)} / ${POINTS.movementMax}`}
                  chipStyle={todayStepPoints >= POINTS.movementMax ? 'complete' : 'earning'}
                  progress={share(log.steps_logged, log.steps_target)}
                  actionLabel="Add steps"
                  onAction={handleAddSteps}
                  actionStyle="secondary"
                >
                  <TextInput
                    placeholder="Steps you just walked"
                    value={stepsInput}
                    onChangeText={setStepsInput}
                    keyboardType="number-pad"
                    style={styles.input}
                    placeholderTextColor={GAME.colors.textMuted}
                  />
                </QuestCard>
              )}

              {workout && (
                <QuestCard
                  icon={<StepsIcon />}
                  accent={GAME.quest.steps}
                  title="Workout"
                  subtitle={
                    workout.kind === 'workout'
                      ? `${workout.label} · ${exercisesDone} / ${workout.exercises.length} exercises`
                      : 'Rest day · recovery counts'
                  }
                  chipText={`${round1(todayWorkoutPoints)} / ${POINTS.movementMax}`}
                  chipStyle={todayWorkoutPoints >= POINTS.movementMax ? 'complete' : 'earning'}
                  progress={todayWorkoutPoints / POINTS.movementMax}
                  actionLabel={
                    workout.kind === 'rest'
                      ? 'See plan'
                      : exercisesDone === 0
                        ? 'Start workout'
                        : 'Continue workout'
                  }
                  onAction={() => router.push('/workout')}
                  actionStyle={workout.kind === 'workout' && exercisesDone === 0 ? 'primary' : 'secondary'}
                />
              )}

              {tasks && (
                <QuestCard
                  icon={<TasksIcon />}
                  accent={GAME.quest.tasks}
                  title="Daily tasks"
                  subtitle={`${tasks.done} of ${tasks.total} done`}
                  chipText={`${todayTaskPoints} / ${POINTS.taskMax}`}
                  chipStyle={tasks.done === tasks.total ? 'complete' : tasks.done > 0 ? 'earning' : 'neutral'}
                  progress={tasks.done / tasks.total}>
                  <View style={styles.task}>
                    <TaskCheck done={tasks.water} />
                    <View style={styles.taskText}>
                      <Text style={styles.taskName}>💧 Drink your water</Text>
                      <Text style={styles.taskDetail}>
                        {log.water_logged_liters} / {log.water_target_liters ?? '?'} L
                      </Text>
                    </View>
                    <Pressable
                      onPress={handleAddWater}
                      style={({ pressed }) => [styles.taskButton, pressed && styles.pressed]}
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${LOGGING.waterStepLiters * 1000} ml of water`}>
                      <Text style={styles.taskButtonLabel}>+ {LOGGING.waterStepLiters * 1000} ml</Text>
                    </Pressable>
                  </View>

                  {habit && (
                    <Pressable
                      onPress={handleToggleHabit}
                      style={({ pressed }) => [styles.task, pressed && styles.pressed]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: log.habit_done }}>
                      <TaskCheck done={log.habit_done} />
                      <View style={styles.taskText}>
                        <Text style={[styles.taskName, log.habit_done && styles.taskNameDone]}>{habit.text}</Text>
                        <Text style={styles.taskDetail}>Today&apos;s habit · tap when done</Text>
                      </View>
                    </Pressable>
                  )}

                  <View style={styles.task}>
                    <TaskCheck done={tasks.mood} />
                    <View style={styles.taskText}>
                      <Text style={styles.taskName}>How do you feel today?</Text>
                      <View style={styles.moodRow}>
                        {MOOD_EMOJI.map((emoji, i) => {
                          const rating = i + 1;
                          const picked = log.mood_rating === rating;
                          return (
                            <Pressable
                              key={rating}
                              onPress={() => handleMood(rating)}
                              hitSlop={4}
                              style={({ pressed }) => [
                                styles.mood,
                                picked && styles.moodPicked,
                                pressed && styles.pressed,
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel={`Mood ${rating} of ${TASKS.moodMax}`}
                              accessibilityState={{ selected: picked }}>
                              <Text style={[styles.moodEmoji, log.mood_rating !== null && !picked && styles.moodFaded]}>
                                {emoji}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  </View>
                </QuestCard>
              )}

              <QuestCard
                icon={<SleepIcon />}
                accent={GAME.quest.sleep}
                title="Sleep"
                subtitle={
                  log.sleep_hours != null
                    ? `${log.sleep_hours} h slept · best ${sleepRange}`
                    : `Log last night's sleep · best ${sleepRange}`
                }
                chipText={`${round1(todaySleepPoints)} / ${POINTS.sleepMax}`}
                chipStyle={
                  todaySleepPoints >= POINTS.sleepMax
                    ? 'complete'
                    : log.sleep_hours != null
                      ? 'earning'
                      : 'neutral'
                }
                progress={todaySleepPoints / POINTS.sleepMax}
                actionLabel={log.sleep_hours != null ? 'Update sleep' : 'Save sleep'}
                onAction={handleSaveSleep}
                actionStyle="secondary"
              >
                <View style={styles.sleepRow}>
                  <Pressable onPress={() => setOpenPicker('bedtime')} style={styles.timeBox}>
                    <Text style={styles.macroLabel}>Went to bed</Text>
                    <Text style={styles.timeValue}>{formatClock(bedtime)}</Text>
                  </Pressable>
                  <Pressable onPress={() => setOpenPicker('wake')} style={styles.timeBox}>
                    <Text style={styles.macroLabel}>Woke up</Text>
                    <Text style={styles.timeValue}>{formatClock(wakeTime)}</Text>
                  </Pressable>
                </View>
                <Text style={styles.hint}>
                  {sleepHoursBetween(dateToTime(bedtime), dateToTime(wakeTime))} hours of sleep
                </Text>
                {openPicker && (
                  <DateTimePicker
                    value={openPicker === 'bedtime' ? bedtime : wakeTime}
                    mode="time"
                    onValueChange={handlePickTime}
                    onDismiss={() => setOpenPicker(null)}
                  />
                )}
              </QuestCard>
            </>
          )}

          {plan && journeyWeights && (
            <>
              <Text style={styles.sectionTitle}>Your journey</Text>
              <Pressable
                onPress={() => router.push('/weight')}
                style={({ pressed }) => pressed && styles.pressed}
                accessibilityRole="button"
                accessibilityLabel="Your weight">
                <JourneyPath
                  weightsKg={journeyWeights}
                  weeks={journeyDays ? Math.round(journeyDays / 7) : null}
                  currentKg={plan.current_weight_kg}
                  stopsDone={trial?.done ?? 0}
                />
              </Pressable>
              {trial?.next && !trial.next.due && (
                <Text style={styles.nextTrial}>
                  Next Monthly Trial in {trial.next.daysUntil} day{trial.next.daysUntil === 1 ? '' : 's'} ⚔️
                </Text>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function TaskCheck({ done }: { done: boolean }) {
  return (
    <View style={[styles.taskCheck, done && styles.taskCheckDone]}>
      {done && <Text style={styles.taskCheckMark}>✓</Text>}
    </View>
  );
}

function MacroBar({
  label,
  logged,
  target,
  points,
  maxPoints,
}: {
  label: string;
  logged: number;
  target: number | null;
  points: number;
  maxPoints: number;
}) {
  return (
    <View style={styles.macro}>
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={styles.macroValue}>
        {logged} / {target ?? '?'} g
      </Text>
      <View style={styles.macroTrack}>
        <View style={[styles.macroFill, { width: `${share(logged, target) * 100}%` }]} />
      </View>
      <Text style={styles.macroLabel}>
        {points} / {maxPoints} pts
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: GAME.colors.background },
  atmosphere: { position: 'absolute', top: 0, left: 0, right: 0, height: 480 },
  safeArea: { flex: 1 },
  content: { padding: GAME.spacing.screen, gap: GAME.spacing.gap },
  eyebrow: { letterSpacing: 2, color: GAME.colors.textMuted, fontSize: 12, fontWeight: '700' },
  message: { color: GAME.colors.text, fontSize: 14 },
  sectionTitle: { color: GAME.colors.text, fontSize: 16, fontWeight: '700', marginTop: 6 },
  hint: { color: GAME.colors.textMuted, fontSize: 13 },
  macroRow: { flexDirection: 'row', gap: 12 },
  macro: { flex: 1, gap: 6 },
  macroLabel: { color: GAME.colors.textMuted, fontSize: 12 },
  macroValue: { color: GAME.colors.text, fontSize: 13, fontWeight: '700' },
  macroTrack: {
    height: 4,
    borderRadius: GAME.radius.pill,
    backgroundColor: GAME.colors.surfaceRaised,
    overflow: 'hidden',
  },
  macroFill: { height: 4, backgroundColor: GAME.colors.primary },
  input: {
    borderWidth: 1,
    borderColor: GAME.colors.border,
    borderRadius: GAME.radius.button,
    padding: 12,
    width: '100%',
    color: GAME.colors.text,
    backgroundColor: GAME.colors.background,
  },
  mealGroup: { gap: 8 },
  mealTitle: { color: GAME.colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  sleepRow: { flexDirection: 'row', gap: 12 },
  timeBox: {
    flex: 1,
    gap: 4,
    borderWidth: 1,
    borderColor: GAME.colors.border,
    borderRadius: GAME.radius.button,
    padding: 12,
    backgroundColor: GAME.colors.background,
  },
  timeValue: { color: GAME.colors.text, fontSize: 18, fontWeight: '700' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topButtons: { flexDirection: 'row', gap: 8 },
  task: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  taskText: { flex: 1, gap: 2 },
  taskName: { color: GAME.colors.text, fontSize: 15, fontWeight: '600' },
  taskNameDone: { textDecorationLine: 'line-through', opacity: 0.7 },
  taskDetail: { color: GAME.colors.textMuted, fontSize: 13 },
  taskCheck: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: GAME.colors.edgeLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskCheckDone: { backgroundColor: GAME.quest.tasks, borderColor: GAME.quest.tasks },
  taskCheckMark: { color: GAME.colors.onPrimary, fontSize: 14, fontWeight: '800' },
  taskButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: GAME.radius.pill,
    backgroundColor: GAME.quest.water,
  },
  taskButtonLabel: { color: GAME.colors.onPrimary, fontSize: 13, fontWeight: '700' },
  moodRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  mood: { padding: 4, borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  moodPicked: { borderColor: GAME.quest.tasks, backgroundColor: 'rgba(255, 122, 168, 0.14)' },
  moodEmoji: { fontSize: 26 },
  moodFaded: { opacity: 0.4 },
  weighIn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: GAME.radius.card,
    backgroundColor: GAME.colors.surface,
    borderWidth: 1,
    borderColor: GAME.colors.reward,
  },
  weighInEmoji: { fontSize: 26 },
  weighInText: { flex: 1, gap: 2 },
  weighInTitle: { color: GAME.colors.text, fontSize: 16, fontWeight: '700' },
  weighInDetail: { color: GAME.colors.textMuted, fontSize: 13, lineHeight: 18 },
  weighInArrow: { color: GAME.colors.textMuted, fontSize: 24 },
  aboutYouMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  notNow: { color: GAME.colors.textMuted, fontSize: 13, fontWeight: '600' },
  nextTrial: { color: GAME.colors.textMuted, fontSize: 13, textAlign: 'center' },
  profileButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: GAME.radius.pill,
    backgroundColor: GAME.colors.surface,
    borderWidth: 1,
    borderColor: GAME.colors.border,
  },
  profileLabel: { color: GAME.colors.text, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.75 },
});