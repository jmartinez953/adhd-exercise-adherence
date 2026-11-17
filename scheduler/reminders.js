// Import the platform check, notification APIs, database logging, and clock helper.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { addReminder, deleteTaskReminders, getTaskReminders } from './db.js';
import { toMinutes } from './logic/time.js';

// Show reminders even while the app is open (the same setting the sandbox test used).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

// Ask for notification permission after creating Android's required channel.
export async function requestNotificationPermission() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('tasks', {
      name: 'Tasks',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.status === 'granted';
}

// Convert an app-day task time to a local real Date, moving pre-wake times to tomorrow.
export function taskDate(task, bedtime) {
  const [year, month, day] = task.day.split('-').map(Number);
  const [hours, minutes] = task.idealTime.split(':').map(Number);
  const date = new Date(year, month - 1, day, hours, minutes, 0, 0);
  const wakeTime = (toMinutes(bedtime) + 480) % 1440;
  if (toMinutes(task.idealTime) < wakeTime) date.setDate(date.getDate() + 1);
  return date;
}

// Schedule one notification and record its native id and time in SQLite.
async function scheduleOne(database, task, kind, date, title, body) {
  const notificationId = await Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
    },
  });
  await addReminder(database, task.id, notificationId, kind, date.toISOString());
}

// Schedule future heads-up and start reminders for every timed pending task.
export async function schedulePendingReminders(database, tasks, bedtime, now = new Date()) {
  for (const task of tasks) {
    if (task.idealTime === null || task.status === 'completed') continue;
    const startDate = taskDate(task, bedtime);
    if (startDate <= now) continue;
    const headsUpDate = new Date(startDate.getTime() - 10 * 60 * 1000);
    if (headsUpDate > now) {
      await scheduleOne(
        database,
        task,
        'heads-up',
        headsUpDate,
        '10 minutes until your next task',
        'Your next task starts in 10 minutes.'
      );
    }
    await scheduleOne(
      database,
      task,
      'start',
      startDate,
      'Your next task is up',
      'It is time to begin your next task.'
    );
  }
}

// Cancel a task's native reminders and remove their local log rows.
export async function cancelTaskReminders(database, taskId) {
  const reminders = await getTaskReminders(database, taskId);
  for (const reminder of reminders) {
    await Notifications.cancelScheduledNotificationAsync(reminder.notificationId);
  }
  await deleteTaskReminders(database, taskId);
}
