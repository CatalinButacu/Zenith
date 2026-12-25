import { describe, expect, test } from 'vitest';
import { decodePolyline } from './geo';
import { comingVehicles, exactVehicle, liveArrival, rankTrips } from './live';
import { fromShareHash, meetingStop, toShareHash } from './meeting';
import { cutRide, topTrips } from './trips';

const MIN = 60_000;
const stop = (id, lng, minute) => ({
    id,
    name: id,
    lat: 44.4,
    lng,
    time: minute * MIN
});
const allStops = [
    stop('A', 26.00, 0),
    stop('B', 26.01, 5),
    stop('C', 26.02, 10),
    stop('D', 26.03, 15)
];
const ride = (from, to, extra) => ({
    mode: 'BUS',
    line: '137',
    routeId: 'ro-Bucuresti-Ilfov_245',
    directionId: '1',
    tripId: 'T1',
    stops: allStops.slice(from, to + 1),
    start: allStops[from].time,
    end: allStops[to].time,
    path: [],
    ...extra
});
const walk = (start, end) => ({
    mode: 'WALK',
    start: start * MIN,
    end: end * MIN
});
const trip = (line, start, end) => ({
    start: start * MIN,
    end: end * MIN,
    legs: [ride(0, 1, { line })]
});
const bus = (lng, extra) => ({
    id: `${lng}`,
    routeId: '245',
    directionId: '1',
    lat: 44.4,
    lng,
    time: 0,
    ...extra
});

test('reads the documented polyline example', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5)).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
});

describe('topTrips', () => {
    test('gives the 3 earliest arrivals with different lines', () => {
        const top = topTrips([trip('4', 0, 40), trip('1', 5, 30), trip('1', 0, 20), trip('2', 0, 25), trip('3', 0, 35)]);
        expect(top.map(t => t.legs[0].line)).toEqual(['1', '2', '3']);
    });
    test('tells the arrival when the first vehicle is missed', () => {
        expect(topTrips([trip('1', 0, 20), trip('1', 10, 30), trip('1', 20, 40)])[0].nextEnd).toBe(30 * MIN);
    });
});

describe('comingVehicles', () => {
    test('keeps only buses of the line and direction that did not pass the stop', () => {
        const fleet = [
            bus(26.005),
            bus(26.025),
            bus(26.004, { directionId: '0' }),
            bus(26.003, { routeId: '9' })
        ];
        expect(comingVehicles(ride(2, 3), allStops, fleet, 0).map(v => v.id)).toEqual(['26.005']);
    });
    test('estimates when the bus is at the stop from the time it still needs', () => {
        expect(comingVehicles(ride(2, 3), allStops, [bus(26.005)], 0)[0].boardTime / MIN).toBeCloseTo(7.5, 1);
    });
    test('ignores an old position and a bus far from the route', () => {
        const oldPosition = bus(26.005, { time: -4 * MIN });
        const farAway = bus(26.005, { lat: 44.41 });
        expect(comingVehicles(ride(2, 3), allStops, [oldPosition, farAway], 0)).toEqual([]);
    });
});

describe('liveArrival', () => {
    const planned = {
        legs: [walk(6, 10), ride(2, 3), walk(15, 17)]
    };
    test('uses the first bus that the person can catch', () => {
        const early = { id: 'early', boardTime: 3 * MIN };
        const next = { id: 'next', boardTime: 12 * MIN };
        const live = liveArrival(planned, [[early, next]], 0);
        expect(live.vehicles.map(v => v.id)).toEqual(['next']);
        expect(live.end).toBe(19 * MIN);
    });
    test('uses the timetable without GPS', () => {
        expect(liveArrival(planned, [[]], 0)).toEqual({ end: 17 * MIN, vehicles: [], missed: null });
    });
    test('names the connection that a late bus loses', () => {
        const change = {
            legs: [ride(0, 1), ride(1, 2, { line: 'M2' })]
        };
        const late = { id: 'late', boardTime: 6 * MIN };
        expect(liveArrival(change, [[late], []], 0).missed).toBe('M2');
    });
});

test('rankTrips puts a trip with a late bus after a faster one', () => {
    const late = {
        id: 'late',
        end: 15 * MIN,
        legs: [ride(2, 3, { tripId: 'LATE' })]
    };
    const other = {
        id: 'other',
        end: 18 * MIN,
        legs: [ride(0, 3, { routeId: 'other city', end: 18 * MIN })]
    };
    // The bus is at A at minute 6, so it is at C at minute 16 and at D at minute 21.
    const gps = {
        vehicles: [bus(26.00, { time: 6 * MIN })],
        stopsByTrip: { LATE: allStops }
    };
    const ids = (options) => options.map(option => option.trip.id);
    expect(ids(rankTrips([late, other], null, 6 * MIN))).toEqual(['late', 'other']);
    expect(ids(rankTrips([late, other], gps, 6 * MIN))).toEqual(['other', 'late']);
});

describe('meetingStop', () => {
    const reach = (id, lng, minutes) => ({
        id,
        lat: 44.4,
        lng,
        minutes
    });
    test('takes the first stop that the friend reaches 2 minutes before the bus', () => {
        const reached = [reach('A', 26, 1), reach('B', 26.01, 4), reach('C', 26.02, 8)];
        const found = meetingStop([ride(0, 3)], reached, 0);
        expect(found.stop.id).toBe('C');
    });
    test('accepts another platform of the same stop', () => {
        expect(meetingStop([ride(0, 3)], [reach('other side', 26.0205, 5)], 0).stop.id).toBe('C');
    });
    test('does not offer the stop where the ride ends', () => {
        expect(meetingStop([ride(0, 3)], [reach('D', 26.03, 1)], 0)).toBeNull();
    });
});

describe('share link', () => {
    const destination = { lat: 44.41, lng: 26.09, name: 'Piața Unirii & co' };
    test('comes back the same, without the start place', () => {
        const firstWalk = {
            ...walk(0, 1),
            stops: [stop('HOME', 1, 0)]
        };
        const hash = toShareHash({ legs: [firstWalk, ride(1, 3)] }, destination);
        expect(hash).not.toContain('HOME');
        const rides = [{ tripId: 'T1', from: 'B', to: 'D' }];
        expect(fromShareHash(hash)).toEqual({ destination, rides });
    });
    test.each(['', '#', '#to=1,2', '#to=a,b&ride=["x","y","z"]', '#to=1,2&ride={', '#to=1,2&ride=[1]'])('ignores a bad link %s', (hash) => {
        expect(fromShareHash(hash)).toBeNull();
    });
});

test('cutRide keeps only the stops between two stops', () => {
    const leg = ride(0, 3, { path: allStops.map(s => [s.lat, s.lng]) });
    const cut = cutRide(leg, 'B', 'C');
    expect(cut.stops.map(s => s.id)).toEqual(['B', 'C']);
    expect(cut.path).toHaveLength(2);
    expect(cutRide(leg, 'C', 'B')).toBeNull();
});

test('exactVehicle finds only the bus that started this trip', () => {
    const shared = ride(0, 3, { tripId: '20261225_10:53_ro-Bucuresti-Ilfov_TRIP' });
    const fleet = [bus(26.001, { startTime: '10:42:00' }), bus(26.002, { startTime: '10:53:00' })];
    expect(exactVehicle(shared, fleet, 0).id).toBe('26.002');
    expect(exactVehicle(shared, fleet.slice(0, 1), 0)).toBeNull();
});
