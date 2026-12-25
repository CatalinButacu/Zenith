import React from 'react';
import { kilometers, vehicleName } from './tripText';
import { clockTime, toMinutes } from '../domain/time';
import { isWalk } from '../domain/trips';

const stepText = (leg) => {
    if (isWalk(leg)) {
        const minutes = toMinutes(leg.end - leg.start);
        return `Walk ${minutes} min, ${kilometers(leg.meters)}`;
    }
    const from = leg.stops[0].name;
    const to = leg.stops.at(-1).name;
    return `${clockTime(leg.start)} ${vehicleName(leg)} to ${leg.headsign}: from ${from} to ${to}`;
};

const TripSteps = ({ trip }) => (
    <ol className="trip-steps">
        {trip.legs.map((leg, index) => (
            <li key={index}>{stepText(leg)}</li>
        ))}
    </ol>
);

export default TripSteps;
