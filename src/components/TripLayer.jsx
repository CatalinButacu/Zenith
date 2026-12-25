import React, { useEffect } from 'react';
import { Marker, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import { isWalk } from '../domain/trips';

const OTHER_STYLE = {
    color: '#64748b',
    weight: 4,
    opacity: 0.6
};
const FRIEND_STYLE = {
    color: '#f472b6',
    weight: 6
};
const RIDE_STYLE = {
    color: '#38bdf8',
    weight: 6
};
const WALK_STYLE = {
    color: '#e2e8f0',
    weight: 4,
    dashArray: '2 8'
};

const chipIcon = (text, kind) => {
    const label = document.createElement('div');
    label.className = `map-chip ${kind}`;
    // textContent keeps names from the network as plain text.
    label.textContent = text;
    return L.divIcon({
        className: '',
        html: label,
        iconSize: [0, 0]
    });
};

const Chip = ({ position, text, kind }) => (
    <Marker position={position} icon={chipIcon(text, kind)} zIndexOffset={500} />
);

/** Moves the map when `viewKey` changes, so a new GPS position does not move it. */
const FitTo = ({ points, viewKey }) => {
    const map = useMap();
    useEffect(() => {
        if (points.length === 0) return;
        map.fitBounds(L.latLngBounds(points), { padding: [50, 50] });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map, viewKey]);
    return null;
};

const OtherTrip = ({ trip }) => trip.legs.map((leg, index) => (
    <Polyline key={index} positions={leg.path} pathOptions={OTHER_STYLE} />
));

const SelectedTrip = ({ option, endText }) => {
    const { trip, live } = option;
    const vehicles = live?.vehicles ?? [];
    const start = trip.legs[0].path[0];
    const end = trip.legs.at(-1).path.at(-1);
    return (
        <>
            {trip.legs.map((leg, index) => (
                <Polyline
                    key={index}
                    className="trip-path"
                    positions={leg.path}
                    pathOptions={isWalk(leg) ? WALK_STYLE : RIDE_STYLE}
                />
            ))}
            <Chip position={start} text="Start" kind="start" />
            <Chip position={end} text={endText} kind="end" />
            {vehicles.map(vehicle => (
                <Chip key={vehicle.id} position={vehicle} text={`🚌 ${vehicle.line}`} kind="vehicle" />
            ))}
        </>
    );
};

const Meeting = ({ meeting, friendVehicle }) => (
    <>
        {meeting.rides.map(ride => (
            <Polyline key={ride.tripId} positions={ride.path} pathOptions={FRIEND_STYLE} />
        ))}
        <Chip position={meeting.stop} text="Meet here" kind="meet" />
        {friendVehicle && (
            <Chip position={friendVehicle} text={`🚌 friend ${meeting.ride.line}`} kind="vehicle" />
        )}
    </>
);

/** The selected trip, the other options in gray, and only the vehicles that the trip needs. */
const TripLayer = ({ planner }) => {
    const { options, selected, meeting, friendVehicle } = planner;
    const others = options.filter(option => option !== selected);
    const legs = selected?.trip.legs ?? [];
    const friendRides = meeting?.rides ?? [];
    const vehicles = selected?.live?.vehicles ?? [];
    const pathPoints = [...legs, ...friendRides].flatMap(leg => leg.path);
    const points = [...pathPoints, ...vehicles];
    const vehicleIds = vehicles.map(vehicle => vehicle.id);
    const viewKey = [selected?.trip.id, selected?.trip.start, meeting?.stop.id, ...vehicleIds].join('|');

    return (
        <>
            <FitTo points={points} viewKey={viewKey} />
            {others.map(({ trip }) => <OtherTrip key={trip.id} trip={trip} />)}
            {meeting && <Meeting meeting={meeting} friendVehicle={friendVehicle} />}
            {selected && (
                <SelectedTrip
                    key={selected.trip.id}
                    option={selected}
                    endText={meeting ? 'Stop' : 'End'}
                />
            )}
        </>
    );
};

export default TripLayer;
