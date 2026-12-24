import axios from 'axios';
import { parsePlaceInput } from '../domain/placeInput';

const ORS_API_KEY = import.meta.env.VITE_ORS_API_KEY;
const ORS_BASE_URL = 'https://api.heigit.org/openrouteservice/v2';

// Transit has no timetable: it is the car time plus a fixed time to walk and wait.
const TRANSIT_OVERHEAD_MINUTES = 8;
const PROFILES = { walking: 'foot-walking', cycling: 'cycling-regular', transit: 'driving-car' };

const postToOrs = (path, body, signal) => axios.post(`${ORS_BASE_URL}/${path}`, body, {
    signal,
    headers: {
        'Authorization': ORS_API_KEY,
        'Content-Type': 'application/json'
    }
});

export const fetchIsochrones = async (lat, lng, minutes, mode = 'walking', signal) => {
    try {
        // Safety: Transit overhead shouldn't reduce time below 5 mins
        const effectiveMinutes = mode === 'transit' ? Math.max(5, minutes - TRANSIT_OVERHEAD_MINUTES) : minutes;

        const ranges = [
            Math.floor((effectiveMinutes * 60) / 3),
            Math.floor(((effectiveMinutes * 60) / 3) * 2),
            effectiveMinutes * 60
        ];

        const response = await postToOrs(`isochrones/${PROFILES[mode]}`, {
            locations: [[lng, lat]],
            range: ranges,
            range_type: 'time',
            smoothing: 0.2,
            location_type: 'start',
            attributes: ['area', 'reachfactor']
        }, signal);
        return response.data;
    } catch (error) {
        if (signal?.aborted) return null;
        console.error('ORS Error:', error.response?.data || error.message);
        return null;
    }
};

/**
 * Minutes between every goal and every house, in one request.
 * Returns minutes[goalIndex][houseIndex], null for no route, or null when the service fails.
 * The direction is goal to house, the same as in the zones, so both agree.
 */
export const fetchTravelMinutes = async (goals, houses, mode, signal) => {
    try {
        const response = await postToOrs(`matrix/${PROFILES[mode]}`, {
            locations: [...goals, ...houses].map(({ lat, lng }) => [lng, lat]),
            sources: goals.map((_, i) => i),
            destinations: houses.map((_, i) => goals.length + i),
            metrics: ['duration']
        }, signal);
        const overhead = mode === 'transit' ? TRANSIT_OVERHEAD_MINUTES : 0;
        return response.data.durations.map(row =>
            row.map(seconds => seconds === null ? null : Math.round(seconds / 60) + overhead));
    } catch (error) {
        if (!signal?.aborted) console.error('ORS Error:', error.response?.data || error.message);
        return null;
    }
};

/**
 * Fetch the transit stops around each position from OpenStreetMap.
 * This works in every city. Returns [] when the service fails.
 */
export const fetchTransitStops = async (positions, radius, signal) => {
    const filters = [
        '["highway"="bus_stop"]',
        '["public_transport"="stop_position"]["bus"="yes"]',
        '["railway"="tram_stop"]',
        '["station"="subway"]'
    ];
    const nodes = positions.flatMap(({ lat, lng }) =>
        filters.map(filter => `node${filter}(around:${radius},${lat},${lng});`));
    const query = `[out:json][timeout:25];(${nodes.join('')});out body;`;
    try {
        const response = await axios.post('https://overpass-api.de/api/interpreter', query, { signal });
        return response.data.elements.map(el => ({
            id: el.id,
            lat: el.lat,
            lng: el.lon,
            name: el.tags?.name || 'Station'
        }));
    } catch (error) {
        if (!signal?.aborted) console.error('Overpass Error:', error.message);
        return [];
    }
};

/** A street address has no name in Photon, so build one from its parts. */
const placeName = ({ name, street, housenumber, city }) => {
    const address = [street, housenumber].filter(Boolean).join(' ');
    const title = [name || address, city].filter(Boolean).join(', ');
    return name && address ? `${title} (${address})` : title;
};

/**
 * Photon API search with proximity bias. Throws when the service fails.
 */
export const searchAddress = async (query, bias, signal) => {
    let url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=8`;
    if (bias) url += `&lat=${bias.lat}&lon=${bias.lng}`;

    const response = await axios.get(url, { signal });
    return response.data.features.map(f => ({
        name: placeName(f.properties),
        lat: f.geometry.coordinates[1],
        lng: f.geometry.coordinates[0]
    }));
};

/** Places to offer while the user types. A failure gives no suggestions. */
export const suggestPlaces = async (text, bias, signal) => {
    const { query } = parsePlaceInput(text);
    if (!query || query.length < 3) return [];
    try {
        const places = await searchAddress(query, bias, signal);
        // One place can come back as a square, a stop and a station. Within about 1 km, keep the first.
        const key = (p) => `${p.name}|${p.lat.toFixed(2)}|${p.lng.toFixed(2)}`;
        return places.filter((p, i) => places.findIndex(q => key(q) === key(p)) === i).slice(0, 5);
    } catch {
        return [];
    }
};

/** Turns an address, coordinates or a Google Maps link into { place } or { error }. */
export const findPlace = async (input, bias) => {
    const { position, name, query, error } = parsePlaceInput(input);
    if (error) return { error };
    if (position) return { place: { ...position, name } };
    try {
        const [place] = await searchAddress(query, bias);
        return place ? { place } : { error: `"${query}" was not found. Try a more exact address.` };
    } catch (searchError) {
        console.error('Geocoding error:', searchError.message);
        return { error: 'The address search does not answer. Try again later.' };
    }
};
