import { useEffect, useState } from 'react';

const CLOCK_PAUSE = 5_000;

/** The current time. It moves forward while the page is open. */
export const useNow = () => {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), CLOCK_PAUSE);
        return () => clearInterval(timer);
    }, []);

    return now;
};
