import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from './App';

jest.mock('axios');

beforeEach(() => {
  window.localStorage.clear();
});

test('renders the chat interface', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: /ai chat/i })).toBeInTheDocument();
});

test('toggles and remembers the selected theme', () => {
  const { unmount } = render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /switch to night mode/i }));
  expect(screen.getByRole('main').parentElement).toHaveAttribute(
    'data-theme',
    'dark'
  );
  expect(window.localStorage.getItem('chat-theme')).toBe('dark');

  unmount();
  render(<App />);
  expect(screen.getByRole('main').parentElement).toHaveAttribute(
    'data-theme',
    'dark'
  );
});

test('sends a message and displays the AI response', async () => {
  axios.post.mockResolvedValue({ data: { reply: 'Hello there.' } });
  render(<App />);

  fireEvent.change(screen.getByLabelText(/type a message/i), {
    target: { value: '  Hello  ' },
  });
  fireEvent.click(screen.getByRole('button', { name: /send/i }));

  expect(await screen.findByText('Hello there.')).toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(
    'http://localhost:5000/api/chat',
    { message: 'Hello' },
    { timeout: 35000 }
  );
});

test('starts a new chat and reopens a saved conversation', async () => {
  axios.post.mockResolvedValue({ data: { reply: 'Saved reply.' } });
  render(<App />);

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

test('deletes a saved chat from its options menu', async () => {
  window.localStorage.setItem(
    'chat-conversations',
    JSON.stringify([
      {
        id: 'chat-one',
        title: 'Chat to delete',
        messages: [{ role: 'You', text: 'Chat to delete' }],
        updatedAt: 1,
      },
    ])
  );
  render(<App />);

  fireEvent.click(
    screen.getByRole('button', { name: 'Options for Chat to delete' })
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Delete Chat to delete' })
  );

  await waitFor(() => {
    expect(screen.queryByText('Chat to delete')).not.toBeInTheDocument();
  });
  expect(window.localStorage.getItem('chat-conversations')).toBe('[]');
});
