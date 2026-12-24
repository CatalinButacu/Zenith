import { afterEach, expect, test, vi } from 'vitest';
import axios from 'axios';
import { fetchIsochrones, fetchTransitStops, fetchTravelMinutes, findPlace, suggestPlaces } from './MapService';

vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
afterEach(() => vi.clearAllMocks());

const photonReply = (properties) =>
    axios.get.mockResolvedValue({ data: { features: [{ properties, geometry: { coordinates: [26.1, 44.4] } }] } });

test('zones are requested from the current ORS address', async () => {
    axios.post.mockResolvedValue({ data: { features: [] } });
    await fetchIsochrones(44.4, 26.1, 30, 'walking');
    expect(axios.post.mock.calls[0][0]).toBe('https://api.heigit.org/openrouteservice/v2/isochrones/foot-walking');
});

test('a street address without a name gets a readable name', async () => {
    photonReply({ street: 'Strada Academiei', housenumber: '10', city: 'București' });
    const { place } = await findPlace('Strada Academiei 10');
    expect(place).toEqual({ name: 'Strada Academiei 10, București', lat: 44.4, lng: 26.1 });
});

test('a Google Maps pin needs no address search', async () => {
    const { place } = await findPlace('https://www.google.com/maps/place/Home/data=!3d44.4!4d26.1');
    expect(place).toEqual({ name: 'Home', lat: 44.4, lng: 26.1 });
    expect(axios.get).not.toHaveBeenCalled();
});

test('a failed search service is not reported as "not found"', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    axios.get.mockRejectedValue(new Error('403'));
    expect((await findPlace('Unirii')).error).toMatch(/does not answer/);
    log.mockRestore();
});

test('stops are requested around every goal and mapped', async () => {
    axios.post.mockResolvedValue({ data: { elements: [{ id: 7, lat: 1, lon: 2 }] } });
    const stops = await fetchTransitStops([{ lat: 44.4, lng: 26.1 }, { lat: 47.1, lng: 27.6 }], 5000);
    const query = axios.post.mock.calls[0][1];
    expect(query).toContain('(around:5000,44.4,26.1)');
    expect(query).toContain('(around:5000,47.1,27.6)');
    expect(stops).toEqual([{ id: 7, lat: 1, lng: 2, name: 'Station' }]);
});

test('travel minutes use one request, and keep a missing route as null', async () => {
    axios.post.mockResolvedValue({ data: { durations: [[600, null]] } });
    const houses = [{ lat: 3, lng: 4 }, { lat: 5, lng: 6 }];
    expect(await fetchTravelMinutes([{ lat: 1, lng: 2 }], houses, 'cycling')).toEqual([[10, null]]);
    const [url, body] = axios.post.mock.calls[0];
    expect(url).toMatch(/\/matrix\/cycling-regular$/);
    expect(body).toEqual({
        locations: [[2, 1], [4, 3], [6, 5]], sources: [0], destinations: [1, 2], metrics: ['duration']
    });
});

test('suggestions skip short texts and links', async () => {
    photonReply({ name: 'Unirii' });
    expect(await suggestPlaces('Un')).toEqual([]);
    expect(await suggestPlaces('https://www.google.com/maps/@44.1,26.2,17z')).toEqual([]);
    expect(axios.get).not.toHaveBeenCalled();
    expect((await suggestPlaces('Unirii')).map(p => p.name)).toEqual(['Unirii']);
});

test('suggestions show the same place once, but keep the same name in another area', async () => {
    const at = (lng, lat) => ({ properties: { name: 'Unirii' }, geometry: { coordinates: [lng, lat] } });
    axios.get.mockResolvedValue({ data: { features: [at(26.101, 44.421), at(26.102, 44.422), at(27.6, 47.1)] } });
    expect((await suggestPlaces('Unirii')).map(p => p.lat)).toEqual([44.421, 47.1]);
});
