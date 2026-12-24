// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from './App';

// Only the network is replaced. The map, the geometry and the UI are real.
vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const SLOW = { timeout: 4000 };

// The default goal is at 44.4268, 26.1025. Each zone is a square of +-0.02 degrees.
const PLACES = {
    'near house': [44.4268, 26.1125],
    'far house': [44.4268, 26.0875],
    'school': [44.4268, 26.1225],
    'iasi office': [47.1585, 27.6014]
};

const square = (lng, lat, half) => ({
    type: 'Feature',
    properties: {},
    geometry: {
        type: 'Polygon',
        coordinates: [[
            [lng - half, lat - half], [lng + half, lat - half],
            [lng + half, lat + half], [lng - half, lat + half], [lng - half, lat - half]
        ]]
    }
});
const zoneReply = (body, half = 0.02) => {
    const [lng, lat] = body.locations[0];
    return { data: { features: [half / 3, half / 2, half].map(h => square(lng, lat, h)) } };
};

let zoneHandler;
let matrixHandler;

beforeEach(() => {
    zoneHandler = async (url, body) => zoneReply(body);
    // 10 minutes to the first goal, 20 to the second, for every house.
    matrixHandler = async (url, body) => ({
        data: { durations: body.sources.map((_, g) => body.destinations.map(() => (g + 1) * 600)) }
    });
    axios.post.mockImplementation((url, body) => {
        if (url.includes('overpass')) return Promise.resolve({ data: { elements: [] } });
        return url.includes('/matrix/') ? matrixHandler(url, body) : zoneHandler(url, body);
    });
    axios.get.mockImplementation(async (url) => {
        if (!url.includes('photon')) return { data: [] };
        const query = new URL(url).searchParams.get('q');
        const place = PLACES[query];
        return {
            data: {
                features: place
                    ? [{ properties: { name: query }, geometry: { coordinates: [place[1], place[0]] } }]
                    : []
            }
        };
    });
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const zones = (container) => container.querySelectorAll('path.isochrone-polygon');
const submit = (input, value) => {
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: 'Enter' });
};
const houseInput = () => screen.getByPlaceholderText(/Gmaps/);

const addHouse = async (container, name) => {
    const before = container.querySelectorAll('.apartment-marker').length;
    submit(houseInput(), name);
    await waitFor(() =>
        expect(container.querySelectorAll('.apartment-marker').length).toBe(before + 1));
};
const popupOf = async (container, index) => {
    fireEvent.click(container.querySelectorAll('.apartment-marker')[index]);
    return waitFor(() => {
        const popups = container.querySelectorAll('.premium-popup');
        expect(popups.length).toBeGreaterThan(0);
        return popups[popups.length - 1];
    });
};

test('with one goal, a house inside its zone is within commute', async () => {
    const { container } = render(<App />);
    await waitFor(() => expect(zones(container).length).toBe(3), SLOW);
    await addHouse(container, 'near house');
    expect((await popupOf(container, 0)).textContent).toContain('Within Commute');
});

test('a house popup shows no empty rooms or price', async () => {
    const { container } = render(<App />);
    await addHouse(container, 'near house');
    const text = (await popupOf(container, 0)).textContent;
    expect(text).toContain('near house');
    expect(text).not.toMatch(/undefined|€|Rooms/);
});

test('with two goals, the shared area is drawn and decides the house status', async () => {
    const { container } = render(<App />);
    const second = await screen.findByPlaceholderText('Add another goal...', {}, SLOW);
    submit(second, 'school');
    await waitFor(() => expect(zones(container).length).toBe(6), SLOW);
    expect(container.querySelector('path.isochrone-polygon-intersection')).not.toBeNull();

    await addHouse(container, 'near house');
    expect((await popupOf(container, 0)).textContent).toContain('Within Commute');
    await addHouse(container, 'far house');
    await waitFor(async () =>
        expect((await popupOf(container, 1)).textContent).toContain('Out of Range'));
});

test('a late reply for the old mode does not replace the new zone', async () => {
    let sendWalkingReply;
    zoneHandler = (url, body) => url.includes('foot-walking')
        ? new Promise(resolve => { sendWalkingReply = () => resolve(zoneReply(body, 0.02)); })
        : Promise.resolve(zoneReply(body, 0.001));

    const { container } = render(<App />);
    await waitFor(() => expect(sendWalkingReply).toBeTypeOf('function'), SLOW);
    fireEvent.click(screen.getByText('Cycle'));
    await waitFor(() => expect(zones(container).length).toBe(3), SLOW);
    await addHouse(container, 'near house');
    expect((await popupOf(container, 0)).textContent).toContain('Out of Range');

    sendWalkingReply();
    await new Promise(resolve => setTimeout(resolve, 100));
    expect((await popupOf(container, 0)).textContent).toContain('Out of Range');
});

test('a second goal slot does not load the zones again', async () => {
    render(<App />);
    await screen.findByPlaceholderText('Add another goal...', {}, SLOW);
    await new Promise(resolve => setTimeout(resolve, 1300));
    const zoneCalls = axios.post.mock.calls.filter(([url]) => url.includes('isochrones'));
    expect(zoneCalls.length).toBe(1);
});

test('when the zone service fails, the house status is unknown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    zoneHandler = () => Promise.reject(new Error('quota'));
    const { container } = render(<App />);
    await screen.findByText(/Failed to load commute zones/, {}, SLOW);
    await addHouse(container, 'near house');
    expect((await popupOf(container, 0)).textContent).toContain('Not checked');
    console.error.mockRestore();
});

test('an address that is not found gives a message and keeps the text', async () => {
    render(<App />);
    submit(houseInput(), 'no such place');
    expect((await screen.findByRole('alert')).textContent).toMatch(/not found/i);
    expect(houseInput().value).toBe('no such place');
});

test('transit stops are loaded around the goal, in the city of the goal', async () => {
    render(<App />);
    submit(screen.getByPlaceholderText('Ex: Workplace...'), 'iasi office');
    await waitFor(() => expect(screen.getByDisplayValue('iasi office')).toBeTruthy());
    fireEvent.click(screen.getByText('Transit'));
    await waitFor(() => {
        const queries = axios.post.mock.calls.filter(([url]) => url.includes('overpass')).map(c => c[1]);
        expect(queries.some(q => q.includes('47.1585,27.6014'))).toBe(true);
    }, SLOW);
    expect(axios.get.mock.calls.some(([url]) => url.includes('tranzy'))).toBe(false);
});

test('each house shows the minutes to every goal', async () => {
    const { container } = render(<App />);
    submit(await screen.findByPlaceholderText('Add another goal...', {}, SLOW), 'school');
    await addHouse(container, 'near house');
    await screen.findByText(/Goal 1: 10 min/, {}, SLOW);
    expect(screen.getByText(/Goal 2: 20 min/)).toBeTruthy();
});

test('transit minutes are marked as an estimate and include the overhead', async () => {
    const { container } = render(<App />);
    await addHouse(container, 'near house');
    await screen.findByText(/Goal 1: 10 min/, {}, SLOW);
    fireEvent.click(screen.getByText('Transit'));
    // The walking minutes must not stay on the screen as transit minutes.
    expect(screen.queryByText(/10 min/)).toBeNull();
    await screen.findByText(/Goal 1: ~18 min/, {}, SLOW);
    expect(screen.getByText(/No timetable/)).toBeTruthy();
});

test('a failed travel time request shows "no data"', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    matrixHandler = () => Promise.reject(new Error('quota'));
    const { container } = render(<App />);
    await addHouse(container, 'near house');
    await screen.findByText(/Goal 1: no data/, {}, SLOW);
    log.mockRestore();
});

test('a picked suggestion adds that house and clears the field', async () => {
    const { container } = render(<App />);
    fireEvent.change(houseInput(), { target: { value: 'near house' } });
    fireEvent.click(await screen.findByRole('option', { name: 'near house' }));
    expect(container.querySelectorAll('.apartment-marker').length).toBe(1);
    expect(houseInput().value).toBe('');
    expect(screen.queryByRole('option')).toBeNull();
});
