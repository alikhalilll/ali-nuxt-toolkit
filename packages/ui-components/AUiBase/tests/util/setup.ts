import { afterEach } from 'vitest';

afterEach(() => {
  // Force a clean DOM + reset module-level singletons (focus scope stack,
  // dismissable layer stack) between tests — otherwise each test inherits
  // elements + pointer-event listeners from the previous one.
  document.body.innerHTML = '';
});
