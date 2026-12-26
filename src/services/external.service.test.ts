import axios from 'axios-observable';
import { expect, it, vi } from 'vitest';
import { externalService } from './external.service';

vi.mock('..', () => ({ rootStore: {} }));
vi.mock('./electron.service', () => ({ electronService: {} }));
vi.mock('axios-observable', () => ({ default: { get: vi.fn() } }));

it('requests English item names for stash tabs, nested tabs and character items', () => {
  externalService.getStashTab('Standard', 'currency');
  externalService.getStashTab('Standard', 'folder/child');
  externalService.getCharacter('Witch');

  expect(axios.get).toHaveBeenCalledTimes(3);
  for (const [, config] of vi.mocked(axios.get).mock.calls) {
    expect(config?.headers?.['Accept-Language']).toBe('en-US,en;q=0.9');
  }
});
