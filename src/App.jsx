import React, { useState, useEffect, useMemo } from 'react';
import Sidebar from './components/Sidebar';
import Map from './components/Map';
import IsochroneOverlay from './components/IsochroneOverlay';
import ApartmentLayer from './components/ApartmentLayer';
import { fetchIsochrones, fetchTravelMinutes, fetchTransitStops, findPlace, suggestPlaces } from './services/MapService';
import TripPanel from './components/TripPanel';
import TripLayer from './components/TripLayer';
import { useTripPlanner } from './hooks/useTripPlanner';
import { activeGoals, withEmptySlot } from './domain/commute';
import './App.css';

const DEFAULT_LOCATION = { lat: 44.4268, lng: 26.1025 }; // Bucharest center

// Calibrated Urban Speeds (m/s)
const PROXY_SPEEDS = {
    walking: 1.1,  // ~4 km/h
    cycling: 3.5,  // ~12.6 km/h
    transit: 5.5   // ~20 km/h (pure bus movement between stops)
};

// Transit Overhead (Minutes) 
const TRANSIT_WAIT_TIME = 5;

function App() {
    const [residents, setResidents] = useState([
        { id: 1, name: 'Goal 1', location: DEFAULT_LOCATION, geoJson: null, color: 'var(--zone-1)', addressInput: '', isPlaceholder: false }
    ]);
    const [customListings, setCustomListings] = useState([]);
    const [stations, setStations] = useState([]);
    const [maxMinutes, setMaxMinutes] = useState(30);
    const [mode, setMode] = useState('walking');
    const [loading, setLoading] = useState(false);
    const [hoverData, setHoverData] = useState(null);

    const planner = useTripPlanner();
    const [tab, setTab] = useState(planner.shared ? 'trip' : 'homes');
    const showHomes = tab === 'homes';

    const goals = useMemo(() => activeGoals(residents), [residents]);
    // Changes only when a goal is added, removed or moved.
    const goalsKey = JSON.stringify(goals.map(r => ({ id: r.id, ...r.location })));

    // Load the stops around each goal, only when they are needed
    useEffect(() => {
        if (!showHomes || mode !== 'transit') return;
        const request = new AbortController();
        const timer = setTimeout(async () => {
            const stops = await fetchTransitStops(JSON.parse(goalsKey), 5000, request.signal);
            if (!request.signal.aborted) setStations(stops);
        }, 1000);
        return () => {
            clearTimeout(timer);
            request.abort();
        };
    }, [showHomes, mode, goalsKey]);

    // Helper: Haversine distance
    const getDist = (p1, p2) => {
        const degToRad = (deg) => deg * (Math.PI / 180);
        const R = 6371000;
        const dLat = degToRad(p2.lat - p1.lat);
        const dLon = degToRad(p2.lng - p1.lng);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(degToRad(p1.lat)) * Math.cos(degToRad(p2.lat)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };

    const [zoneError, setZoneError] = useState(null);
    const [searchError, setSearchError] = useState(null);

    // Load the zones. A newer change cancels the older requests.
    useEffect(() => {
        if (!showHomes) return;
        const request = new AbortController();
        const timer = setTimeout(async () => {
            const targets = JSON.parse(goalsKey);
            setLoading(true);
            const zones = await Promise.all(
                targets.map(t => fetchIsochrones(t.lat, t.lng, maxMinutes, mode, request.signal))
            );
            if (request.signal.aborted) return;
            const zoneById = Object.fromEntries(targets.map((t, i) => [t.id, zones[i]]));
            // A failed zone becomes null, so an old zone is never shown as the new one.
            setResidents(prev => withEmptySlot(
                prev.map(r => r.id in zoneById ? { ...r, geoJson: zoneById[r.id] } : r), DEFAULT_LOCATION));
            setZoneError(zones.includes(null)
                ? "Failed to load commute zones. Check your OpenRouteService API Key."
                : null);
            setLoading(false);
        }, 1000);
        return () => {
            clearTimeout(timer);
            request.abort();
        };
    }, [showHomes, maxMinutes, mode, goalsKey]);

    // Load the minutes from each house to each goal.
    const [travel, setTravel] = useState(null);
    const housesKey = JSON.stringify(customListings.map(({ id, lat, lng }) => ({ id, lat, lng })));
    const travelKey = `${mode}|${goalsKey}|${housesKey}`;
    useEffect(() => {
        const targets = JSON.parse(goalsKey);
        const houses = JSON.parse(housesKey);
        if (houses.length === 0) return;
        const request = new AbortController();
        const timer = setTimeout(async () => {
            const rows = await fetchTravelMinutes(targets, houses, mode, request.signal);
            if (request.signal.aborted) return;
            const minutes = Object.fromEntries(houses.map((house, h) =>
                [house.id, Object.fromEntries(targets.map((goal, g) => [goal.id, rows?.[g][h] ?? null]))]));
            setTravel({ key: travelKey, failed: rows === null, minutes });
        }, 300);
        return () => {
            clearTimeout(timer);
            request.abort();
        };
    }, [mode, goalsKey, housesKey, travelKey]);
    // Minutes of an older mode or place are never shown.
    const currentTravel = travel?.key === travelKey ? travel : null;

    /** Finds a place, or shows why it was not found and returns null. */
    const lookUp = async (input) => {
        setLoading(true);
        const { place, error } = await findPlace(input, residents[0].location);
        setSearchError(error ?? null);
        setLoading(false);
        return place ?? null;
    };

    const handleResidentDrag = (id, newPos) => {
        setResidents(prev => prev.map(r => r.id === id ? { ...r, location: newPos, isPlaceholder: false } : r));
    };

    const handleResidentAddressSearch = async (id, query) => {
        if (!query.trim()) return;
        const place = await lookUp(query);
        if (place) setGoalPlace(id, place);
    };

    const setGoalPlace = (id, { name, ...location }) => {
        setSearchError(null);
        setResidents(prev => prev.map(r => r.id === id ? { ...r, location, addressInput: name, isPlaceholder: false } : r));
    };

    const findNearestStation = (pos) => {
        if (stations.length === 0) return null;
        return stations.reduce((prev, curr) => {
            const dPrev = getDist(pos, prev);
            const dCurr = getDist(pos, curr);
            return dCurr < dPrev ? curr : prev;
        });
    };

    const calculateEstimates = (mousePos) => {
        return goals.map(r => {
            const goalPos = r.location;
            if (mode === 'transit') {
                // Station-to-Station logic
                const startStation = findNearestStation(mousePos);
                const endStation = findNearestStation(goalPos);

                const hasStations = startStation !== null && endStation !== null;
                const isBusTrip = hasStations && startStation.id !== endStation.id;
                if (isBusTrip) {
                    const walkMouseToStation = getDist(mousePos, startStation) * 1.45;
                    const busLeg = getDist(startStation, endStation) * 1.35;
                    const walkStationToGoal = getDist(endStation, goalPos) * 1.45;

                    const walkTimeTotal = Math.round((walkMouseToStation + walkStationToGoal) / PROXY_SPEEDS.walking / 60);
                    const busTime = Math.round(busLeg / PROXY_SPEEDS.transit / 60);

                    return { id: r.id, color: r.color, label: `🚍: ${busTime} min + 🚶: ${walkTimeTotal + TRANSIT_WAIT_TIME} min` };
                }
            }

            // Fallback to simple mode
            const circuity = mode === 'cycling' ? 1.4 : 1.45;
            const distance = getDist(mousePos, goalPos) * circuity;
            const speed = PROXY_SPEEDS[mode] || PROXY_SPEEDS.walking;
            const time = Math.round(distance / speed / 60);
            const icons = { walking: '🚶', cycling: '🚲', transit: '🚍' };
            return { id: r.id, color: r.color, label: `${icons[mode] || ''}: ${time} min` };
        });
    };

    const setResidentAddressInput = (id, val) => setResidents(prev => prev.map(r => r.id === id ? { ...r, addressInput: val } : r));
    const removeResident = (id) => { if (residents.length > 1) setResidents(prev => withEmptySlot(prev.filter(r => r.id !== id), DEFAULT_LOCATION)); };
    const removeListing = (id) => setCustomListings(prev => prev.filter(l => l.id !== id));

    const addHouse = (place) => {
        setSearchError(null);
        setCustomListings(prev => [...prev, { id: Date.now(), ...place }]);
    };

    const suggest = (text, signal) => suggestPlaces(text, residents[0].location, signal);

    const addListing = async (input) => {
        const place = await lookUp(input);
        if (place) addHouse(place);
        return place !== null;
    };

    const locateUser = (id) => {
        if (navigator.geolocation) {
            setLoading(true);
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    const newPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                    handleResidentDrag(id, newPos);
                    setResidentAddressInput(id, "Current Location");
                    setLoading(false);
                }, () => { setLoading(false); }
            );
        }
    };

    const homesLoading = showHomes && loading;
    const homesError = showHomes ? (searchError || zoneError) : null;
    const homesHover = showHomes ? hoverData : null;

    return (
        <div className={`app-container ${homesLoading ? 'map-loading' : ''}`}>
            <Sidebar residents={residents} removeResident={removeResident} setResidentAddressInput={setResidentAddressInput} handleResidentAddressSearch={handleResidentAddressSearch} maxMinutes={maxMinutes} setMaxMinutes={setMaxMinutes} mode={mode} setMode={setMode} customListings={customListings} removeListing={removeListing} addListing={addListing} addHouse={addHouse} setGoalPlace={setGoalPlace} suggest={suggest} goals={goals} travel={currentTravel} locateUser={locateUser} tab={tab} setTab={setTab} tripPanel={<TripPanel planner={planner} suggest={suggest} />} />
            <Map center={residents[0].location} onMouseMove={(data) => setHoverData({ ...data, estimates: calculateEstimates(data) })} onMouseLeave={() => setHoverData(null)}>
                {showHomes ? <>
                    <IsochroneOverlay residents={goals} onResidentDrag={handleResidentDrag} />
                    <ApartmentLayer apartments={customListings} goals={goals} />
                </> : <TripLayer planner={planner} />}
                {homesLoading && <div className="loading-indicator">ZENITH is optimizing...</div>}
                {homesError && <div className="error-indicator" role="alert">{homesError}</div>}
                {homesHover && (
                    <div className="dynamic-hover-tooltip" style={{ left: homesHover.x + 20, top: homesHover.y - 40 }}>
                        {homesHover.estimates.map(est => (
                            <div key={est.id} className="estimate-tier" style={{ borderLeft: `3px solid ${est.color}` }}>
                                <span className="tooltip-primary">{est.label}</span>
                            </div>
                        ))}
                    </div>
                )}
            </Map>
        </div>
    );
}

export default App;
