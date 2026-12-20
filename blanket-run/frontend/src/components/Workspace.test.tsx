import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Workspace } from './Workspace';

const { apiCall } = vi.hoisted(() => ({ apiCall: vi.fn() }));

vi.mock('../api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../api')>(),
  apiCall,
}));

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: new Proxy({}, {
    get: (_target, tag) => ({ children, ...props }: Record<string, unknown> & { children?: React.ReactNode }) => {
      const motionProps = new Set([
        'animate',
        'exit',
        'initial',
        'layout',
        'layoutId',
        'transition',
        'variants',
        'whileHover',
        'whileTap',
      ]);
      const domProps = Object.fromEntries(
        Object.entries(props).filter(([name]) => !motionProps.has(name))
      );
      return React.createElement(tag as string, domProps, children);
    },
  }),
  useReducedMotion: () => true,
}));

const registeredLot = {
  lotId: 'LOT-1',
  itemType: 'BLANKET',
  collectionPointId: 'CP-1',
  registeredQty: 12,
  status: 'REGISTERED',
};

function renderWorkspace() {
  return render(
    <Workspace
      role="collection-centre"
      demoMode={false}
      onRoleChange={vi.fn()}
      onSignOut={vi.fn()}
      onBackToLanding={vi.fn()}
    />
  );
}

describe('physical donation verification', () => {
  beforeEach(() => {
    apiCall.mockImplementation(async (path: string) => (
      path === '/inventory' ? { items: [registeredLot] } : { items: [] }
    ));
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('submits the physical count and selected condition', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    const quantity = await screen.findByLabelText('Physically counted');
    fireEvent.change(quantity, { target: { value: '10' } });
    expect((quantity as HTMLInputElement).value).toBe('10');
    await user.selectOptions(screen.getByLabelText('Condition'), 'FAIR');
    await user.click(screen.getByRole('button', { name: 'Verify physical stock' }));

    await waitFor(() => {
      expect(apiCall).toHaveBeenCalledWith(
        '/donations/LOT-1/verify',
        'collection-centre',
        'POST',
        { quantity: 10, condition: 'FAIR' }
      );
    });
  });

  it('does not submit a count greater than the registered quantity', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    const quantity = await screen.findByLabelText('Physically counted');
    fireEvent.change(quantity, { target: { value: '13' } });
    await user.click(screen.getByRole('button', { name: 'Verify physical stock' }));

    expect(await screen.findByText(/whole number between 1 and 12/)).toBeTruthy();
    expect(apiCall).not.toHaveBeenCalledWith(
      '/donations/LOT-1/verify',
      'collection-centre',
      'POST',
      expect.anything()
    );
  });
});
