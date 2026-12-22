import { Chip, foodStyles, GameButton } from '@/components/food/food-ui';
import { GAME } from '@/constants/game-theme';
import {
  ALLERGY_OPTIONS,
  type AboutYou,
  DIET_OPTIONS,
  EXPERIENCE_OPTIONS,
  fetchAboutYou,
  INJURY_OPTIONS,
  MOTIVATION_OPTIONS,
  saveAboutYou,
  toggleChoice,
} from '@/lib/about-you';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** "More about you": four quick, tap-only questions. Every one is optional. */
export default function AboutYouScreen() {
  const [answers, setAnswers] = useState<AboutYou | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetchAboutYou()
      .then((a) =>
        setAnswers(
          a ?? { injuries: null, experience_level: null, diet: null, allergies: null, motivation: null, about_you_dismissed: false }
        )
      )
      .catch((e) => setMessage(`Could not load your answers: ${(e as Error).message}`));
  }, []);

  const set = (changes: Partial<AboutYou>) => setAnswers((a) => (a ? { ...a, ...changes } : a));

  async function handleSave() {
    if (!answers) return;
    setSaving(true);
    try {
      // An emptied list counts as not answered
      const list = (ids: string[] | null) => (ids && ids.length > 0 ? ids : null);
      await saveAboutYou({
        injuries: list(answers.injuries),
        experience_level: answers.experience_level,
        diet: answers.diet,
        allergies: list(answers.allergies),
        motivation: answers.motivation,
      });
      router.back();
    } catch (e) {
      setMessage(`Could not save: ${(e as Error).message}`);
      setSaving(false);
    }
  }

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
          <Text style={foodStyles.headerTitle}>More about you</Text>
        </View>

        <ScrollView contentContainerStyle={foodStyles.content}>
          {!answers && !message && <ActivityIndicator color={GAME.colors.primary} />}

          {answers && (
            <>
              <Text style={foodStyles.muted}>
                All optional. Each answer makes your plan safer and more personal. Change them any time.
              </Text>

              <Question title="Any injuries or pain?" why="We'll skip daily habits that could make it worse.">
                {INJURY_OPTIONS.map((o) => (
                  <Chip
                    key={o.id}
                    label={o.label}
                    selected={!!answers.injuries?.includes(o.id)}
                    onPress={() => set({ injuries: toggleChoice(answers.injuries, o.id) })}
                  />
                ))}
              </Question>

              <Question title="How much training experience do you have?" why="Used to shape your workouts and monthly review.">
                {EXPERIENCE_OPTIONS.map((o) => (
                  <Chip
                    key={o.id}
                    label={o.label}
                    selected={answers.experience_level === o.id}
                    onPress={() => set({ experience_level: o.id })}
                  />
                ))}
                {answers.experience_level && (
                  <Text style={[foodStyles.muted, styles.fullWidth]}>
                    {EXPERIENCE_OPTIONS.find((o) => o.id === answers.experience_level)?.hint}
                  </Text>
                )}
              </Question>

              <Question title="How do you eat?" why="Used for food ideas and your monthly review.">
                {DIET_OPTIONS.map((o) => (
                  <Chip key={o.id} label={o.label} selected={answers.diet === o.id} onPress={() => set({ diet: o.id })} />
                ))}
                <Text style={[styles.subTitle, styles.fullWidth]}>Allergies</Text>
                {ALLERGY_OPTIONS.map((o) => (
                  <Chip
                    key={o.id}
                    label={o.label}
                    selected={!!answers.allergies?.includes(o.id)}
                    onPress={() => set({ allergies: toggleChoice(answers.allergies, o.id) })}
                  />
                ))}
              </Question>

              <Question title="What's your biggest reason?" why="Your monthly message will remind you of it.">
                {MOTIVATION_OPTIONS.map((o) => (
                  <Chip
                    key={o.id}
                    label={o.label}
                    selected={answers.motivation === o.id}
                    onPress={() => set({ motivation: o.id })}
                  />
                ))}
              </Question>

              {!!message && <Text style={foodStyles.error}>{message}</Text>}
              <GameButton label={saving ? 'Saving…' : 'Save'} onPress={handleSave} disabled={saving} />
            </>
          )}

          {!answers && !!message && <Text style={foodStyles.error}>{message}</Text>}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function Question({ title, why, children }: { title: string; why: string; children: ReactNode }) {
  return (
    <View style={foodStyles.card}>
      <Text style={foodStyles.title}>{title}</Text>
      <Text style={foodStyles.muted}>{why}</Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fullWidth: { width: '100%' },
  subTitle: { color: GAME.colors.text, fontSize: 15, fontWeight: '700', marginTop: 8 },
});
