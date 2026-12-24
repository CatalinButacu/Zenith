import { booleanPointInPolygon, featureCollection, intersect, point } from '@turf/turf';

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
