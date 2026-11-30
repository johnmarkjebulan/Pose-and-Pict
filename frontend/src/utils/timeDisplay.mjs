// Display only. Keep the original HH:mm value for requests, sorting and form values.
export function formatTime12(value) {
  if (value == null || value === '') return '';
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(String(value));
  if (!match) return String(value);
  const hour = Number(match[1]);
  return (hour % 12 || 12) + ':' + match[2] + (hour < 12 ? ' AM' : ' PM');
}
