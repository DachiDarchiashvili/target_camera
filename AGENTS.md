# Project: Target Camera — Android Expo App

## Requirements

Product requirements are in [docs/requirements.md](docs/requirements.md). Read them before
designing or building a feature.

## Target platform

This is an **Android-only** Expo app. Do not implement iOS-only or web-only features.
All UI, navigation, and native APIs must work on Android.

## Stack

- Expo SDK **58** (expo 58.1.3, pinned) · expo-router **58.1.0** (file-based routing under `src/app/`)
- React Native **0.88.2** · React **19.3**
- TypeScript throughout — all new files use `.tsx` / `.ts`
- `react-native-reanimated` 4.x and `react-native-gesture-handler` 3.x are available for animations and gestures
- `@expo/ui` 58.x is available for Expo's native UI primitives

## Expo API note

Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code.
APIs change between SDK versions — never guess from memory.

## Code conventions

- `StyleSheet.create` for all styles — no inline style objects except for truly dynamic values
- Prefer `Pressable` with `android_ripple` over `TouchableOpacity` for interactive elements
- Use `SafeAreaView` / `useSafeAreaInsets` from `react-native-safe-area-context` for edge-to-edge layout
- OLED-black background (`#000000`) saves battery on Android AMOLED screens
- Keep business logic in plain TypeScript modules under `src/`, with no React dependencies
- Screens go in `src/app/`, shared components in `src/components/`, theme tokens in `src/constants/theme.ts`
