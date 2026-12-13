import { useEffect, useState } from 'react';
import axios from 'axios';

const API_URL =
  process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5000');
const CHATS_STORAGE_KEY = 'chat-conversations';

function loadConversations() {
  const savedChats = window.localStorage.getItem(CHATS_STORAGE_KEY);
  if (!savedChats) {
    return [];
  }

  try {
    const conversations = JSON.parse(savedChats);
    if (!Array.isArray(conversations)) {
      throw new Error('Saved chat history is not a list.');
    }

    return conversations
      .filter(
        (conversation) =>
          conversation &&
          typeof conversation.id === 'string' &&
          typeof conversation.title === 'string' &&
          Array.isArray(conversation.messages)
      )
      .sort((first, second) => second.updatedAt - first.updatedAt);
  } catch (loadError) {
    console.error('Could not load saved chat history:', loadError);
    return [];
  }
}

function createConversationId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getConversationTitle(text) {
  const title = text.trim();
  return title.length > 36 ? `${title.slice(0, 36)}...` : title;
}

function Chat() {
  const [message, setMessage] = useState('');
  const [conversations, setConversations] = useState(loadConversations);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [activeConversationId, setActiveConversationId] = useState(() => {
    const savedConversations = loadConversations();
    return savedConversations[0]?.id || null;
  });
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [theme, setTheme] = useState(() =>
    window.localStorage.getItem('chat-theme') === 'dark' ? 'dark' : 'light'
  );

  const activeConversation =
    conversations.find(
      (conversation) => conversation.id === activeConversationId
    ) || null;
  const messages = activeConversation?.messages || [];

  useEffect(() => {
    window.localStorage.setItem(
      CHATS_STORAGE_KEY,
      JSON.stringify(conversations)
    );
  }, [conversations]);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    window.localStorage.setItem('chat-theme', nextTheme);
  };

  const startNewChat = () => {
    setActiveConversationId(null);
    setMessage('');
    setError('');
  };

  const selectConversation = (conversationId) => {
    setActiveConversationId(conversationId);
    setOpenMenuId(null);
    setMessage('');
    setError('');
  };

  const toggleConversationMenu = (conversationId) => {
    setOpenMenuId((currentId) =>
      currentId === conversationId ? null : conversationId
    );
  };

  const deleteConversation = (conversationId) => {
    setConversations((currentConversations) =>
      currentConversations.filter(
        (conversation) => conversation.id !== conversationId
      )
    );

    if (activeConversationId === conversationId) {
      setActiveConversationId(null);
      setMessage('');
      setError('');
    }

    setOpenMenuId(null);
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = message.trim();

    if (!text || isSending) {
      return;
    }

    const currentConversation = conversations.find(
      (conversation) => conversation.id === activeConversationId
    );
    const conversationId =
      currentConversation?.id || createConversationId();
    const timestamp = Date.now();

    if (currentConversation) {
      setConversations((currentConversations) =>
        currentConversations
          .map((conversation) =>
            conversation.id === conversationId
              ? {
                  ...conversation,
                  messages: [...conversation.messages, { role: 'You', text }],
                  updatedAt: timestamp,
                }
              : conversation
          )
          .sort((first, second) => second.updatedAt - first.updatedAt)
      );
    } else {
      setConversations((currentConversations) => [
        {
          id: conversationId,
          title: getConversationTitle(text),
          messages: [{ role: 'You', text }],
          updatedAt: timestamp,
        },
        ...currentConversations,
      ]);
      setActiveConversationId(conversationId);
    }

    setMessage('');
    setError('');
    setIsSending(true);

    try {
      const response = await axios.post(
        `${API_URL}/api/chat`,
        { message: text },
        { timeout: 35000 }
      );

      if (typeof response.data.reply !== 'string' || !response.data.reply.trim()) {
        throw new Error('The chat service returned an empty response.');
      }

      setConversations((currentConversations) =>
        currentConversations
          .map((conversation) =>
            conversation.id === conversationId
              ? {
                  ...conversation,
                  messages: [
                    ...conversation.messages,
                    { role: 'AI', text: response.data.reply },
                  ],
                  updatedAt: Date.now(),
                }
              : conversation
          )
          .sort((first, second) => second.updatedAt - first.updatedAt)
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
          requestError.message ||
          'Unable to send your message. Please try again.'
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="app" data-theme={theme}>
      <aside className="chat-sidebar">
        <button
          className="chat-sidebar__new"
          type="button"
          onClick={startNewChat}
          disabled={isSending}
        >
          + New chat
        </button>
        <nav className="chat-sidebar__history" aria-label="Chat history">
          <h2>Recent chats</h2>
          {conversations.length === 0 ? (
            <p className="chat-sidebar__empty">No previous chats yet.</p>
          ) : (
            <ul className="chat-sidebar__list">
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <div className="chat-sidebar__row">
                    <button
                      className={`chat-sidebar__item${
                        conversation.id === activeConversationId
                          ? ' chat-sidebar__item--active'
                          : ''
                      }`}
                      type="button"
                      onClick={() => selectConversation(conversation.id)}
                      disabled={isSending}
                      aria-current={
                        conversation.id === activeConversationId
                          ? 'page'
                          : undefined
                      }
                      title={conversation.title}
                    >
                      {conversation.title}
                    </button>
                    <button
                      className="chat-sidebar__menu-button"
                      type="button"
                      onClick={() => toggleConversationMenu(conversation.id)}
                      disabled={isSending}
                      aria-label={`Options for ${conversation.title}`}
                      aria-expanded={openMenuId === conversation.id}
                    >
                      <span aria-hidden="true">&#8942;</span>
                    </button>
                    {openMenuId === conversation.id && (
                      <div className="chat-sidebar__menu">
                        <button
                          className="chat-sidebar__delete"
                          type="button"
                          onClick={() => deleteConversation(conversation.id)}
                          aria-label={`Delete ${conversation.title}`}
                          title="Delete chat"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            width="18"
                            height="18"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M3 6h18" />
                            <path d="M8 6V4h8v2" />
                            <path d="M19 6l-1 14H6L5 6" />
                            <path d="M10 11v5M14 11v5" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </nav>
        <button
          className="chat-sidebar__theme-toggle"
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'day' : 'night'} mode`}
          aria-pressed={theme === 'dark'}
        >
          {theme === 'dark' ? 'Day mode' : 'Night mode'}
        </button>
      </aside>
      <main className="chat">
        <header className="chat__header">
          <div>
            <h1>AI Chat</h1>
            <p>Ask a question to get started.</p>
          </div>
        </header>

        <section
          className="chat__messages"
          aria-label="Conversation"
          aria-live="polite"
        >
          {messages.length === 0 && (
            <p className="chat__empty">Your conversation will appear here.</p>
          )}
          {messages.map((item, index) => (
            <article
              className={`chat__message chat__message--${item.role.toLowerCase()}`}
              key={`${index}-${item.role}`}
            >
              <strong>{item.role}</strong>
              <p>{item.text}</p>
            </article>
          ))}
          {isSending && <p className="chat__status">AI is thinking...</p>}
        </section>

        {error && (
          <p className="chat__error" role="alert">
            {error}
          </p>
        )}

        <form className="chat__form" onSubmit={sendMessage}>
          <label className="chat__sr-only" htmlFor="chat-message">
            Type a message
          </label>
          <input
            id="chat-message"
            type="text"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Type a message..."
            autoComplete="off"
            maxLength={4000}
            disabled={isSending}
          />
          <button type="submit" disabled={isSending || !message.trim()}>
            {isSending ? 'Sending...' : 'Send'}
          </button>
        </form>
      </main>
    </div>
  );
}

export default Chat;
