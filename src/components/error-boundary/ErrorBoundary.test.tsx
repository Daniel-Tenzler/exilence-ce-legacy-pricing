// @vitest-environment jsdom

import React from 'react';
import ReactDOM from 'react-dom';
import { expect, test, vi } from 'vitest';
import ErrorBoundary from './ErrorBoundary';

const logError = vi.hoisted(() => vi.fn());

vi.mock('../../services/electron.service', () => ({
  electronService: { log: { error: logError } },
}));

vi.mock('../error-boundary-fallback/ErrorBoundaryFallback', () => ({
  default: ({ error }: { error: unknown }) => <div role="alert">{String(error)}</div>,
}));

test('preserves the error fallback and logs the component stack locally', () => {
  const container = document.createElement('div');
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  const renderError = new Error('test render failure');
  const ignoreExpectedError = (event: ErrorEvent) => {
    if (event.error === renderError) event.preventDefault();
  };
  window.addEventListener('error', ignoreExpectedError);

  function BrokenView(): never {
    throw renderError;
  }

  try {
    ReactDOM.render(<ErrorBoundary>Healthy view</ErrorBoundary>, container);
    expect(container.textContent).toBe('Healthy view');
    expect(logError).not.toHaveBeenCalled();

    ReactDOM.render(
      <ErrorBoundary>
        <BrokenView />
      </ErrorBoundary>,
      container
    );
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Error: test render failure'
    );
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      'React render failed.',
      expect.stringContaining('BrokenView')
    );
  } finally {
    ReactDOM.unmountComponentAtNode(container);
    window.removeEventListener('error', ignoreExpectedError);
    consoleError.mockRestore();
  }
});
