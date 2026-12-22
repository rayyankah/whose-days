/** Calendar date of a Jira timestamp in the factory's time zone (default Bangladesh, +06:00). */
export function localDate(timestamp, offsetMinutes = 360) {
  const ms = new Date(timestamp).getTime();
  if (Number.isNaN(ms)) throw new Error(`bad timestamp ${timestamp}`);
  return new Date(ms + offsetMinutes * 60000).toISOString().slice(0, 10);
}

/** Today's calendar date at the factory (Bangladesh by default), as YYYY-MM-DD. */
export function factoryToday(offsetMinutes = 360) {
  return localDate(Date.now(), offsetMinutes);
}
