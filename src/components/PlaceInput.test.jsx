// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PlaceInput from './PlaceInput';

afterEach(cleanup);

const A = { name: 'Street A', lat: 1, lng: 1 };
const B = { name: 'Street B', lat: 2, lng: 2 };

const setup = (suggest = vi.fn(async () => [A, B])) => {
    const onPick = vi.fn();
    const onSubmit = vi.fn();
    const Field = () => {
        const [value, setValue] = useState('');
        return <PlaceInput value={value} onChange={setValue} onPick={onPick} onSubmit={onSubmit} suggest={suggest} label="Address" />;
    };
    render(<Field />);
    const input = screen.getByRole('combobox');
    return { input, onPick, onSubmit, suggest, type: (value) => fireEvent.change(input, { target: { value } }) };
};
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

test('the arrow keys and Enter pick a suggestion', async () => {
    const { input, type, onPick, onSubmit } = setup();
    type('street');
    await screen.findAllByRole('option');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onPick).toHaveBeenCalledWith(B);
    expect(onSubmit).not.toHaveBeenCalled();
});

test('Enter without a selected suggestion submits the text', () => {
    const { input, type, onSubmit } = setup();
    type('street');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
});

test('fast typing sends one search, for the last text', async () => {
    const { type, suggest } = setup();
    type('str');
    type('stre');
    type('street');
    await screen.findAllByRole('option');
    expect(suggest.mock.calls.map(([text]) => text)).toEqual(['street']);
});

test('a late search does not open the list after Enter', async () => {
    let answer;
    const { input, type } = setup(vi.fn(() => new Promise(resolve => { answer = resolve; })));
    type('street');
    await vi.waitFor(() => expect(answer).toBeTypeOf('function'));
    fireEvent.keyDown(input, { key: 'Enter' });
    answer([A]);
    await wait(50);
    expect(screen.queryByRole('option')).toBeNull();
});

test('Escape closes the list', async () => {
    const { input, type } = setup();
    type('street');
    await screen.findAllByRole('option');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('option')).toBeNull();
});
