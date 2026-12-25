import { useEffect, useState } from 'react';
import { fetchBucharestVehicles, fetchFullRide } from '../services/TransitService';
import { hasLiveGps } from '../domain/live';
import { rides } from '../domain/trips';

const GPS_PAUSE = 30_000;

const liveTripIds = (trips) => {
    const liveRides = trips.flatMap(rides).filter(hasLiveGps);
    const ids = liveRides.map(ride => ride.tripId);
    return [...new Set(ids)];
};

/** The Bucharest vehicles for these trips and the friend's ride, or null when they need none. */
export const useLiveGps = (trips, friendRide) => {
    const [gps, setGps] = useState(null);

    useEffect(() => {
        const tripIds = liveTripIds(trips);
        const friendHasGps = friendRide ? hasLiveGps(friendRide) : false;
        const isNeeded = tripIds.length > 0 || friendHasGps;
        if (!isNeeded) return;

        const request = new AbortController();
        const { signal } = request;
        const stopsByTrip = {};

        const loadStops = async () => {
            // One after another, because the service limits many requests at once.
            for (const id of tripIds) {
                if (stopsByTrip[id]) continue;
                const ride = await fetchFullRide(id, signal);
                stopsByTrip[id] = ride.stops;
            }
        };
        const load = async () => {
            if (document.hidden) return;
            try {
                await loadStops();
                const vehicles = await fetchBucharestVehicles(signal);
                if (signal.aborted) return;
                setGps({
                    trips,
                    vehicles,
                    stopsByTrip
                });
            } catch (error) {
                if (signal.aborted) return;
                // Without GPS the timetable is still shown.
                console.error('GPS error:', error.message);
                setGps(null);
            }
        };

        load();
        const timer = setInterval(load, GPS_PAUSE);
        return () => {
            clearInterval(timer);
            request.abort();
        };
    }, [trips, friendRide]);

    // Vehicles of an older search are never shown.
    return gps?.trips === trips ? gps : null;
};
