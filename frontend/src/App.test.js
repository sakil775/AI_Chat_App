import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import axios from 'axios';
import App from './App';

jest.mock('axios');
jest.mock('@react-oauth/google', () => ({
  GoogleOAuthProvider: ({ children }) => children,
  GoogleLogin: ({ onSuccess }) => {
    const React = require('react');
    return React.createElement(
      'button',
      {
        type: 'button',
        onClick: () => onSuccess({ credential: 'valid-test-token' }),
      },
      'Sign in with Google'
    );
  },
}));

beforeEach(() => {
  window.localStorage.clear();
  jest.clearAllMocks();
  axios.get.mockImplementation((url) =>
    url.endsWith('/api/auth/me')
      ? Promise.reject({
          response: { status: 401, data: { error: 'Sign in to continue.' } },
        })
      : Promise.resolve({ data: [] })
  );
  axios.put.mockResolvedValue({});
  axios.delete.mockResolvedValue({});
  axios.post.mockImplementation((url) => {
    if (url.endsWith('/api/auth/google')) {
      return Promise.resolve({
        data: {
          user: {
            id: 'test-user',
            email: 'test@example.com',
            name: 'Test User',
          },
        },
      });
    }

    return Promise.resolve(
      url.endsWith('/api/auth/logout')
        ? {}
        : { data: { reply: 'Saved reply.' } }
    );
  });
});

async function signIn() {
  await screen.findByRole('button', { name: 'Sign in with Google' });
  fireEvent.click(
    screen.getByRole('button', { name: 'Sign in with Google' })
  );
  await screen.findByText('Your conversation will appear here.');
}

test('waits for session restore before showing the sign-in screen', async () => {
  render(<App />);
  await screen.findByRole('button', { name: 'Sign in with Google' });
  expect(
    screen.getByRole('heading', { name: 'AI Chat App' })
  ).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'AI Chat App icon' })).toHaveAttribute(
    'src',
    '/logo.svg'
  );
  expect(
    screen.getByRole('button', { name: 'Sign in with Google' })
  ).toBeInTheDocument();
});

test('explains backend URL and CORS setup when auth requests fail on the network', async () => {
  axios.post.mockImplementation((url) =>
    url.endsWith('/api/auth/google')
      ? Promise.reject({
          code: 'ERR_NETWORK',
          message: 'Network Error',
        })
      : Promise.resolve({})
  );
  render(<App />);

  await screen.findByRole('button', { name: 'Sign in with Google' });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));

  expect(
    await screen.findByText(/set REACT_APP_API_URL to the deployed backend URL/i)
  ).toBeInTheDocument();
});

test('keeps sign-in available without a backend warning when session restore fails', async () => {
  axios.get.mockRejectedValue({
    code: 'ERR_NETWORK',
    message: 'Network Error',
  });

  render(<App />);

  await screen.findByRole('button', { name: 'Sign in with Google' });
  expect(
    screen.queryByRole('alert')
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole('heading', { name: 'AI Chat App' })
  ).toBeInTheDocument();
});

test('shows a loading state while the backend restores the session', async () => {
  let resolveSession;
  axios.get.mockImplementation((url) =>
    url.endsWith('/api/auth/me')
      ? new Promise((resolve) => {
          resolveSession = resolve;
        })
      : Promise.resolve({ data: [] })
  );

  render(<App />);

  expect(screen.getByRole('status')).toHaveTextContent(
    'Restoring your session...'
  );
  expect(
    screen.queryByRole('button', { name: 'Sign in with Google' })
  ).not.toBeInTheDocument();

  await act(async () => {
    resolveSession({
      data: {
        user: {
          id: 'test-user',
          email: 'test@example.com',
          name: 'Test User',
        },
      },
    });
  });
  await screen.findByText('Your conversation will appear here.');
});

test('restores the signed-in user from the backend session after reload', async () => {
  const user = {
    id: 'test-user',
    email: 'test@example.com',
    name: 'Test User',
  };
  axios.get.mockImplementation((url) =>
    url.endsWith('/api/auth/me')
      ? Promise.resolve({ data: { user } })
      : Promise.resolve({ data: [] })
  );

  const view = render(<App />);
  await screen.findByText('Your conversation will appear here.');
  expect(
    screen.queryByRole('button', { name: 'Sign in with Google' })
  ).not.toBeInTheDocument();
  view.unmount();

  render(<App />);
  await screen.findByText('Your conversation will appear here.');
  expect(
    screen.queryByRole('button', { name: 'Sign in with Google' })
  ).not.toBeInTheDocument();
  expect(axios.get).toHaveBeenCalledWith(
    'http://localhost:5000/api/auth/me',
    { withCredentials: true }
  );
});

test('mobile menu keeps sign-out in the header', async () => {
  render(<App />);
  await signIn();

  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));

  const menu = screen.getByRole('complementary', { name: 'Chat menu' });
  expect(
    screen.queryByRole('button', { name: 'Open menu' })
  ).not.toBeInTheDocument();
  const closeButton = within(menu).getByRole('button', { name: 'Close menu' });
  expect(
    within(menu).getByRole('button', { name: /\+ new chat/i })
  ).toBeInTheDocument();
  expect(
    within(menu).getByRole('navigation', { name: 'Chat history' })
  ).toBeInTheDocument();
  expect(
    within(menu).getByRole('button', { name: /switch to night mode/i })
  ).toBeInTheDocument();
  expect(
    within(menu).queryByRole('button', { name: 'Sign out' })
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();

  fireEvent.click(closeButton);

  expect(
    screen.getByRole('button', { name: 'Open menu' })
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Close menu' })
  ).not.toBeInTheDocument();
});

test('toggles and remembers the selected theme', async () => {
  const { unmount } = render(<App />);
  await signIn();

  fireEvent.click(screen.getByRole('button', { name: /switch to night mode/i }));
  expect(screen.getByTestId('app')).toHaveAttribute('data-theme', 'dark');
  expect(window.localStorage.getItem('chat-theme')).toBe('dark');

  unmount();
  render(<App />);
  await signIn();
  expect(screen.getByTestId('app')).toHaveAttribute('data-theme', 'dark');
});

test('sends a message and displays the AI response', async () => {
  axios.post.mockImplementation((url) =>
    url.endsWith('/api/auth/google')
      ? Promise.resolve({
          data: {
            user: {
              id: 'test-user',
              email: 'test@example.com',
              name: 'Test User',
            },
          },
        })
      : Promise.resolve({ data: { reply: 'Hello there.' } })
  );
  render(<App />);
  await signIn();

  fireEvent.change(screen.getByLabelText(/type a message/i), {
    target: { value: '  Hello  ' },
  });
  fireEvent.click(screen.getByRole('button', { name: /send/i }));

  expect(await screen.findByText('Hello there.')).toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(
    'http://localhost:5000/api/chat',
    { message: 'Hello' },
    {
      withCredentials: true,
      timeout: 35000,
    }
  );
  expect(axios.post).toHaveBeenCalledWith(
    'http://localhost:5000/api/auth/google',
    { credential: 'valid-test-token' },
    { withCredentials: true }
  );
  expect(axios.put).toHaveBeenCalledTimes(2);
});

test('renders assistant Markdown without interpreting raw HTML', async () => {
  const reply = [
    '## Quick Recap',
    '',
    '**Groq AI model** lets you run models through an API.',
    '',
    '| Item | Meaning |',
    '| --- | --- |',
    '| SDK | `groq` |',
    '',
    '- Add an API key',
    '- Test a prompt',
    '',
    '```bash',
    'pip install groq',
    '```',
    '',
    '<img src="x" onerror="alert(1)">',
  ].join('\n');
  axios.post.mockImplementation((url) =>
    url.endsWith('/api/auth/google')
      ? Promise.resolve({
          data: {
            user: {
              id: 'test-user',
              email: 'test@example.com',
              name: 'Test User',
            },
          },
        })
      : Promise.resolve({ data: { reply } })
  );
  render(<App />);
  await signIn();

  fireEvent.change(screen.getByLabelText(/type a message/i), {
    target: { value: 'How do I set up Groq?' },
  });
  fireEvent.click(screen.getByRole('button', { name: /send/i }));

  expect(
    await screen.findByRole('heading', { name: 'Quick Recap' })
  ).toBeInTheDocument();
  expect(screen.getByText('Groq AI model')).toBeInTheDocument();
  expect(screen.getByRole('table')).toBeInTheDocument();
  expect(screen.getByText('pip install groq')).toBeInTheDocument();
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  expect(screen.getByText(/<img src="x"/)).toBeInTheDocument();
});

test('copies each message and confirms the copied message', async () => {
  const writeText = jest.fn().mockResolvedValue();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
  axios.post.mockImplementation((url) =>
    url.endsWith('/api/auth/google')
      ? Promise.resolve({
          data: {
            user: {
              id: 'test-user',
              email: 'test@example.com',
              name: 'Test User',
            },
          },
        })
      : Promise.resolve({ data: { reply: 'AI response to copy.' } })
  );
  render(<App />);
  await signIn();

  fireEvent.change(screen.getByLabelText(/type a message/i), {
    target: { value: 'User message to copy.' },
  });
  fireEvent.click(screen.getByRole('button', { name: /send/i }));
  await screen.findByText('AI response to copy.');

  fireEvent.click(screen.getByRole('button', { name: 'Copy You message' }));
  expect(
    await screen.findByRole('button', { name: 'Copied You message' })
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Copy AI message' }));
  expect(
    await screen.findByRole('button', { name: 'Copied AI message' })
  ).toBeInTheDocument();
  expect(writeText).toHaveBeenNthCalledWith(1, 'User message to copy.');
  expect(writeText).toHaveBeenNthCalledWith(2, 'AI response to copy.');
});

test('starts a new chat and reopens a saved conversation', async () => {
  render(<App />);
  await signIn();

  fireEvent.change(screen.getByLabelText(/type a message/i), {
    target: { value: 'Remember this chat' },
  });
  fireEvent.click(screen.getByRole('button', { name: /send/i }));
  expect(await screen.findByText('Saved reply.')).toBeInTheDocument();
  await waitFor(() => {
    expect(
      screen.getByRole('button', { name: /\+ new chat/i })
    ).toBeEnabled();
  });

  fireEvent.click(screen.getByRole('button', { name: /\+ new chat/i }));
  expect(
    screen.getByText('Your conversation will appear here.')
  ).toBeInTheDocument();

  fireEvent.click(
    screen.getByRole('button', { name: 'Remember this chat' })
  );
  expect(screen.getByText('Saved reply.')).toBeInTheDocument();
});

test('shows a delete button for a saved chat and deletes it', async () => {
  const confirmSpy = jest
    .spyOn(window, 'confirm')
    .mockReturnValue(true);
  axios.get.mockImplementation((url) =>
    url.endsWith('/api/auth/me')
      ? Promise.reject({
          response: { status: 401, data: { error: 'Sign in to continue.' } },
        })
      : Promise.resolve({
          data: [
            {
              id: 'chat-one',
              title: 'Chat to delete',
              messages: [{ role: 'You', text: 'Chat to delete' }],
              updatedAt: 1,
            },
          ],
        })
  );
  render(<App />);
  await screen.findByRole('button', { name: 'Sign in with Google' });
  fireEvent.click(
    screen.getByRole('button', { name: 'Sign in with Google' })
  );

  await screen.findByRole('button', { name: 'Delete Chat to delete' });
  fireEvent.click(
    screen.getByRole('button', { name: 'Delete Chat to delete' })
  );

  expect(window.confirm).toHaveBeenCalledWith(
    'Delete "Chat to delete"? This cannot be undone.'
  );
  await waitFor(() => {
    expect(screen.queryByText('Chat to delete')).not.toBeInTheDocument();
  });
  expect(axios.delete).toHaveBeenCalledWith(
    'http://localhost:5000/api/conversations/chat-one',
    { withCredentials: true }
  );
  confirmSpy.mockRestore();
});

test('keeps a chat when the user cancels the delete confirmation', async () => {
  const confirmSpy = jest
    .spyOn(window, 'confirm')
    .mockReturnValue(false);
  axios.get.mockImplementation((url) =>
    url.endsWith('/api/auth/me')
      ? Promise.reject({
          response: { status: 401, data: { error: 'Sign in to continue.' } },
        })
      : Promise.resolve({
          data: [
            {
              id: 'chat-one',
              title: 'Keep this chat',
              messages: [{ role: 'You', text: 'Keep this chat' }],
              updatedAt: 1,
            },
          ],
        })
  );
  render(<App />);
  await screen.findByRole('button', { name: 'Sign in with Google' });
  fireEvent.click(
    screen.getByRole('button', { name: 'Sign in with Google' })
  );

  fireEvent.click(
    await screen.findByRole('button', { name: 'Delete Keep this chat' })
  );

  expect(window.confirm).toHaveBeenCalledWith(
    'Delete "Keep this chat"? This cannot be undone.'
  );
  expect(
    screen.getByRole('button', { name: 'Keep this chat' })
  ).toBeInTheDocument();
  expect(axios.delete).not.toHaveBeenCalled();
  confirmSpy.mockRestore();
});

test('offers browser history import into the signed-in account', async () => {
  window.localStorage.setItem(
    'chat-conversations',
    JSON.stringify([
      {
        id: 'legacy-chat',
        title: 'Old chat',
        messages: [{ role: 'You', text: 'Old chat' }],
        updatedAt: 1,
      },
    ])
  );
  render(<App />);
  await signIn();

  fireEvent.click(screen.getByRole('button', { name: 'Import chats' }));

  expect(await screen.findByRole('button', { name: 'Old chat' })).toBeInTheDocument();
  expect(axios.put).toHaveBeenCalledWith(
    'http://localhost:5000/api/conversations/legacy-chat',
    expect.objectContaining({ title: 'Old chat' }),
    { withCredentials: true }
  );
  expect(window.localStorage.getItem('chat-conversations')).toBeNull();
});

test('clears the session cookie when signing out', async () => {
  render(<App />);
  await signIn();

  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

  await screen.findByRole('button', { name: 'Sign in with Google' });
  expect(axios.post).toHaveBeenCalledWith(
    'http://localhost:5000/api/auth/logout',
    {},
    { withCredentials: true }
  );
});
