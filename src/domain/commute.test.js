import { expect, test } from 'vitest';
import { houseStatus, sharedZone, withEmptySlot } from './commute';

// A goal whose zone covers longitudes from..to, and latitudes 0..2.
const goal = (from, to, extra = {}) => ({
    geoJson: {
        features: [{
            type: 'Feature', properties: {},
            geometry: { type: 'Polygon', coordinates: [[[from, 0], [to, 0], [to, 2], [from, 2], [from, 0]]] }
        }]
    },
    ...extra
});
const placeholder = { isPlaceholder: true, geoJson: null };
const loading = { geoJson: null };
const longitudes = (zone) => zone.geometry.coordinates[0].map(([lng]) => lng);

test('two goals share the overlap of their zones', () => {
    const lngs = longitudes(sharedZone([goal(0, 4), goal(2, 6)]));
    expect([Math.min(...lngs), Math.max(...lngs)]).toEqual([2, 4]);
});

test('three goals share the overlap of all zones', () => {
    const lngs = longitudes(sharedZone([goal(0, 4), goal(2, 6), goal(3, 8)]));
    expect([Math.min(...lngs), Math.max(...lngs)]).toEqual([3, 4]);
});

test('there is no shared zone for one goal, for separate zones, or while loading', () => {
    expect(sharedZone([goal(0, 4), placeholder])).toBeNull();
    expect(sharedZone([goal(0, 1), goal(2, 3)])).toBeNull();
    expect(sharedZone([goal(0, 4), goal(2, 6), loading])).toBeNull();
});

test('a house must be in the zone of every goal', () => {
    const goals = [goal(0, 4), goal(2, 6), placeholder];
    expect(houseStatus({ lng: 3, lat: 1 }, goals)).toBe('inside');
    expect(houseStatus({ lng: 1, lat: 1 }, goals)).toBe('outside');
});

test('a house status is unknown while a zone is missing', () => {
    expect(houseStatus({ lng: 3, lat: 1 }, [goal(0, 4), loading])).toBe('unknown');
    expect(houseStatus({ lng: 3, lat: 1 }, [placeholder])).toBe('unknown');
});

const HOME = { lat: 0, lng: 0 };

test('a new slot takes the free number and color of a removed goal', () => {
    const slot = withEmptySlot([goal(0, 4, { id: 1 }), goal(0, 4, { id: 3 })], HOME).at(-1);
    expect(slot).toMatchObject({ id: 2, name: 'Goal 2', color: 'var(--zone-2)', isPlaceholder: true });
});

test('no slot is added while loading, next to an empty slot, or after three goals', () => {
    const full = [1, 2, 3].map(id => goal(0, 4, { id }));
    const waiting = [{ ...loading, id: 1 }];
    const open = [{ ...placeholder, id: 2 }, goal(0, 4, { id: 1 })];
    for (const goals of [full, waiting, open]) expect(withEmptySlot(goals, HOME)).toBe(goals);
});
