import axios from 'axios';
import { cutRide, toLeg, toTrip } from '../domain/trips';

const TRANSITOUS = 'https://api.transitous.org/api';
const BUCHAREST_GPS = 'https://maps.mo-bi.ro/api/busData';
const MAX_REACH_MINUTES = 60;
const TIMEOUT = 20_000;

const toText = ({ lat, lng }) => `${lat},${lng}`;

const get = async (path, params, signal) => {
    const response = await axios.get(`${TRANSITOUS}/${path}`, {
        params,
        signal,
        timeout: TIMEOUT
    });
    return response.data;
};

/** Trips between two places. With `arriveBy`, `time` is the latest arrival. Throws when the service fails. */
export const fetchTrips = async ({ from, to, time, arriveBy = false, signal }) => {
    const params = {
        fromPlace: toText(from),
        toPlace: toText(to),
        time: new Date(time).toISOString(),
        arriveBy
    };
    const data = await get('v5/plan', params, signal);
    const walks = data.direct ?? [];
    const itineraries = [...walks, ...data.itineraries];
    return itineraries.map(toTrip);
};

/** A full ride with all its stops. */
export const fetchFullRide = async (tripId, signal) => {
    const data = await get('v5/trip', { tripId }, signal);
    return toLeg(data.legs[0]);
};

/** The rides of a shared link. Throws when a ride is no longer in the timetable. */
export const fetchSharedRides = async (sharedRides, signal) => {
    const found = [];
    // One after another, because the service limits many requests at once.
    for (const { tripId, from, to } of sharedRides) {
        const fullRide = await fetchFullRide(tripId, signal);
        const ride = cutRide(fullRide, from, to);
        if (!ride) throw new Error('A stop of the shared trip was not found');
        found.push(ride);
    }
    return found;
};

const toReachedStop = ({ place, duration }) => ({
    id: place.stopId,
    lat: place.lat,
    lng: place.lon,
    minutes: duration
});

/** All stops that a person reaches from a place, with the minutes, in one request. */
export const fetchReach = async (from, time, signal) => {
    const params = {
        one: toText(from),
        maxTravelTime: MAX_REACH_MINUTES,
        time: new Date(time).toISOString()
    };
    const data = await get('v1/one-to-all', params, signal);
    return data.all.map(toReachedStop);
};

const toVehicle = ({ vehicle }) => ({
    id: vehicle.vehicle.id,
    routeId: String(vehicle.trip.routeId),
    directionId: String(vehicle.trip.directionId),
    startTime: vehicle.trip.startTime,
    lat: vehicle.position.latitude,
    lng: vehicle.position.longitude,
    time: vehicle.timestamp * 1000
});

/** The last known position of each public transport vehicle in Bucharest. */
export const fetchBucharestVehicles = async (signal) => {
    const response = await axios.get(BUCHAREST_GPS, {
        signal,
        timeout: TIMEOUT
    });
    const onRoute = response.data.filter(({ vehicle }) => vehicle.trip?.routeId);
    return onRoute.map(toVehicle);
};
