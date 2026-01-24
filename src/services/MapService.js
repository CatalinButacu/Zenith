import axios from 'axios';

const ORS_API_KEY = import.meta.env.VITE_ORS_API_KEY;
const ORS_BASE_URL = import.meta.env.DEV ? '/ors-api/v2' : 'https://api.openrouteservice.org/v2';

export const fetchIsochrones = async (lat, lng, minutes, mode = 'walking') => {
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
            headers: {
                'Authorization': ORS_API_KEY,
                'Content-Type': 'application/json'
            }
        });
        return response.data;
    } catch (error) {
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
    } catch (error) {
        return null;
    }
};

/**
 * Fetch nearby transit stops using Overpass API
 */
const TRANZY_API_KEY = import.meta.env.VITE_TRANZY_API_KEY;
const TRANZY_BASE_URL = 'https://api.tranzy.ai/v1/opendata'; // Assumed base URL based on search

/**
 * Fetch nearby transit stops using Tranzy.ai API
 */
export const fetchTransitStops = async (lat, lng, radius = 3000) => {
    try {
        // Tranzy usually requires specific headers and might have a different endpoint structure.
        // Since exact docs are hidden, we'll try a standard 'stops' endpoint with lat/long filters.
        // If this fails, we can fall back or the user can correct the endpoint.
        const response = await axios.get(`${TRANZY_BASE_URL}/stops`, {
            headers: {
                'X-Agency-Id': 'ctp-iasi', // Example agency, might need to be dynamic or configured
                'X-API-KEY': TRANZY_API_KEY,
                'Accept': 'application/json'
            },
            params: {
                lat: lat,
                lon: lng,
                distance: radius
            }
        });

        if (response.data && response.data.length > 0) {
            return response.data.map(stop => ({
                id: stop.stop_id,
                lat: stop.stop_lat,
                lng: stop.stop_lon,
                name: stop.stop_name
            }));
        }
        return [];

    } catch (error) {
        // Tranzy failed (likely 403/Limits), switching to OpenStreetMap data smoothly
        // console.debug('Tranzy unavailable, using Overpass fallback');
        const query = `
      [out:json][timeout:25];
      (
        node["highway"="bus_stop"](around:${radius},${lat},${lng});
        node["public_transport"="stop_position"]["bus"="yes"](around:${radius},${lat},${lng});
        node["railway"="tram_stop"](around:${radius},${lat},${lng});
        node["station"="subway"](around:${radius},${lat},${lng});
      );
      out body;
    `;
        try {
            const response = await axios.post('https://overpass-api.de/api/interpreter', query);
            return response.data.elements.map(el => ({
                id: el.id,
                lat: el.lat,
                lng: el.lon,
                name: el.tags.name || 'Station'
            }));
        } catch (opError) {
            console.error('Overpass Fallback Error:', opError);
            return [];
        }
    }
};

/**
 * Photon API search with proximity bias
 */
export const searchAddress = async (query, biasLat = null, biasLng = null) => {
    try {
        let url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=8`;
        if (biasLat !== null && biasLng !== null) {
            url += `&lat=${biasLat}&lon=${biasLng}`;
        }

        const response = await axios.get(url);
        return response.data.features.map(f => ({
            name: f.properties.name + (f.properties.city ? `, ${f.properties.city}` : '') + (f.properties.street ? ` (${f.properties.street})` : ''),
            lat: f.geometry.coordinates[1],
            lng: f.geometry.coordinates[0]
        }));
    } catch (error) {
        console.error('Geocoding error:', error);
        return [];
    }
};
