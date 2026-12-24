const mockConfirm = jest.fn((_ask: unknown) => Promise.resolve(false));
jest.mock('react', () => ({ ...jest.requireActual('react'), useState: (init: unknown) => [typeof init === 'function' ? init() : init, () => {}] }));
jest.mock('./ConfirmSheet', () => ({ useConfirm: () => mockConfirm }));
jest.mock('./uiStrings', () => ({ useUiStrings: () => ({ cancel: 'Cancel', keepEditing: 'Keep editing' }) }));
let mockSession: { credentialSiteUrl: string | null; credential: { userLogin: string } | null };
jest.mock('../session/sessionStore', () => ({ sessionStore: { getState: () => mockSession } }));

import { useLeaveGuard, type UsePreventRemove } from './useDraft';

const ana = { credentialSiteUrl: 'https://a.test', credential: { userLogin: 'ana' } };
const guest = { credentialSiteUrl: null, credential: null };
const allow = jest.fn();
let back: ((e: { repeat: () => void }) => void) | undefined;
const usePreventRemove: UsePreventRemove = (_on, cb) => {
  back = cb;
  return allow;
};
const open = (session: typeof mockSession) => {
  jest.clearAllMocks();
  mockSession = session;
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useLeaveGuard(usePreventRemove, true);
};

it.each([
  ['the same member', ana, ana],
  ['a guest who signed in meanwhile', guest, ana],
])('%s is asked, and stays unless they discard', async (_name, opened, now) => {
  open(opened);
  mockSession = now;
  const repeat = jest.fn();
  back?.({ repeat });
  await Promise.resolve();
  expect(mockConfirm).toHaveBeenCalledTimes(1);
  expect(repeat).not.toHaveBeenCalled();
});

it.each([
  ['signed out', guest],
  ['another site', { ...ana, credentialSiteUrl: 'https://b.test' }],
  ['another member', { ...ana, credential: { userLogin: 'ben' } }],
])('%s: the page closes without a question', (_name, now) => {
  open(ana);
  mockSession = now;
  const repeat = jest.fn();
  back?.({ repeat });
  expect(mockConfirm).not.toHaveBeenCalled();
  expect(allow).toHaveBeenCalledTimes(1);
  expect(repeat).toHaveBeenCalledTimes(1);
});

it('a page with its own words offers Cancel, not Keep editing', () => {
  open(ana);
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useLeaveGuard(usePreventRemove, true, { title: 'Leave the quiz?', message: 'The clock keeps running.', confirmLabel: 'Leave' });
  back?.({ repeat: jest.fn() });
  expect(mockConfirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Leave the quiz?', confirmLabel: 'Leave', cancelLabel: 'Cancel' }));
});
