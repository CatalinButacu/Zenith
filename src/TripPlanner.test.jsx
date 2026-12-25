// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from './App';

// Only the network is replaced.
vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const MIN = 60_000;
const PLACES = { home: [44.4, 26.0], work: [44.4, 26.03] };
let start;
let fleet;
let reach;
let planCalls;

const iso = (minute) => new Date(start + minute * MIN).toISOString();
const place = (id, lng, minute) => ({
    stopId: id,
    name: `Stop ${id}`,
    lat: 44.4,
    lon: lng,
    departure: iso(minute),
    arrival: iso(minute)
});
const allPlaces = () => [
    place('A', 26.0, 0),
    place('B', 26.01, 10),
    place('C', 26.02, 20),
    place('D', 26.03, 30)
];

const busLeg = (line, from, to, delay = 0) => {
    const stops = allPlaces().slice(from, to + 1);
    return {
        mode: 'BUS',
        routeShortName: line,
        headsign: 'Center',
        tripId: `20261225_10:53_ro-Bucuresti-Ilfov_${line}`,
        routeId: `ro-Bucuresti-Ilfov_${line}`,
        directionId: '1',
        from: stops[0],
        to: stops.at(-1),
        intermediateStops: stops.slice(1, -1),
        legGeometry: {
            points: '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
            precision: 5
        },
        startTime: stops[0].departure,
        endTime: iso(to * 10 + delay)
    };
};
const itinerary = (line, delay) => {
    const leg = busLeg(line, 1, 3, delay);
    return {
        startTime: leg.startTime,
        endTime: leg.endTime,
        legs: [leg]
    };
};
const vehicle = (id, routeId, lng, directionId = 1) => ({
    vehicle: {
        trip: {
            routeId,
            directionId,
            startTime: '10:53:00'
        },
        vehicle: { id },
        position: {
            latitude: 44.4,
            longitude: lng
        },
        timestamp: Date.now() / 1000
    }
});

const photonReply = (url) => {
    const query = new URL(url).searchParams.get('q');
    const position = PLACES[query];
    if (!position) return { features: [] };
    const [lat, lng] = position;
    const feature = {
        properties: { name: query },
        geometry: { coordinates: [lng, lat] }
    };
    return { features: [feature] };
};
const planReply = (params) => {
    planCalls.push(params);
    if (params.arriveBy) return { itineraries: [] };
    const itineraries = [
        itinerary('104', 9),
        itinerary('101', 0),
        itinerary('103', 6),
        itinerary('102', 3)
    ];
    return { itineraries };
};
const tripReply = ({ tripId }) => {
    const line = tripId.split('_').at(-1);
    return { legs: [busLeg(line, 0, 3)] };
};
const reply = (url, params) => {
    if (url.includes('photon')) return photonReply(url);
    if (url.endsWith('/v5/plan')) return planReply(params);
    if (url.endsWith('/v5/trip')) return tripReply(params);
    if (url.endsWith('/one-to-all')) return { all: reach };
    return fleet;
};

beforeEach(() => {
    start = Date.now();
    planCalls = [];
    reach = [];
    fleet = [
        vehicle('ours', '101', 26.005),
        vehicle('passed', '101', 26.025),
        vehicle('back', '101', 26.004, 0),
        vehicle('other', '999', 26.005)
    ];
    window.history.replaceState(null, '', '/');
    axios.post.mockResolvedValue({ data: { features: [], elements: [] } });
    axios.get.mockImplementation(async (url, options) => ({
        data: reply(url, options?.params)
    }));
});
afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const write = (label, text) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } });
const planTrip = async () => {
    const view = render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: 'Go now' }));
    write('From', 'home');
    write('To', 'work');
    fireEvent.click(screen.getByRole('button', { name: 'Show the best trips' }));
    await waitFor(() => expect(view.container.querySelectorAll('.trip-card')).toHaveLength(3));
    return view;
};

test('shows the 3 fastest trips and draws the first one', async () => {
    const { container } = await planTrip();
    const badges = [...container.querySelectorAll('.trip-card .line-badge')];
    const lines = badges.map(badge => badge.textContent);
    expect(lines).toEqual(['Bus 101', 'Bus 102', 'Bus 103']);
    await waitFor(() => expect(container.querySelectorAll('path.trip-path')).toHaveLength(1));
});

test('shows only the bus that the person can take, with live arrival', async () => {
    const { container } = await planTrip();
    await waitFor(() => expect(container.querySelectorAll('.map-chip.vehicle')).toHaveLength(1));
    // The bus is halfway to stop B: 5 minutes, then the ride of 20 minutes.
    expect(container.querySelector('.trip-card').textContent).toMatch(/^25 min.*Live GPS/);
});

test('a friend with the link gets the stop to meet on the same bus', async () => {
    await planTrip();
    navigator.clipboard = { writeText: vi.fn().mockResolvedValue() };
    fireEvent.click(screen.getByRole('button', { name: 'Send to a friend' }));
    const link = (await screen.findByRole('link', { name: 'Trip link' })).getAttribute('href');
    expect(link).not.toContain('home');
    cleanup();

    window.history.replaceState(null, '', new URL(link).hash);
    reach = [
        { place: place('B', 26.01, 0), duration: 9 },
        { place: place('C', 26.02, 0), duration: 12 }
    ];
    const friend = render(<App />);
    write('From', 'home');
    fireEvent.click(screen.getByRole('button', { name: 'Find where we meet' }));
    // The bus is at B in 10 minutes, too close to 9. At C there is enough time.
    await waitFor(() => expect(friend.container.querySelector('.meet-card')?.textContent).toMatch(/Bus 101.*Stop C/));
    expect(friend.container.querySelectorAll('.map-chip.meet')).toHaveLength(1);
});

test('a friend who cannot reach the bus gets trips to the destination', async () => {
    const ride = JSON.stringify(['20261225_10:53_ro-Bucuresti-Ilfov_101', 'B', 'D']);
    window.history.replaceState(null, '', `#to=44.4,26.03&name=work&ride=${encodeURIComponent(ride)}`);
    const { container } = render(<App />);
    write('From', 'home');
    fireEvent.click(screen.getByRole('button', { name: 'Find where we meet' }));
    await waitFor(() => expect(container.querySelectorAll('.trip-card')).toHaveLength(3));
    expect(screen.getByRole('alert').textContent).toMatch(/cannot reach/);
    expect(planCalls.at(-1).toPlace).toBe('44.4,26.03');
});

test('a service failure gives a clear message', async () => {
    axios.get.mockImplementation(async (url) => {
        if (url.includes('photon')) return { data: photonReply(url) };
        throw new Error('429');
    });
    render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: 'Go now' }));
    write('From', 'home');
    write('To', 'work');
    fireEvent.click(screen.getByRole('button', { name: 'Show the best trips' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/does not answer/);
});
