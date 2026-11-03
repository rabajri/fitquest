import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* Food and workout screens slide up over the dashboard */}
      <Stack.Screen name="add-food" options={{ presentation: 'modal' }} />
      <Stack.Screen name="edit-food" options={{ presentation: 'modal' }} />
      <Stack.Screen name="workout" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
