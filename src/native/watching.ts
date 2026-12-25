import { AppRegistry, PermissionsAndroid, Platform } from 'react-native';

import { cameraNative } from './cameraNative';

let active = false;
const endTasks: (() => void)[] = [];

// React Native keeps timers running in the background only while a headless task is unfinished.
// The native service starts this one; it ends when watching does.
AppRegistry.registerHeadlessTask('WatchTarget', () => () =>
  active ? new Promise<void>((resolve) => endTasks.push(resolve)) : Promise.resolve(),
);

/** Keeps the app working off the screen, or changes the words of its notification. */
export async function showWatching(title: string, text: string, channelName: string, stopLabel: string): Promise<void> {
  active = true;
  await cameraNative?.showWatching(title, text, channelName, stopLabel);
}

export async function endWatching(): Promise<void> {
  active = false;
  endTasks.splice(0).forEach((end) => end());
  await cameraNative?.endWatching();
}

/** Android 13 asks the user before showing notifications. Watching works without, only unseen. */
export async function askForNotifications(): Promise<boolean> {
  if (Number(Platform.Version) < 33) return true;
  const answer = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  return answer === PermissionsAndroid.RESULTS.GRANTED;
}
