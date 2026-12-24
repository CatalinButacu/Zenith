const NUMBER = '(-?\\d{1,3}(?:\\.\\d+)?)';
const PAIR = new RegExp(`^\\s*${NUMBER}\\s*,\\s*${NUMBER}\\s*$`);
const PIN = new RegExp(`!3d${NUMBER}!4d${NUMBER}`);
const VIEW = new RegExp(`/@${NUMBER},${NUMBER}`);
const LINK = /^(https?:\/\/|www\.|maps\.|goo\.gl\/)/i;
const GOOGLE_HOST = /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/i;
const SHORT_HOSTS = ['maps.app.goo.gl', 'goo.gl'];

const toPosition = (match) => {
    if (!match) return null;
    const [lat, lng] = [Number(match[1]), Number(match[2])];
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};

const decode = (text) => {
    try {
        return decodeURIComponent(text.replace(/\+/g, ' '));
    } catch {
        return text;
    }
};

/**
 * Reads what the user typed: an address, coordinates or a Google Maps link.
 * Returns { position, name }, { query } for the address search, or { error }.
 */
export const parsePlaceInput = (input) => {
    const text = input.trim();
    const typed = toPosition(text.match(PAIR));
    if (typed) return { position: typed, name: text };
    if (!LINK.test(text)) return { query: text };

    let url;
    try {
        url = new URL(/^https?:/i.test(text) ? text : `https://${text}`);
    } catch {
        return { error: 'This link is not valid.' };
    }
    if (SHORT_HOSTS.includes(url.hostname)) {
        return { error: 'Short links hide the location. Open the link, then copy the full link from the address bar.' };
    }
    if (!GOOGLE_HOST.test(url.hostname)) {
        return { error: 'This link is not supported. Paste a Google Maps link or an address.' };
    }

    const place = url.pathname.match(/\/place\/([^/@]+)/);
    const search = url.searchParams.get('q') ?? url.searchParams.get('query');
    const name = place ? decode(place[1]) : search;
    // The pin is exact. The view is only the centre of the screen, so it comes last.
    const position = toPosition(text.match(PIN))
        ?? toPosition((search ?? url.searchParams.get('ll') ?? '').match(PAIR))
        ?? toPosition(text.match(VIEW));

    if (position) return { position, name: name || `${position.lat}, ${position.lng}` };
    if (name) return { query: name };
    return { error: 'This link has no location. Paste the link of a place.' };
};
