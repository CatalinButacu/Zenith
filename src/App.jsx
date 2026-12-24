import React, { useState, useEffect, useMemo } from 'react';
import Sidebar from './components/Sidebar';
import Map from './components/Map';
import IsochroneOverlay from './components/IsochroneOverlay';
import ApartmentLayer from './components/ApartmentLayer';
import { fetchIsochrones, findPlace, fetchTransitStops } from './services/MapService';
import { activeGoals } from './domain/commute';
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

    const goals = useMemo(() => activeGoals(residents), [residents]);
    // Changes only when a goal is added, removed or moved.
    const goalsKey = JSON.stringify(goals.map(r => ({ id: r.id, ...r.location })));

    // Load the stops around each goal, only when they are needed
    useEffect(() => {
        if (mode !== 'transit') return;
        const request = new AbortController();
        const timer = setTimeout(async () => {
            const stops = await fetchTransitStops(JSON.parse(goalsKey), 5000, request.signal);
            if (!request.signal.aborted) setStations(stops);
        }, 1000);
        return () => { clearTimeout(timer); request.abort(); };
    }, [mode, goalsKey]);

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

    // Auto-manage resident slots (Sequential Flow)
    useEffect(() => {
        const lastResident = residents[residents.length - 1];
        // "Filled" means we have a resolved isochrone/location
        const isLastFilled = lastResident && lastResident.geoJson;
        const hasPlaceholder = residents.some(r => r.isPlaceholder);

        if (isLastFilled && residents.length < 3 && !hasPlaceholder) {
            const nextId = Math.max(0, ...residents.map(r => r.id)) + 1;
            setResidents(prev => [...prev, {
                id: nextId, name: `Goal ${nextId}`, location: DEFAULT_LOCATION,
                geoJson: null, addressInput: '', isPlaceholder: true,
                color: nextId === 2 ? 'var(--zone-2)' : 'var(--zone-3)'
            }]);
        }
    }, [residents]);

    const [zoneError, setZoneError] = useState(null);
    const [searchError, setSearchError] = useState(null);

    // Load the zones. A newer change cancels the older requests.
    useEffect(() => {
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
            setResidents(prev => prev.map(r => r.id in zoneById ? { ...r, geoJson: zoneById[r.id] } : r));
            setZoneError(zones.includes(null)
                ? "Failed to load commute zones. Check your OpenRouteService API Key."
                : null);
            setLoading(false);
        }, 1000);
        return () => { clearTimeout(timer); request.abort(); };
    }, [maxMinutes, mode, goalsKey]);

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
        if (!place) return;
        const { name, ...location } = place;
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

                if (startStation && endStation && startStation.id !== endStation.id) {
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
    const removeResident = (id) => { if (residents.length > 1) setResidents(prev => prev.filter(r => r.id !== id)); };
    const removeListing = (id) => setCustomListings(prev => prev.filter(l => l.id !== id));

    const addListing = async (input) => {
        const place = await lookUp(input);
        if (place) setCustomListings(prev => [...prev, { id: Date.now(), ...place }]);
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

    return (
        <div className={`app-container ${loading ? 'map-loading' : ''}`}>
            <Sidebar residents={residents} removeResident={removeResident} setResidentAddressInput={setResidentAddressInput} handleResidentAddressSearch={handleResidentAddressSearch} maxMinutes={maxMinutes} setMaxMinutes={setMaxMinutes} mode={mode} setMode={setMode} customListings={customListings} removeListing={removeListing} addListing={addListing} locateUser={locateUser} />
            <Map center={residents[0].location} onMouseMove={(data) => setHoverData({ ...data, estimates: calculateEstimates(data) })} onMouseLeave={() => setHoverData(null)}>
                <IsochroneOverlay residents={goals} onResidentDrag={handleResidentDrag} />
                <ApartmentLayer apartments={customListings} goals={goals} />
                {loading && <div className="loading-indicator">ZENITH is optimizing...</div>}
                {(searchError || zoneError) && <div className="error-indicator" role="alert">{searchError || zoneError}</div>}
                {hoverData && (
                    <div className="dynamic-hover-tooltip" style={{ left: hoverData.x + 20, top: hoverData.y - 40 }}>
                        {hoverData.estimates.map(est => (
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
