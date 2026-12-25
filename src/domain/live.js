import { metersBetween, shareOfWay } from './geo';
import { isWalk, rides } from './trips';
import { MINUTE } from './time';

const BUCHAREST_PREFIX = 'ro-Bucuresti-Ilfov_';
const FRESH_GPS_TIME = 3 * MINUTE;
const MAX_METERS_FROM_ROUTE = 300;

/** Only Bucharest has open GPS data that matches the route numbers of the planner. */
export const hasLiveGps = (ride) => {
    const routeId = ride.routeId ?? '';
    return routeId.startsWith(BUCHAREST_PREFIX);
};

/** Fresh vehicles of the same line and direction. */
const vehiclesOfLine = (ride, vehicles, now) => {
    const routeId = ride.routeId.slice(BUCHAREST_PREFIX.length);
    const directionId = String(ride.directionId);
    return vehicles
        .filter(vehicle => vehicle.routeId === routeId)
        .filter(vehicle => vehicle.directionId === directionId)
        .filter(vehicle => now - vehicle.time <= FRESH_GPS_TIME);
};

/** The timetable time at a position on the route, or null when it is not near the route. */
const timetableTimeAt = (position, stops) => {
    let nearestMeters = Infinity;
    let nearestTime = null;
    for (let i = 1; i < stops.length; i++) {
        const a = stops[i - 1];
        const b = stops[i];
        const share = shareOfWay(position, a, b);
        const onRoute = {
            lat: a.lat + share * (b.lat - a.lat),
            lng: a.lng + share * (b.lng - a.lng)
        };
        const meters = metersBetween(position, onRoute);
        if (meters < nearestMeters) {
            nearestMeters = meters;
            nearestTime = a.time + share * (b.time - a.time);
        }
    }
    return nearestMeters <= MAX_METERS_FROM_ROUTE ? nearestTime : null;
};

/** When the vehicle is at the boarding stop, or null when it passed or is not on the route. */
const boardingTime = (vehicle, boardStop, allStops, now) => {
    const routeTime = timetableTimeAt(vehicle, allStops);
    if (routeTime === null) return null;
    const timeLeft = boardStop.time - routeTime;
    if (timeLeft < 0) return null;
    return Math.max(now, vehicle.time + timeLeft);
};

/**
 * The vehicles that still come to the boarding stop, first one first.
 * `allStops` are all stops of the trip, also those before the boarding stop.
 */
export const comingVehicles = (ride, allStops, vehicles, now) => {
    const boardStop = allStops.find(stop => stop.id === ride.stops[0].id);
    if (!boardStop) return [];
    const candidates = vehiclesOfLine(ride, vehicles, now).map(vehicle => ({
        ...vehicle,
        line: ride.line,
        boardTime: boardingTime(vehicle, boardStop, allStops, now)
    }));
    return candidates
        .filter(vehicle => vehicle.boardTime !== null)
        .sort((a, b) => a.boardTime - b.boardTime);
};

/** The vehicle that runs exactly this trip, or null. A trip id starts with its date and start time. */
export const exactVehicle = (ride, vehicles, now) => {
    if (!hasLiveGps(ride)) return null;
    const startTime = `${ride.tripId.split('_')[1]}:00`;
    const candidates = vehiclesOfLine(ride, vehicles, now);
    return candidates.find(vehicle => vehicle.startTime === startTime) ?? null;
};

/**
 * The arrival with live vehicles. Rides without a vehicle use the timetable.
 * `comingByRide[i]` belongs to ride i. `missed` is the line of a lost connection.
 */
export const liveArrival = (trip, comingByRide, now) => {
    const vehicles = [];
    let missed = null;
    let clock = now;
    let rideIndex = 0;
    for (const leg of trip.legs) {
        const duration = leg.end - leg.start;
        if (isWalk(leg)) {
            clock += duration;
            continue;
        }
        const coming = comingByRide[rideIndex];
        const readyAt = clock;
        const vehicle = coming.find(candidate => candidate.boardTime >= readyAt);
        rideIndex++;
        if (vehicle) {
            vehicles.push(vehicle);
            clock = vehicle.boardTime + duration;
            continue;
        }
        const isTooLate = readyAt > leg.start + MINUTE;
        if (isTooLate) missed ??= leg.line;
        clock = Math.max(readyAt, leg.start) + duration;
    }
    return {
        end: clock,
        vehicles,
        missed
    };
};

const withLiveArrival = (trip, gps, now) => {
    const timetable = {
        trip,
        live: null,
        end: trip.end
    };
    if (!gps) return timetable;
    const comingByRide = rides(trip).map(ride => {
        const allStops = gps.stopsByTrip[ride.tripId] ?? [];
        return comingVehicles(ride, allStops, gps.vehicles, now);
    });
    const live = liveArrival(trip, comingByRide, now);
    if (live.vehicles.length === 0) return timetable;
    return {
        trip,
        live,
        end: live.end
    };
};

/** The options with their live arrival, first arrival first. */
export const rankTrips = (trips, gps, now) => {
    const options = trips.map(trip => withLiveArrival(trip, gps, now));
    return options.sort((a, b) => a.end - b.end);
};
