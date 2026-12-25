const VEHICLE_NAMES = {
    BUS: 'Bus',
    TRAM: 'Tram',
    SUBWAY: 'Metro'
};

export const vehicleName = (ride) => {
    const kind = VEHICLE_NAMES[ride.mode] ?? 'Line';
    return `${kind} ${ride.line}`;
};

export const kilometers = (meters) => `${(meters / 1000).toFixed(1)} km`;
