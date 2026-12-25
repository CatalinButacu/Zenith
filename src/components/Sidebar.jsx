import React, { useState } from 'react';
import PlaceInput from './PlaceInput';
import HouseItem from './HouseItem';
import { Search, Compass, Footprints, Trash2, MapPin, Bike, ChevronRight, TrainFront } from 'lucide-react';

const Sidebar = ({
    residents,
    removeResident,
    setResidentAddressInput,
    handleResidentAddressSearch,
    maxMinutes,
    setMaxMinutes,
    mode,
    setMode,
    customListings,
    removeListing,
    addListing,
    addHouse,
    setGoalPlace,
    suggest,
    goals,
    travel,
    locateUser,
    tab,
    setTab,
    tripPanel
}) => {
    const [listingInput, setListingInput] = useState('');
    const hasManyGoals = residents.filter(r => !r.isPlaceholder).length > 1;
    const canRemove = (resident) => !resident.isPlaceholder && hasManyGoals;

    const handleAddListing = async () => {
        if (!listingInput.trim()) return;
        // Keep the text when the place is not found, so the user can correct it.
        if (await addListing(listingInput)) setListingInput('');
    };

    return (
        <aside className="sidebar">
            <header className="sidebar-header">
                <div className="logo" onClick={() => window.location.reload()} style={{ cursor: 'pointer' }}>
                    <Compass className="text-emerald-400" size={32} />
                    <span>ZENITH</span>
                </div>
            </header>

            <div className="tabs" role="tablist">
                <button role="tab" aria-selected={tab === 'homes'} onClick={() => setTab('homes')}>Find a home</button>
                <button role="tab" aria-selected={tab === 'trip'} onClick={() => setTab('trip')}>Go now</button>
            </div>

            {tab === 'trip' ? <div className="sidebar-content">{tripPanel}</div> : <div className="sidebar-content">
                {/* COMMUTE GOALS */}
                <div className="sidebar-section">
                    <div className="section-header">
                        <div className="section-title">
                            <label>Commute Goals</label>
                        </div>
                    </div>

                    <div className="resident-list">
                        {residents.map((r) => (
                            <div key={r.id} className={`resident-card ${r.isPlaceholder ? 'placeholder-slot' : ''}`}>
                                <div className="resident-avatar" style={{ backgroundColor: r.color }}></div>
                                <div className="input-group">
                                    <div className="input-with-tools">
                                        <PlaceInput
                                            value={r.addressInput}
                                            onChange={(text) => setResidentAddressInput(r.id, text)}
                                            onSubmit={() => handleResidentAddressSearch(r.id, r.addressInput)}
                                            onPick={(place) => setGoalPlace(r.id, place)}
                                            suggest={suggest}
                                            label={r.name}
                                            placeholder={r.id === 1 ? "Ex: Workplace..." : "Add another goal..."}
                                        />
                                        <div className="input-actions">
                                            <MapPin
                                                size={16}
                                                className="action-icon locate-me"
                                                onClick={() => locateUser(r.id)}
                                                title="Locate Me"
                                            />
                                            <Search
                                                size={16}
                                                className="action-icon"
                                                onClick={() => handleResidentAddressSearch(r.id, r.addressInput)}
                                            />
                                            {canRemove(r) && (
                                                <Trash2
                                                    size={16}
                                                    className="action-icon delete"
                                                    onClick={() => removeResident(r.id)}
                                                />
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* SETTINGS */}
                <div className="sidebar-section">
                    <div className="section-header">
                        <div className="section-title">
                            <label>Parameters</label>
                        </div>
                    </div>

                    <div className="control-card">
                        <div className="slider-header">
                            <span>Time Limit</span>
                            <span className="value-display">{maxMinutes} min</span>
                        </div>
                        <input
                            type="range"
                            min="5"
                            max="60"
                            step="5"
                            value={maxMinutes}
                            onChange={(e) => setMaxMinutes(parseInt(e.target.value))}
                        />
                    </div>

                    <div className="transit-selector">
                        <button
                            className={`mode-option ${mode === 'walking' ? 'active' : ''}`}
                            onClick={() => setMode('walking')}
                        >
                            <Footprints size={20} />
                            <span>Walk</span>
                        </button>
                        <button
                            className={`mode-option ${mode === 'cycling' ? 'active' : ''}`}
                            onClick={() => setMode('cycling')}
                        >
                            <Bike size={20} />
                            <span>Cycle</span>
                        </button>
                        <button
                            className={`mode-option ${mode === 'transit' ? 'active' : ''}`}
                            onClick={() => setMode('transit')}
                        >
                            <TrainFront size={20} />
                            <span>Transit</span>
                        </button>
                    </div>
                    {mode === 'transit' && (
                        <p className="mode-note">Estimate: car time plus 8 minutes. No timetable is used.</p>
                    )}
                </div>

                {/* AUDITED HOUSES */}
                <div className="sidebar-section">
                    <div className="section-header">
                        <div className="section-title">
                            <label>Audited Houses</label>
                        </div>
                    </div>
                    <div className="input-with-tools listing-input">
                        <PlaceInput
                            value={listingInput}
                            onChange={setListingInput}
                            onSubmit={handleAddListing}
                            onPick={(place) => { addHouse(place); setListingInput(''); }}
                            suggest={suggest}
                            label="House address"
                            placeholder="Paste Gmaps Link / Address..."
                        />
                        <button
                            onClick={handleAddListing}
                            className="add-listing-btn"
                        >
                            <ChevronRight size={18} />
                        </button>
                    </div>

                    {customListings.length > 0 && (
                        <div className="shortlist-container">
                            {customListings.map(listing => (
                                <HouseItem
                                    key={listing.id}
                                    house={listing}
                                    goals={goals}
                                    travel={travel}
                                    mode={mode}
                                    onRemove={() => removeListing(listing.id)}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>}
        </aside>
    );
};

export default Sidebar;
