import React from 'react';
import ShareButton from './ShareButton';
import TripCard from './TripCard';
import TripForm from './TripForm';
import TripSteps from './TripSteps';
import { vehicleName } from './tripText';
import { hasLiveGps } from '../domain/live';
import { clockTime } from '../domain/time';
import { rides } from '../domain/trips';

const MeetCard = ({ meeting }) => {
    const { ride, stop } = meeting;
    return (
        <div className="meet-card" role="status">
            Meet on <strong>{vehicleName(ride)}</strong> to {ride.headsign}.
            Get on at <strong>{stop.name}</strong> at <strong>{clockTime(stop.time)}</strong> (timetable).
        </div>
    );
};

const TripDetails = ({ trip, planner }) => {
    const { shared, to } = planner;
    const tripRides = rides(trip);
    const hasRides = tripRides.length > 0;
    const hasGps = tripRides.some(hasLiveGps);
    const canShare = hasRides && !shared;
    const destination = {
        ...to.place,
        name: to.text
    };

    return (
        <>
            <TripSteps trip={trip} />
            {!hasGps && (
                <p className="trip-note">No live GPS for this trip. The times are from the timetable.</p>
            )}
            {canShare && <ShareButton key={trip.id} trip={trip} destination={destination} />}
        </>
    );
};

const TripPanel = ({ planner, suggest }) => {
    const { shared, options, selected, meeting, now } = planner;

    return (
        <div className="trip-panel">
            <TripForm planner={planner} suggest={suggest} />
            {meeting && <MeetCard meeting={meeting} />}
            <div className="trip-list">
                {options.map(option => (
                    <TripCard
                        key={option.trip.id}
                        option={option}
                        now={now}
                        selected={option === selected}
                        onSelect={() => planner.select(option.trip.id)}
                    />
                ))}
            </div>
            {selected && <TripDetails trip={selected.trip} planner={planner} />}
            {shared && (
                <button className="trip-button" onClick={planner.leaveShared}>Plan my own trip</button>
            )}
            <p className="trip-note trip-sources">
                Trips: <a href="https://transitous.org/sources/" target="_blank" rel="noreferrer">Transitous and its sources</a>.
                {' '}
                <a href="https://github.com/CatalinButacu/Zenith" target="_blank" rel="noreferrer">Contact and code</a>.
            </p>
        </div>
    );
};

export default TripPanel;
