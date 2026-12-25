import React, { useEffect, useId, useRef, useState } from 'react';

const TYPING_PAUSE_MS = 300;

/** A text field that offers places while the user types. */
const PlaceInput = ({ value, onChange, onSubmit, onPick, suggest, label, placeholder }) => {
    const [places, setPlaces] = useState([]);
    const [active, setActive] = useState(-1);
    const cancelSearch = useRef(() => {});
    const listId = useId();

    useEffect(() => () => cancelSearch.current(), []);

    const close = () => {
        cancelSearch.current();
        setPlaces([]);
        setActive(-1);
    };

    const handleChange = (text) => {
        onChange(text);
        cancelSearch.current();
        setActive(-1);
        const request = new AbortController();
        const timer = setTimeout(async () => {
            const found = await suggest(text, request.signal);
            if (!request.signal.aborted) setPlaces(found);
        }, TYPING_PAUSE_MS);
        cancelSearch.current = () => {
            clearTimeout(timer);
            request.abort();
        };
    };

    const pick = (place) => {
        close();
        onPick(place);
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            if (places[active]) return pick(places[active]);
            close();
            onSubmit();
        } else if (e.key === 'Escape') {
            close();
        } else if (places.length > 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setActive(prev => Math.min(places.length - 1, Math.max(0, prev + step)));
        }
    };

    return (
        <div className="place-input">
            <input
                type="text"
                role="combobox"
                aria-label={label}
                aria-expanded={places.length > 0}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                autoComplete="off"
                value={value}
                placeholder={placeholder}
                onChange={(e) => handleChange(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={close}
            />
            {places.length > 0 && (
                <ul
                    className="place-list"
                    role="listbox"
                    id={listId}
                    // On a small screen the list can open below the visible part.
                    ref={(list) => list?.scrollIntoView?.({ block: 'nearest' })}
                >
                    {places.map((place, i) => (
                        <li
                            key={`${place.lat},${place.lng},${i}`}
                            id={`${listId}-${i}`}
                            role="option"
                            aria-selected={i === active}
                            // Keep the focus in the field, so blur does not close the list first.
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => pick(place)}
                        >
                            {place.name}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export default PlaceInput;
