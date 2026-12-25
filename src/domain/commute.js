import { booleanPointInPolygon, featureCollection, intersect, point } from '@turf/turf';

const MAX_GOALS = 3;

/** Adds an empty slot when the last goal has a zone. It uses the first free number. */
export const withEmptySlot = (goals, location) => {
    const isFull = goals.length >= MAX_GOALS;
    const lastHasZone = Boolean(goals.at(-1)?.geoJson);
    const hasEmptySlot = goals.some(g => g.isPlaceholder);
    if (isFull) return goals;
    if (!lastHasZone) return goals;
    if (hasEmptySlot) return goals;
    let id = 1;
    while (goals.some(g => g.id === id)) id++;
    return [...goals, {
        id,
        name: `Goal ${id}`,
        color: `var(--zone-${id})`,
        location,
        geoJson: null,
        addressInput: '',
        isPlaceholder: true
    }];
};

export const activeGoals = (goals) => goals.filter(g => !g.isPlaceholder);

/** The largest zone of a goal, or null while it is not loaded. */
const outerZone = (goal) => goal.geoJson?.features?.at(-1) ?? null;

/** The area that two or more goals share, or null. */
export const sharedZone = (goals) => {
    const zones = activeGoals(goals).map(outerZone);
    if (zones.length < 2 || zones.includes(null)) return null;
    return intersect(featureCollection(zones));
};

/** 'inside' needs every goal in reach. 'unknown' means a zone is missing. */
export const houseStatus = (house, goals) => {
    const zones = activeGoals(goals).map(outerZone);
    if (zones.length === 0 || zones.includes(null)) return 'unknown';
    const position = point([house.lng, house.lat]);
    return zones.every(zone => booleanPointInPolygon(position, zone)) ? 'inside' : 'outside';
};
