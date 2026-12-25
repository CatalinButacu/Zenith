import React from 'react';
import { MapPin } from 'lucide-react';
import PlaceInput from './PlaceInput';

const buttonText = (busy, shared) => {
    if (busy) return 'Searching...';
    if (shared) return 'Find where we meet';
    return 'Show the best trips';
};

const TripForm = ({ planner, suggest }) => {
    const { shared, from, to, busy, error } = planner;
    const hasStart = from.text.trim() !== '';
    const hasEnd = shared !== null || to.text.trim() !== '';
    const isReady = hasStart && hasEnd;
    const search = shared ? planner.findMeeting : planner.findTrips;

    const submit = () => {
        if (isReady) search();
    };

    return (
        <div className="trip-fields">
            {shared && (
                <p>
                    Your friend goes to <strong>{shared.destination.name}</strong>. Where do you start?
                </p>
            )}
            <div className="input-with-tools">
                <PlaceInput
                    value={from.text}
                    onChange={planner.editFrom}
                    onSubmit={submit}
                    onPick={planner.pickFrom}
                    suggest={suggest}
                    label="From"
                    placeholder="From..."
                />
                <button className="add-listing-btn" aria-label="Use my location" onClick={planner.locate}>
                    <MapPin size={16} />
                </button>
            </div>
            {!shared && (
                <div className="input-with-tools">
                    <PlaceInput
                        value={to.text}
                        onChange={planner.editTo}
                        onSubmit={submit}
                        onPick={planner.pickTo}
                        suggest={suggest}
                        label="To"
                        placeholder="To..."
                    />
                </div>
            )}
            <button className="trip-button" disabled={!isReady || busy} onClick={submit}>
                {buttonText(busy, shared)}
            </button>
            {error && <p className="trip-note trip-warning" role="alert">{error}</p>}
        </div>
    );
};

export default TripForm;
