const EARTH_RADIUS_METERS = 6_371_000;
const RADIANS = Math.PI / 180;

/** The distance in meters. Exact enough inside one city. */
export const metersBetween = (a, b) => {
    const middleLat = (a.lat + b.lat) / 2;
    const x = (b.lng - a.lng) * RADIANS * Math.cos(middleLat * RADIANS);
    const y = (b.lat - a.lat) * RADIANS;
    return Math.hypot(x, y) * EARTH_RADIUS_METERS;
};

export const toPoint = ([lat, lng]) => ({ lat, lng });

export const pathMeters = (path) => {
    let meters = 0;
    for (let i = 1; i < path.length; i++) {
        const previous = toPoint(path[i - 1]);
        const current = toPoint(path[i]);
        meters += metersBetween(previous, current);
    }
    return meters;
};

/** How far along the line from a to b the position is: 0 is at a, 1 is at b. */
export const shareOfWay = (position, a, b) => {
    const scale = Math.cos(a.lat * RADIANS);
    const wayX = (b.lng - a.lng) * scale;
    const wayY = b.lat - a.lat;
    const pointX = (position.lng - a.lng) * scale;
    const pointY = position.lat - a.lat;
    const wayLength = wayX * wayX + wayY * wayY;
    if (wayLength === 0) return 0;
    const share = (pointX * wayX + pointY * wayY) / wayLength;
    return Math.min(1, Math.max(0, share));
};

const readNumber = (text, start) => {
    let index = start;
    let value = 0;
    let scale = 1;
    let chunk;
    do {
        chunk = text.charCodeAt(index) - 63;
        value += (chunk & 31) * scale;
        scale *= 32;
        index++;
    } while (chunk >= 32);
    const isNegative = value % 2 === 1;
    const number = isNegative ? -(value + 1) / 2 : value / 2;
    return { number, next: index };
};

/** Decodes a Google polyline into [lat, lng] pairs. */
export const decodePolyline = (text, precision) => {
    const factor = 10 ** precision;
    const points = [];
    let lat = 0;
    let lng = 0;
    let index = 0;
    while (index < text.length) {
        const latStep = readNumber(text, index);
        const lngStep = readNumber(text, latStep.next);
        lat += latStep.number;
        lng += lngStep.number;
        index = lngStep.next;
        points.push([lat / factor, lng / factor]);
    }
    return points;
};
