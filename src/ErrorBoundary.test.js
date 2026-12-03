import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ErrorBoundary from './ErrorBoundary';

global.IS_REACT_ACT_ENVIRONMENT = true;

function Boom() { throw new Error('periodTotal is not defined'); }

test('a crashing screen shows the reload message instead of a blank page', () => {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  const el = document.createElement('div');
  const root = createRoot(el);
  act(() => root.render(<ErrorBoundary><Boom /></ErrorBoundary>));
  expect(el.textContent).toContain('کچھ غلط ہو گیا');
  expect(el.textContent).toContain('Reload');
  expect(el.textContent).toContain('periodTotal is not defined');
  act(() => root.unmount());
  spy.mockRestore();
});

test('normal screens render untouched', () => {
  const el = document.createElement('div');
  const root = createRoot(el);
  act(() => root.render(<ErrorBoundary><p>ok</p></ErrorBoundary>));
  expect(el.innerHTML).toBe('<p>ok</p>');
  act(() => root.unmount());
});
