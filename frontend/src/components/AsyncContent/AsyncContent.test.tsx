import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import { AsyncContent } from './AsyncContent';

const renderItems = (items: string[]) => <p>{items.join(', ')}</p>;

describe('AsyncContent', () => {
  it('announces the loading state', () => {
    render(
      <AsyncContent state={{ status: 'loading' }} loadingMessage="Loading items…">
        {renderItems}
      </AsyncContent>,
    );

    expect(screen.getByRole('status').textContent).toContain('Loading items…');
  });

  it('shows the error message and retries on click', () => {
    const onRetry = vi.fn();
    render(
      <AsyncContent
        state={{ status: 'error', error: new ApiError(503, 'X', 'Server is down.') }}
        onRetry={onRetry}
      >
        {renderItems}
      </AsyncContent>,
    );

    expect(screen.getByRole('alert').textContent).toContain('Server is down.');
    fireEvent.click(screen.getByRole('button', { name: 'حاول مجدداً' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('shows the empty message when isEmpty matches', () => {
    render(
      <AsyncContent
        state={{ status: 'success', data: [] }}
        isEmpty={(items) => items.length === 0}
        emptyMessage="No items yet."
      >
        {renderItems}
      </AsyncContent>,
    );

    expect(screen.getByText('No items yet.')).toBeTruthy();
  });

  it('renders the data on success', () => {
    render(
      <AsyncContent
        state={{ status: 'success', data: ['a', 'b'] }}
        isEmpty={(items) => items.length === 0}
      >
        {renderItems}
      </AsyncContent>,
    );

    expect(screen.getByText('a, b')).toBeTruthy();
  });
});
