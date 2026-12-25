import { useEffect, useMemo, useRef, useState } from 'react';
import { findPlace } from '../services/MapService';
import { fetchReach, fetchSharedRides, fetchTrips } from '../services/TransitService';
import { exactVehicle, rankTrips } from '../domain/live';
import { fromShareHash, meetingStop } from '../domain/meeting';
import { topTrips } from '../domain/trips';
import { MINUTE } from '../domain/time';
import { useLiveGps } from './useLiveGps';
import { useNow } from './useNow';

const EMPTY_FIELD = { text: '', place: null };
const NO_TRIPS = [];
const SERVICE_ERROR = 'The trip service does not answer. Try again in a minute.';

/** An error with a text that the user can read. */
class UserError extends Error {}

/** The state of the "Go now" tab: places, trips, live vehicles and the meeting with a friend. */
export const useTripPlanner = () => {
    const [shared, setShared] = useState(() => fromShareHash(window.location.hash));
    const [from, setFrom] = useState(EMPTY_FIELD);
    const [to, setTo] = useState(EMPTY_FIELD);
    const [trips, setTrips] = useState(NO_TRIPS);
    const [selectedId, setSelectedId] = useState(null);
    const [meeting, setMeeting] = useState(null);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const search = useRef(null);

    const now = useNow();
    const friendRide = meeting?.ride ?? null;
    const gps = useLiveGps(trips, friendRide);

    const options = useMemo(() => rankTrips(trips, gps, now), [trips, gps, now]);
    const selected = options.find(option => option.trip.id === selectedId) ?? null;
    const friendVehicle = useMemo(() => {
        if (!friendRide) return null;
        if (!gps) return null;
        return exactVehicle(friendRide, gps.vehicles, now);
    }, [friendRide, gps, now]);

    useEffect(() => () => search.current?.abort(), []);

    const clearResult = () => {
        search.current?.abort();
        setTrips(NO_TRIPS);
        setSelectedId(null);
        setMeeting(null);
        setError(null);
        setBusy(false);
    };

    const showTrips = (found) => {
        setTrips(found);
        setSelectedId(found[0]?.id ?? null);
    };

    const editField = (setField) => (text) => {
        clearResult();
        setField({ text, place: null });
    };

    const pickPlace = (setField) => ({ name, lat, lng }) => {
        clearResult();
        setField({
            text: name,
            place: { lat, lng }
        });
    };

    /** The position of a field. It searches the text when no suggestion was picked. */
    const positionOf = async (field, setField) => {
        if (field.place) return field.place;
        const { place, error: notFound } = await findPlace(field.text);
        if (!place) throw new UserError(notFound);
        const position = { lat: place.lat, lng: place.lng };
        setField({
            text: place.name,
            place: position
        });
        return position;
    };

    /** Runs a search and then shows its result. A newer search cancels it. */
    const runSearch = async (work) => {
        clearResult();
        const request = new AbortController();
        const { signal } = request;
        search.current = request;
        setBusy(true);
        try {
            const showResult = await work(signal);
            if (signal.aborted) return;
            showResult();
        } catch (searchError) {
            if (signal.aborted) return;
            console.error('Trip error:', searchError.message);
            const isForUser = searchError instanceof UserError;
            setError(isForUser ? searchError.message : SERVICE_ERROR);
        }
        setBusy(false);
    };

    const bestTrips = async (request) => {
        const found = topTrips(await fetchTrips(request));
        if (found.length === 0) throw new UserError('No trip was found between these places.');
        return found;
    };

    const findTrips = () => runSearch(async (signal) => {
        const start = await positionOf(from, setFrom);
        const end = await positionOf(to, setTo);
        const found = await bestTrips({
            from: start,
            to: end,
            time: Date.now(),
            signal
        });
        return () => showTrips(found);
    });

    /** Trips to the destination, for a friend who cannot reach the vehicle in time. */
    const tripsToDestination = async (start, time, signal) => {
        const found = await bestTrips({
            from: start,
            to: shared.destination,
            time,
            signal
        });
        return () => {
            showTrips(found);
            setError(`You cannot reach your friend's bus in time. These trips go to ${shared.destination.name}.`);
        };
    };

    /** Trips that reach the meeting stop before the vehicle does. */
    const tripsToMeeting = async (start, stop, time, signal) => {
        const found = await fetchTrips({
            from: start,
            to: stop,
            time: stop.time - MINUTE,
            arriveBy: true,
            signal
        });
        const possible = found
            .filter(trip => trip.start >= time - MINUTE)
            .filter(trip => trip.end < stop.time);
        return topTrips(possible);
    };

    const findMeeting = () => runSearch(async (signal) => {
        const start = await positionOf(from, setFrom);
        const time = Date.now();
        const sharedRides = await fetchSharedRides(shared.rides, signal);
        const reach = await fetchReach(start, time, signal);
        const place = meetingStop(sharedRides, reach, time);
        if (!place) return tripsToDestination(start, time, signal);

        const found = await tripsToMeeting(start, place.stop, time, signal);
        return () => {
            showTrips(found);
            setMeeting({
                ...place,
                rides: sharedRides
            });
        };
    });

    const leaveShared = () => {
        clearResult();
        setShared(null);
        const { pathname, search: query } = window.location;
        window.history.replaceState(null, '', pathname + query);
    };

    const locate = () => {
        if (!navigator.geolocation) {
            setError('This browser does not give a location.');
            return;
        }
        const onFound = ({ coords }) => pickPlace(setFrom)({
            name: 'My location',
            lat: coords.latitude,
            lng: coords.longitude
        });
        const onFailed = () => setError('The location is not available. Write an address.');
        navigator.geolocation.getCurrentPosition(onFound, onFailed);
    };

    return {
        shared,
        from,
        to,
        options,
        selected,
        meeting,
        friendVehicle,
        error,
        busy,
        now,
        editFrom: editField(setFrom),
        editTo: editField(setTo),
        pickFrom: pickPlace(setFrom),
        pickTo: pickPlace(setTo),
        select: setSelectedId,
        findTrips,
        findMeeting,
        leaveShared,
        locate
    };
};
