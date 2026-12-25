import { decodePolyline, metersBetween, pathMeters, toPoint } from './geo';
import { toMinutes } from './time';

const toStop = (place) => ({
    id: place.stopId,
    name: place.name,
    lat: place.lat,
    lng: place.lon,
    time: Date.parse(place.departure ?? place.arrival)
});

export const toLeg = (leg) => {
    const { points, precision } = leg.legGeometry;
    const path = decodePolyline(points, precision);
    const middleStops = leg.intermediateStops ?? [];
    const places = [leg.from, ...middleStops, leg.to];
    return {
        mode: leg.mode,
        line: leg.routeShortName,
        headsign: leg.headsign,
        tripId: leg.tripId,
        routeId: leg.routeId,
        directionId: leg.directionId,
        start: Date.parse(leg.startTime),
        end: Date.parse(leg.endTime),
        path,
        meters: pathMeters(path),
        stops: places.map(toStop)
    };
};

export const isWalk = (leg) => leg.mode === 'WALK';

export const rides = (trip) => trip.legs.filter(leg => !isWalk(leg));

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

export const toTrip = (itinerary) => {
    const legs = itinerary.legs.map(toLeg);
    const walks = legs.filter(isWalk);
    const walkTime = sum(walks.map(leg => leg.end - leg.start));
    return {
        legs,
        start: Date.parse(itinerary.startTime),
        end: Date.parse(itinerary.endTime),
        meters: sum(legs.map(leg => leg.meters)),
        walkMinutes: toMinutes(walkTime)
    };
};

/** The lines of a trip as text. Two trips with the same text are the same option. */
const linesOf = (trip) => {
    const lines = rides(trip).map(ride => `${ride.mode} ${ride.line}`);
    return lines.join(' > ') || 'WALK';
};

const byArrival = (a, b) => {
    const difference = a.end - b.end;
    return difference || b.start - a.start;
};

/** The arrival with the next departure of the same lines, or null. */
const nextArrival = (trip, sameLines) => {
    if (rides(trip).length === 0) return null;
    const later = sameLines.find(other => other.start > trip.start);
    return later?.end ?? null;
};

/** The trips that arrive first, each with different lines. `nextEnd` is the arrival if you miss it. */
export const topTrips = (trips, count = 3) => {
    const sorted = [...trips].sort(byArrival);
    const groups = new Map();
    for (const trip of sorted) {
        const id = linesOf(trip);
        const group = groups.get(id) ?? [];
        group.push(trip);
        groups.set(id, group);
    }
    const options = [...groups].map(([id, group]) => ({
        ...group[0],
        id,
        nextEnd: nextArrival(group[0], group)
    }));
    return options.slice(0, count);
};

const nearestIndex = (path, stop) => {
    const distances = path.map(pair => metersBetween(toPoint(pair), stop));
    return distances.indexOf(Math.min(...distances));
};

const cutPath = (path, stops) => {
    const first = nearestIndex(path, stops[0]);
    const last = nearestIndex(path, stops.at(-1));
    if (first < last) return path.slice(first, last + 1);
    return stops.map(stop => [stop.lat, stop.lng]);
};

/** Keeps the part of a full ride between two stops, or null when a stop is missing. */
export const cutRide = (ride, from, to) => {
    const first = ride.stops.findIndex(stop => stop.id === from);
    if (first < 0) return null;
    const rest = ride.stops.slice(first);
    const last = rest.findIndex(stop => stop.id === to);
    if (last < 1) return null;
    const stops = rest.slice(0, last + 1);
    const path = cutPath(ride.path, stops);
    return {
        ...ride,
        stops,
        path,
        meters: pathMeters(path),
        start: stops[0].time,
        end: stops.at(-1).time
    };
};
