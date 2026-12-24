import axios from 'axios';
import { parsePlaceInput } from '../domain/placeInput';

const ORS_API_KEY = import.meta.env.VITE_ORS_API_KEY;
const ORS_BASE_URL = import.meta.env.DEV ? '/ors-api/v2' : 'https://api.openrouteservice.org/v2';

export const fetchIsochrones = async (lat, lng, minutes, mode = 'walking', signal) => {
    try {
        const isTransit = mode === 'bus' || mode === 'transit';
        const profile = isTransit ? 'driving-car' : (mode === 'cycling' ? 'cycling-regular' : 'foot-walking');

        // Safety: Transit overhead shouldn't reduce time below 5 mins
        const effectiveMinutes = isTransit ? Math.max(5, minutes - 8) : minutes;

        const ranges = [
            Math.floor((effectiveMinutes * 60) / 3),
            Math.floor(((effectiveMinutes * 60) / 3) * 2),
            effectiveMinutes * 60
        ];

        const response = await axios.post(`${ORS_BASE_URL}/isochrones/${profile}`, {
            locations: [[lng, lat]],
            range: ranges,
            range_type: 'time',
            smoothing: 0.2,
            location_type: 'start',
            attributes: ['area', 'reachfactor']
        }, {
            signal,
            headers: {
                'Authorization': ORS_API_KEY,
                'Content-Type': 'application/json'
            }
        });
        return response.data;
    } catch (error) {
        if (signal?.aborted) return null;
        console.error('ORS Error:', error.response?.data || error.message);
        return null;
    }
};

export const fetchRouteTime = async (start, end, mode = 'walking') => {
    try {
        const profile = (mode === 'bus' || mode === 'transit') ? 'driving-car' : (mode === 'cycling' ? 'cycling-regular' : 'foot-walking');
        const response = await axios.post(`${ORS_BASE_URL}/directions/${profile}`, {
            coordinates: [[start.lng, start.lat], [end.lng, end.lat]]
        }, {
            headers: {
                'Authorization': ORS_API_KEY,
                'Content-Type': 'application/json'
            }
        });
        return Math.round(response.data.routes[0].summary.duration / 60);
    } catch {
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
export const searchAddress = async (query, bias) => {
    let url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=8`;
    if (bias) url += `&lat=${bias.lat}&lon=${bias.lng}`;

    const response = await axios.get(url);
    return response.data.features.map(f => ({
        name: placeName(f.properties),
        lat: f.geometry.coordinates[1],
        lng: f.geometry.coordinates[0]
    }));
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
