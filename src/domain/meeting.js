import { metersBetween } from './geo';
import { rides } from './trips';
import { MINUTE } from './time';

const SAME_STOP_METERS = 80;
const BOARDING_BUFFER = 2 * MINUTE;
const MAX_SHARED_RIDES = 6;

const isSameStop = (reached, stop) => {
    if (reached.id === stop.id) return true;
    return metersBetween(reached, stop) <= SAME_STOP_METERS;
};

/** The first stop where a friend can get on the same vehicle, or null. */
export const meetingStop = (sharedRides, reach, now) => {
    for (const ride of sharedRides) {
        const boardingStops = ride.stops.slice(0, -1);
        for (const stop of boardingStops) {
            const reached = reach.filter(candidate => isSameStop(candidate, stop));
            const minutes = Math.min(...reached.map(candidate => candidate.minutes));
            const arrival = now + minutes * MINUTE;
            const isInTime = arrival + BOARDING_BUFFER <= stop.time;
            if (isInTime) return { stop, ride };
        }
    }
    return null;
};

/** The link part after #. It has the vehicles and the destination, never the start place. */
export const toShareHash = (trip, destination) => {
    const params = new URLSearchParams();
    params.set('to', `${destination.lat},${destination.lng}`);
    params.set('name', destination.name);
    for (const ride of rides(trip)) {
        const from = ride.stops[0].id;
        const to = ride.stops.at(-1).id;
        params.append('ride', JSON.stringify([ride.tripId, from, to]));
    }
    return `#${params}`;
};

const readDestination = (params) => {
    const numbers = (params.get('to') ?? '').split(',').map(parseFloat);
    const [lat, lng] = numbers;
    const isValid = numbers.length === 2 && numbers.every(Number.isFinite);
    if (!isValid) return null;
    return {
        lat,
        lng,
        name: params.get('name') || 'Destination'
    };
};

const readRide = (text) => {
    const [tripId, from, to] = JSON.parse(text);
    const isValid = [tripId, from, to].every(value => typeof value === 'string');
    if (!isValid) throw new Error('Not a ride');
    return {
        tripId,
        from,
        to
    };
};

/** Reads a shared link, or returns null when the link is not a valid trip. */
export const fromShareHash = (hash) => {
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const destination = readDestination(params);
    if (!destination) return null;
    try {
        const sharedRides = params.getAll('ride').slice(0, MAX_SHARED_RIDES).map(readRide);
        if (sharedRides.length === 0) return null;
        return {
            destination,
            rides: sharedRides
        };
    } catch {
        return null;
    }
};
