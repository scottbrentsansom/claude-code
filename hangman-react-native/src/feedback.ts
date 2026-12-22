// Haptic feedback standing in for the web versions' synthesised sounds
// (the Web Audio API doesn't exist in React Native).
import * as Haptics from 'expo-haptics'

const run = (p: Promise<void>) => void p.catch(() => {})

/** Correct guess. */
export const tink = () => run(Haptics.selectionAsync())
/** Wrong guess. */
export const buzz = () => run(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error))
/** Round won. */
export const hooray = () => run(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
/** Round lost. */
export const sadTrombone = () => run(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning))
