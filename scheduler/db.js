import * as SQLite from 'expo-sqlite';

// Create the five local tables without inserting any user input.
const CREATE_TABLES = `
  CREATE TABLE IF NOT EXISTS profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    first_name TEXT NOT NULL,
    bedtime TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    ideal_time TEXT,
    length_minutes INTEGER,
    day TEXT NOT NULL,
    entered_at INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'completed'))
  );
  CREATE TABLE IF NOT EXISTS completions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    completed_at TEXT NOT NULL,
    day TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS reschedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    note TEXT NOT NULL,
    from_day TEXT NOT NULL,
    to_day TEXT NOT NULL,
    to_time TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    notification_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('heads-up', 'start')),
    scheduled_for TEXT NOT NULL
  );
`;

// Open the one persistent database and create its schema.
export async function openDatabase() {
  const database = await SQLite.openDatabaseAsync('scheduler.db');
  await database.execAsync(CREATE_TABLES);
  return database;
}

// Read the one saved profile row.
export function getProfile(database) {
  return database.getFirstAsync(
    'SELECT first_name AS firstName, bedtime FROM profile WHERE id = 1'
  );
}

// Insert or replace the one saved profile row with bound values.
export function saveProfile(database, firstName, bedtime) {
  return database.runAsync(
    `INSERT INTO profile (id, first_name, bedtime) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET first_name = excluded.first_name, bedtime = excluded.bedtime`,
    [firstName, bedtime]
  );
}

// Read pending tasks for one app day with names matching the logic module.
export function getPendingTasks(database, day) {
  return database.getAllAsync(
    `SELECT id, name, ideal_time AS idealTime, length_minutes AS lengthMinutes,
            day, entered_at AS enteredAt, status
       FROM tasks WHERE day = ? AND status = ?`,
    [day, 'pending']
  );
}

// Read pending tasks through one app day with names matching the logic module.
export function getPendingTasksThrough(database, day) {
  return database.getAllAsync(
    `SELECT id, name, ideal_time AS idealTime, length_minutes AS lengthMinutes,
            day, entered_at AS enteredAt, status
       FROM tasks WHERE day <= ? AND status = ?`,
    [day, 'pending']
  );
}

// Read every completion for ordering untimed tasks by past behavior.
export function getCompletions(database) {
  return database.getAllAsync(
    'SELECT name, completed_at AS completedAt, day FROM completions'
  );
}

// Insert a pending task and return its new database id.
export async function addTask(database, { name, idealTime, lengthMinutes, day, enteredAt }) {
  const result = await database.runAsync(
    `INSERT INTO tasks (name, ideal_time, length_minutes, day, entered_at, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [name, idealTime, lengthMinutes, day, enteredAt, 'pending']
  );
  return result.lastInsertRowId;
}

// Mark a task complete and record the completion time and app day.
export async function completeTask(database, taskId, name, completedAt, day) {
  await database.runAsync(
    'UPDATE tasks SET status = ? WHERE id = ?',
    ['completed', taskId]
  );
  await database.runAsync(
    'INSERT INTO completions (name, completed_at, day) VALUES (?, ?, ?)',
    [name, completedAt, day]
  );
}

// Move a task and record why and where it was rescheduled.
export async function rescheduleTask(
  database,
  taskId,
  note,
  fromDay,
  toDay,
  toTime
) {
  await database.runAsync(
    'UPDATE tasks SET day = ?, ideal_time = ?, status = ? WHERE id = ?',
    [toDay, toTime, 'pending', taskId]
  );
  await database.runAsync(
    `INSERT INTO reschedules (task_id, note, from_day, to_day, to_time)
     VALUES (?, ?, ?, ?, ?)`,
    [taskId, note, fromDay, toDay, toTime]
  );
}

// Read reminders belonging to one task before cancelling them.
export function getTaskReminders(database, taskId) {
  return database.getAllAsync(
    'SELECT notification_id AS notificationId FROM reminders WHERE task_id = ?',
    [taskId]
  );
}

// Record one scheduled notification using only bound values.
export function addReminder(database, taskId, notificationId, kind, scheduledFor) {
  return database.runAsync(
    `INSERT INTO reminders (task_id, notification_id, kind, scheduled_for)
     VALUES (?, ?, ?, ?)`,
    [taskId, notificationId, kind, scheduledFor]
  );
}

// Remove the database reminder records after native notifications are cancelled.
export function deleteTaskReminders(database, taskId) {
  return database.runAsync('DELETE FROM reminders WHERE task_id = ?', [taskId]);
}
