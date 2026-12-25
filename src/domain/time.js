export const MINUTE = 60_000;

const CLOCK = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Bucharest'
});

export const clockTime = (time) => CLOCK.format(time);

export const toMinutes = (milliseconds) => Math.round(milliseconds / MINUTE);

export const minutesUntil = (time, now) => Math.max(0, toMinutes(time - now));
