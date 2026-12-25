import React, { useState } from 'react';
import { toShareHash } from '../domain/meeting';

const linkTo = (trip, destination) => {
    const [page] = window.location.href.split('#');
    return page + toShareHash(trip, destination);
};

const copy = async (url) => {
    try {
        await navigator.clipboard.writeText(url);
        return 'The link is copied.';
    } catch {
        return 'Copy this link:';
    }
};

const ShareButton = ({ trip, destination }) => {
    const [result, setResult] = useState(null);

    const share = async () => {
        const url = linkTo(trip, destination);
        if (navigator.share) {
            // An error here means that the user closed the share window.
            await navigator.share({ title: 'Meet me on the way', url }).catch(() => {});
            return;
        }
        const message = await copy(url);
        setResult({ url, message });
    };

    return (
        <>
            <button className="trip-button" onClick={share}>Send to a friend</button>
            {result && (
                <p className="trip-note" role="status">
                    {result.message} <a href={result.url}>Trip link</a>
                </p>
            )}
        </>
    );
};

export default ShareButton;
