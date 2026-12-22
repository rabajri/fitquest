import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* Food, workout and trial screens slide up over the dashboard */}
      <Stack.Screen name="add-food" options={{ presentation: 'modal' }} />
      <Stack.Screen name="edit-food" options={{ presentation: 'modal' }} />
      <Stack.Screen name="workout" options={{ presentation: 'modal' }} />
      <Stack.Screen name="trial" options={{ presentation: 'modal' }} />
      <Stack.Screen name="goal-change" options={{ presentation: 'modal' }} />
      <Stack.Screen name="about-you" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
