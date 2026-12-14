import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { setMockLatency } from '../mocks/backend';

setMockLatency(0);
afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});
