import { expect, test } from 'vitest';
import { parsePlaceInput } from './placeInput';

test('an address goes to the search', () => {
    expect(parsePlaceInput(' Calea Victoriei 100 ')).toEqual({ query: 'Calea Victoriei 100' });
});

test('coordinates are read directly', () => {
    expect(parsePlaceInput('44.43, 26.1').position).toEqual({ lat: 44.43, lng: 26.1 });
});

test('numbers outside the world are not coordinates', () => {
    expect(parsePlaceInput('144.43, 26.1')).toEqual({ query: '144.43, 26.1' });
});

test('the pin of a place link wins over the view', () => {
    const link = 'https://www.google.com/maps/place/Pia%C8%9Ba+Unirii/@44.1,26.2,17z/data=!3m1!4b1!4m6!3m5!8m2!3d44.4268!4d26.1025';
    expect(parsePlaceInput(link)).toEqual({ position: { lat: 44.4268, lng: 26.1025 }, name: 'Piața Unirii' });
});

test('the view is used when the link has no pin', () => {
    expect(parsePlaceInput('https://www.google.ro/maps/@44.1,26.2,17z').position).toEqual({ lat: 44.1, lng: 26.2 });
});

test('coordinates in the q parameter are read', () => {
    expect(parsePlaceInput('https://maps.google.com/?q=44.43,26.1').position).toEqual({ lat: 44.43, lng: 26.1 });
});

test('a place link without coordinates searches for its name', () => {
    expect(parsePlaceInput('https://www.google.com/maps/place/Piata+Unirii/')).toEqual({ query: 'Piata Unirii' });
});

test.each([
    ['https://maps.app.goo.gl/abc123', /Short links/],
    ['https://example.com/@44.1,26.2', /not supported/],
    ['https://notgoogle.com/maps/@44.1,26.2', /not supported/],
    ['https://www.google.com/maps', /no location/],
    ['https://', /not valid/]
])('%s gives a clear error', (link, message) => {
    expect(parsePlaceInput(link).error).toMatch(message);
});
