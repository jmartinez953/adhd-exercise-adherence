// Return null for a blank optional time, or a trimmed valid HH:MM value.
export function validateTime(value) {
  const time = String(value ?? '').trim();
  if (time === '') return null;
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error('Time must be HH:MM from 00:00 to 23:59');
  }
  return time;
}

// Return null for a blank optional length, or a valid whole number of minutes.
export function validateLength(value) {
  const length = String(value ?? '').trim();
  if (length === '') return null;
  if (!/^\d+$/.test(length) || Number(length) < 1 || Number(length) > 1440) {
    throw new Error('Length must be a whole number from 1 to 1440 minutes');
  }
  return Number(length);
}

// Return a trimmed required name with the shared 50-character limit.
export function validateName(value, label = 'Name') {
  const name = String(value ?? '').trim();
  if (name === '' || name.length > 50) {
    throw new Error(`${label} must be 1 to 50 characters`);
  }
  return name;
}

// Validate a profile first name using the name rules and a clear field label.
export function validateFirstName(value) {
  return validateName(value, 'First name');
}
