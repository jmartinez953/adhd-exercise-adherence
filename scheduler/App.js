// Import React state, native controls, database functions, logic, validation, and reminders.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Picker } from '@react-native-picker/picker';
import { orderAcrossDays } from './logic/ordering.js';
import { placeRescheduled } from './logic/rescheduling.js';
import { toMinutes } from './logic/time.js';
import {
  addTask,
  completeTask,
  getCompletions,
  getPendingTasksThrough,
  getProfile,
  openDatabase,
  rescheduleTask,
  saveProfile,
} from './db.js';
import {
  cancelTaskReminders,
  requestNotificationPermission,
  schedulePendingReminders,
} from './reminders.js';
import {
  validateFirstName,
  validateLength,
  validateName,
  validateTime,
} from './validation.js';

// Format a local Date as the app's HH:MM clock value.
function formatTime(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

// Convert a picker Date to HH:MM and validate it before storing it.
function timeFromPicker(date) {
  return validateTime(formatTime(date));
}

// Create a picker Date from a saved HH:MM bedtime.
function dateFromTime(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(2000, 0, 1, hours, minutes);
}

// Render a fixed light button whose label is always dark.
function ActionButton({ title, onPress }) {
  return <Pressable accessibilityRole="button" style={styles.actionButton} onPress={onPress}><Text style={styles.actionText}>{title}</Text></Pressable>;
}

// Format a local Date as the app's YYYY-MM-DD day value.
function formatDay(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Move an app-day string by a calendar-day offset.
function shiftDay(day, offset) {
  const [year, month, date] = day.split('-').map(Number);
  const shifted = new Date(year, month - 1, date);
  shifted.setDate(shifted.getDate() + offset);
  return formatDay(shifted);
}

// Calculate the app day, treating times before wake as the previous calendar date.
function getAppDay(bedtime, now = new Date()) {
  const wakeTime = (toMinutes(bedtime) + 480) % 1440;
  const today = formatDay(now);
  return toMinutes(formatTime(now)) < wakeTime ? shiftDay(today, -1) : today;
}

// Load today's pending tasks and all completion history for ordering.
async function loadToday(database, profile) {
  const day = getAppDay(profile.bedtime);
  const [tasks, completions] = await Promise.all([
    getPendingTasksThrough(database, day),
    getCompletions(database),
  ]);
  return { day, tasks, completions };
}

// Render the first-launch profile form and nothing from the task screen.
function ProfileScreen({ editMode, firstName, bedtime, bedtimeDate, showBedtimePicker, error, setFirstName, onBedtimeChange, onShowBedtime, onHideBedtime, onSave, onCancel }) {
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>{editMode ? 'Edit your profile' : 'Set up your profile'}</Text>
      <TextInput style={styles.input} placeholderTextColor="#666" placeholder="First name" value={firstName} onChangeText={setFirstName} />
      <ActionButton title={bedtime ? `Bedtime: ${bedtime}` : 'Choose bedtime'} onPress={onShowBedtime} />
      {showBedtimePicker && (
        <View>
          <DateTimePicker
            value={bedtimeDate}
            mode="time"
            display="spinner"
            themeVariant="light"
            is24Hour
            onValueChange={onBedtimeChange}
            onDismiss={onHideBedtime}
          />
          <ActionButton title="Done" onPress={onHideBedtime} />
        </View>
      )}
      <ActionButton title="Save profile" onPress={onSave} />
      {editMode && <ActionButton title="Cancel" onPress={onCancel} />}
      <Text style={styles.text}>{error}</Text>
    </View>
  );
}

// Render the one current task or the empty-day message.
function TodayScreen({ profile, day, currentTask, error, onComplete, onReschedule, onAdd, onEditProfile }) {
  return (
    <View style={styles.todayScreen}>
      <Text style={styles.greeting}>{`Hello ${profile.firstName}, let's get started with today's task`}</Text>
      {currentTask ? (
        <View style={styles.taskCard}>
          <Text style={styles.taskName}>{currentTask.name}</Text>
          <View style={styles.taskDetails}>
            {currentTask.day < day && <Text style={styles.taskDetail}>{`From: ${currentTask.day}`}</Text>}
            <Text style={styles.taskDetail}>{`Ideal time: ${currentTask.idealTime ?? 'None'}`}</Text>
            <Text style={styles.taskDetail}>{currentTask.lengthMinutes === null ? 'Length: not set (2 hours assumed)' : `Length: ${currentTask.lengthMinutes} minutes`}</Text>
          </View>
        </View>
      ) : <View style={styles.taskCard}><Text style={styles.taskDetail}>Nothing left today.</Text></View>}
      <View style={styles.todayActions}>
        {currentTask && <ActionButton title="Completed" onPress={onComplete} />}
        {currentTask && <ActionButton title="Reschedule" onPress={onReschedule} />}
        <ActionButton title="Add task" onPress={onAdd} />
        <ActionButton title="Edit profile" onPress={onEditProfile} />
      </View>
      <Text style={styles.text}>{error}</Text>
    </View>
  );
}

// Render the required reason or progress note for rescheduling.
function RescheduleScreen({ note, error, setNote, onSave, onCancel }) {
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>Why are you rescheduling?</Text>
      <TextInput style={styles.input} placeholderTextColor="#666" placeholder="A reason, or how far you got" multiline value={note} onChangeText={setNote} />
      <ActionButton title="Save reschedule" onPress={onSave} />
      <ActionButton title="Cancel" onPress={onCancel} />
      <Text style={styles.text}>{error}</Text>
    </View>
  );
}

// Render the required task name and optional task fields.
function AddTaskScreen({ name, idealTime, idealTimeDate, showIdealTimePicker, length, error, setName, onIdealTimeChange, onShowIdealTime, onHideIdealTime, onClearIdealTime, setLength, onSave, onCancel }) {
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>Add a task</Text>
      <TextInput style={styles.input} placeholderTextColor="#666" placeholder="Task name" value={name} onChangeText={setName} />
      <Pressable accessibilityRole="button" accessibilityState={{ selected: idealTime === null }} style={idealTime === null ? styles.choiceSelected : styles.choice} onPress={onClearIdealTime}>
        <Text style={idealTime === null ? styles.choiceSelectedText : styles.choiceText}>No set time</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: idealTime !== null }} style={idealTime !== null ? styles.choiceSelected : styles.choice} onPress={onShowIdealTime}>
        <Text style={idealTime !== null ? styles.choiceSelectedText : styles.choiceText}>{idealTime ?? 'Choose ideal time'}</Text>
      </Pressable>
      {showIdealTimePicker && (
        <View>
          <DateTimePicker
            value={idealTimeDate}
            mode="time"
            display="spinner"
            themeVariant="light"
            is24Hour
            onValueChange={onIdealTimeChange}
            onDismiss={onHideIdealTime}
          />
          <ActionButton title="Done" onPress={onHideIdealTime} />
        </View>
      )}
      <Text style={styles.text}>Length</Text>
      <Picker
        selectedValue={length}
        onValueChange={value => setLength(value)}
        style={styles.lengthPicker}
        itemStyle={styles.pickerItem}
      >
        <Picker.Item label="Not sure" value="not-sure" />
        <Picker.Item label="15 minutes" value="15" />
        <Picker.Item label="30 minutes" value="30" />
        <Picker.Item label="45 minutes" value="45" />
        <Picker.Item label="60 minutes" value="60" />
        <Picker.Item label="90 minutes" value="90" />
        <Picker.Item label="120 minutes" value="120" />
      </Picker>
      <ActionButton title="Save task" onPress={onSave} />
      <ActionButton title="Cancel" onPress={onCancel} />
      <Text style={styles.text}>{error}</Text>
    </View>
  );
}

// Open the database, then choose the profile screen or today's task screen.
export default function App() {
  const [database, setDatabase] = useState(null);
  const [profile, setProfile] = useState(null);
  const [screen, setScreen] = useState('loading');
  const [editProfileMode, setEditProfileMode] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [completions, setCompletions] = useState([]);
  const [error, setError] = useState('');
  const [firstName, setFirstName] = useState('');
  const [bedtime, setBedtime] = useState('');
  const [bedtimeDate, setBedtimeDate] = useState(() => new Date(2000, 0, 1, 23, 0));
  const [showBedtimePicker, setShowBedtimePicker] = useState(false);
  const [note, setNote] = useState('');
  const [taskName, setTaskName] = useState('');
  const [idealTime, setIdealTime] = useState(null);
  const [idealTimeDate, setIdealTimeDate] = useState(() => new Date(2000, 0, 1, 12, 0));
  const [showIdealTimePicker, setShowIdealTimePicker] = useState(false);
  const [length, setLength] = useState('not-sure');

  // Load saved local data once when the app opens.
  useEffect(() => {
    let active = true;
    (async () => {
      const openedDatabase = await openDatabase();
      const savedProfile = await getProfile(openedDatabase);
      if (!active) return;
      setDatabase(openedDatabase);
      if (savedProfile) {
        const today = await loadToday(openedDatabase, savedProfile);
        if (!active) return;
        setProfile(savedProfile);
        setTasks(today.tasks);
        setCompletions(today.completions);
        setScreen('today');
      } else {
        setScreen('profile');
      }
    })().catch(caughtError => setError(caughtError.message));
    return () => { active = false; };
  }, []);

  // Refresh today's pending tasks and all completion history.
  async function refreshToday() {
    const today = await loadToday(database, profile);
    setTasks(today.tasks);
    setCompletions(today.completions);
  }

  // Store a selected bedtime after converting and validating the picker Date.
  function handleBedtimeChange(event, date) {
    if (!date) return;
    setBedtimeDate(date);
    setBedtime(timeFromPicker(date));
  }

  // Store a selected ideal time after converting and validating the picker Date.
  function handleIdealTimeChange(event, date) {
    if (!date) return;
    setIdealTimeDate(date);
    setIdealTime(timeFromPicker(date));
  }

  // Open the profile form with the saved values without changing the database.
  function openEditProfile() {
    setFirstName(profile.firstName);
    setBedtime(profile.bedtime);
    setBedtimeDate(dateFromTime(profile.bedtime));
    setError('');
    setEditProfileMode(true);
    setScreen('profile');
  }

  // Leave profile edit mode without changing the saved profile or database.
  function cancelEditProfile() {
    setError('');
    setEditProfileMode(false);
    setScreen('today');
  }

  // Validate and save the profile before requesting notification permission.
  async function saveUserProfile() {
    try {
      const savedFirstName = validateFirstName(firstName);
      const savedBedtime = validateTime(bedtime);
      if (savedBedtime === null) throw new Error('Bedtime is required');
      await saveProfile(database, savedFirstName, savedBedtime);
      const savedProfile = { firstName: savedFirstName, bedtime: savedBedtime };
      if (!editProfileMode) {
        const permissionGranted = await requestNotificationPermission();
        if (!permissionGranted) setError('Notifications are disabled.');
      }
      setProfile(savedProfile);
      const today = await loadToday(database, savedProfile);
      setTasks(today.tasks);
      setCompletions(today.completions);
      setEditProfileMode(false);
      setScreen('today');
    } catch (caughtError) {
      setError(caughtError.message);
    }
  }

  // Mark the current task complete, record it, cancel its reminders, and reload.
  async function completeCurrent() {
    try {
      const currentTask = orderAcrossDays(tasks, completions)[0];
      const day = getAppDay(profile.bedtime);
      await completeTask(database, currentTask.id, currentTask.name, formatTime(new Date()), day);
      await cancelTaskReminders(database, currentTask.id);
      await refreshToday();
    } catch (caughtError) {
      setError(caughtError.message);
    }
  }

  // Place the current task, then change the database and schedule its new reminders.
  async function saveReschedule() {
    try {
      const currentTask = orderAcrossDays(tasks, completions)[0];
      const appDay = getAppDay(profile.bedtime);
      const fromDay = currentTask.day;
      const todayTasks = tasks.filter(task => task.id !== currentTask.id && task.day === appDay);
      const placement = placeRescheduled({
        task: currentTask,
        note,
        todayTasks,
        bedtime: profile.bedtime,
        now: formatTime(new Date()),
      });
      const toDay = placement.day === 'today' ? appDay : shiftDay(appDay, 1);
      await cancelTaskReminders(database, currentTask.id);
      await rescheduleTask(database, currentTask.id, note, fromDay, toDay, placement.startTime);
      await schedulePendingReminders(
        database,
        [{ ...currentTask, day: toDay, idealTime: placement.startTime }],
        profile.bedtime
      );
      setNote('');
      setError('');
      await refreshToday();
      setScreen('today');
    } catch (caughtError) {
      setError(caughtError.message);
    }
  }

  // Validate and save a new task on today's app day, then schedule its reminders.
  async function saveNewTask() {
    try {
      const name = validateName(taskName);
      const savedIdealTime = validateTime(idealTime);
      const savedLength = length === 'not-sure' ? null : validateLength(length);
      const day = getAppDay(profile.bedtime);
      const id = await addTask(database, {
        name,
        idealTime: savedIdealTime,
        lengthMinutes: savedLength,
        day,
        enteredAt: Date.now(),
      });
      if (savedIdealTime !== null) {
        await schedulePendingReminders(
          database,
          [{ id, name, idealTime: savedIdealTime, lengthMinutes: savedLength, day, status: 'pending' }],
          profile.bedtime
        );
      }
      setTaskName('');
      setIdealTime(null);
      setLength('not-sure');
      setError('');
      await refreshToday();
      setScreen('today');
    } catch (caughtError) {
      setError(caughtError.message);
    }
  }

  // Choose the current task and display the active screen.
  const currentTask = orderAcrossDays(tasks, completions)[0];
  if (screen === 'loading') return <View style={styles.screen}><Text style={styles.text}>Loading...</Text>{error ? <Text style={styles.text}>{error}</Text> : null}</View>;
  if (screen === 'profile') {
    return <ProfileScreen
      {...{ editMode: editProfileMode, firstName, bedtime, bedtimeDate, showBedtimePicker, error, setFirstName }}
      onBedtimeChange={handleBedtimeChange}
      onShowBedtime={() => { setBedtime(timeFromPicker(bedtimeDate)); setShowBedtimePicker(true); }}
      onHideBedtime={() => setShowBedtimePicker(false)}
      onSave={saveUserProfile}
      onCancel={cancelEditProfile}
    />;
  }
  if (screen === 'reschedule') {
    return <RescheduleScreen {...{ note, error, setNote }} onSave={saveReschedule} onCancel={() => setScreen('today')} />;
  }
  if (screen === 'add') {
    return <AddTaskScreen
      {...{ name: taskName, idealTime, idealTimeDate, showIdealTimePicker, length, error, setName: setTaskName, setLength }}
      onIdealTimeChange={handleIdealTimeChange}
      onShowIdealTime={() => { setIdealTime(timeFromPicker(idealTimeDate)); setShowIdealTimePicker(true); }}
      onHideIdealTime={() => setShowIdealTimePicker(false)}
      onClearIdealTime={() => { setIdealTime(null); setShowIdealTimePicker(false); }}
      onSave={saveNewTask}
      onCancel={() => setScreen('today')}
    />;
  }
  return <TodayScreen
    profile={profile}
    day={getAppDay(profile.bedtime)}
    currentTask={currentTask}
    error={error}
    onComplete={completeCurrent}
    onReschedule={() => { setError(''); setNote(''); setScreen('reschedule'); }}
    onAdd={() => { setError(''); setScreen('add'); }}
    onEditProfile={openEditProfile}
  />;
}

// Layout: keep the existing padding and force a readable light appearance.
const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 80, paddingHorizontal: 24, gap: 20, backgroundColor: '#fff' },
  todayScreen: { flex: 1, paddingHorizontal: 24, justifyContent: 'center', backgroundColor: '#fff' },
  text: { color: '#111' },
  greeting: { color: '#111', fontSize: 22, marginBottom: 32 },
  taskCard: { backgroundColor: '#f2f2f4', borderRadius: 14, padding: 20 },
  taskName: { color: '#111', fontSize: 24, fontWeight: 'bold' },
  taskDetails: { marginTop: 8 },
  taskDetail: { color: '#111', fontSize: 16 },
  todayActions: { marginTop: 32, gap: 16 },
  input: { borderWidth: 1, borderColor: '#888', borderRadius: 6, padding: 10, fontSize: 16, color: '#111', backgroundColor: '#fff' },
  actionButton: { borderWidth: 1, borderColor: '#111', borderRadius: 6, padding: 10, backgroundColor: '#fff' },
  actionText: { color: '#111', textAlign: 'center' },
  lengthPicker: { color: '#111', backgroundColor: '#fff' },
  pickerItem: { color: '#111' },
  choice: { borderWidth: 1, borderColor: '#888', borderRadius: 6, padding: 10, backgroundColor: '#fff' },
  choiceSelected: { borderWidth: 1, borderColor: '#111', borderRadius: 6, padding: 10, backgroundColor: '#ddd' },
  choiceText: { color: '#111' },
  choiceSelectedText: { color: '#111', fontWeight: 'bold' },
});
