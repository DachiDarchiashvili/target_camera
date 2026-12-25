# Project: Target Camera — Android Expo App

## Requirements

Product requirements are in [docs/requirements.md](docs/requirements.md). Read them before
designing or building a feature.

## Design

The app's design is the
[Target Camera app design](https://claude.ai/artifact/4XyDgcuJci8D9BRirhA1iD) canvas (private
to its owner). Each screen is one file in it, `project/<Name>.dc.html`; list the canvas's files
and read them there instead of opening the link as a web page.

Keep the two attached:

- Before changing a screen, read its board on the canvas.
- A design change goes on the canvas first, then into the code.
- A screen change made only in code goes back onto the canvas in the same piece of work.

## Target platform

This is an **Android-only** Expo app. Do not implement iOS-only or web-only features.
All UI, navigation, and native APIs must work on Android.

## Stack

- Expo SDK **58** (expo ~58.1.4) · expo-router **~58.1.1** (file-based routing under `src/app/`)
- React Native **0.88.2** · React **19.3**
- TypeScript throughout — all new files use `.tsx` / `.ts`
- `react-native-reanimated` 4.x and `react-native-gesture-handler` 3.x are available for animations and gestures

## Expo API note

Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code.
APIs change between SDK versions — never guess from memory.

## Code conventions

- `StyleSheet.create` for all styles — no inline style objects except for truly dynamic values
- Prefer `Pressable` with `android_ripple` over `TouchableOpacity` for interactive elements
- Use `SafeAreaView` / `useSafeAreaInsets` from `react-native-safe-area-context` for edge-to-edge layout
- Dark theme from the design; colours live in `src/constants/theme.ts`
- Keep business logic in plain TypeScript modules under `src/`, with no React dependencies
- Screens go in `src/app/`, shared components in `src/components/`, theme tokens in `src/constants/theme.ts`
