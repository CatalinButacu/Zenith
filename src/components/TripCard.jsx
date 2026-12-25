import React from 'react';
import { kilometers, vehicleName } from './tripText';
import { clockTime, minutesUntil } from '../domain/time';
import { rides } from '../domain/trips';

const TripCard = ({ option, now, selected, onSelect }) => {
    const { trip, live, end } = option;
    const lines = rides(trip).map(vehicleName);
    const badges = lines.length > 0 ? lines : ['Walk'];
    const source = live ? `Live GPS. Timetable: ${clockTime(trip.end)}.` : 'Timetable.';

    return (
        <button className="trip-card" aria-pressed={selected} onClick={onSelect}>
            <div className="trip-top">
                <span>{minutesUntil(end, now)} min</span>
                <span>arrive {clockTime(end)}</span>
            </div>
            <div className="trip-lines">
                {badges.map(badge => (
                    <span key={badge} className="line-badge">{badge}</span>
                ))}
            </div>
            <p className="trip-note">
                {kilometers(trip.meters)}, {trip.walkMinutes} min on foot. {source}
            </p>
            {trip.nextEnd && (
                <p className="trip-note">If you miss it: {clockTime(trip.nextEnd)}.</p>
            )}
            {live?.missed && (
                <p className="trip-note trip-warning">
                    You can miss {live.missed}. Look at another option.
                </p>
            )}
        </button>
    );
};

export default TripCard;
