import { useEffect, useState } from 'react';
import axios from 'axios';
import { GoogleLogin } from '@react-oauth/google';
import Markdown from 'markdown-to-jsx';

const API_URL =
  process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5000');
const CHATS_STORAGE_KEY = 'chat-conversations';
const MARKDOWN_OPTIONS = { disableParsingRawHTML: true };

function getRequestErrorMessage(requestError, fallback) {
  if (requestError.response?.data?.error) {
    return requestError.response.data.error;
  }

  if (
    requestError.code === 'ERR_NETWORK' ||
    requestError.message === 'Network Error'
  ) {
    return 'Could not reach the backend. In Vercel, set REACT_APP_API_URL to the deployed backend URL and FRONTEND_ORIGIN to this frontend’s exact URL, then redeploy both projects.';
  }

  return requestError.message || fallback;
}

function loadLocalConversations() {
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

function getAuthConfig() {
  return { withCredentials: true };
}

function Chat() {
  const [message, setMessage] = useState('');
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [user, setUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedMessageKey, setCopiedMessageKey] = useState(null);
  const [theme, setTheme] = useState(() =>
    window.localStorage.getItem('chat-theme') === 'dark' ? 'dark' : 'light'
  );

  const activeConversation =
    conversations.find(
      (conversation) => conversation.id === activeConversationId
    ) || null;
  const messages = activeConversation?.messages || [];

  const copyMessage = async (text, messageKey) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageKey(messageKey);
    } catch {
      setError(
        'Could not copy this message. Check clipboard permissions and try again.'
      );
    }
  };

  useEffect(() => {
    let isCurrent = true;
    let restoredUser = null;

    const restoreSession = async () => {
      try {
        const response = await axios.get(
          `${API_URL}/api/auth/me`,
          getAuthConfig()
        );
        restoredUser = response.data?.user || null;
        if (isCurrent) {
          setUser(restoredUser);
        }
      } catch {
        if (isCurrent) {
          setUser(null);
        }
      } finally {
        if (isCurrent) {
          setIsAuthLoading(false);
          if (!restoredUser) {
            setIsLoadingConversations(false);
          }
        }
      }
    };

    restoreSession();
    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    if (!isMobileMenuOpen) {
      return undefined;
    }

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isMobileMenuOpen]);

  useEffect(() => {
    if (!user) {
      return undefined;
    }

    let isCurrent = true;
    const loadUserConversations = async () => {
      setIsLoadingConversations(true);
      setError('');

      try {
        const response = await axios.get(
          `${API_URL}/api/conversations`,
          getAuthConfig()
        );
        if (!isCurrent) {
          return;
        }

        const savedConversations = Array.isArray(response.data)
          ? response.data
          : [];
        if (savedConversations.length === 0) {
          setPendingImport(loadLocalConversations());
          setConversations([]);
          setActiveConversationId(null);
        } else {
          setPendingImport([]);
          setConversations(savedConversations);
          setActiveConversationId(savedConversations[0].id);
        }
      } catch (requestError) {
        if (isCurrent) {
          setError(
            requestError.response?.data?.error ||
              requestError.message ||
              'Unable to load your saved chats.'
          );
        }
      } finally {
        if (isCurrent) {
          setIsLoadingConversations(false);
        }
      }
    };

    loadUserConversations();
    return () => {
      isCurrent = false;
    };
  }, [user]);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    window.localStorage.setItem('chat-theme', nextTheme);
    setIsMobileMenuOpen(false);
  };

  const startNewChat = () => {
    setActiveConversationId(null);
    setMessage('');
    setError('');
    setIsMobileMenuOpen(false);
  };

  const selectConversation = (conversationId) => {
    setActiveConversationId(conversationId);
    setMessage('');
    setError('');
    setIsMobileMenuOpen(false);
  };

  const deleteConversation = (conversationId) => {
    const conversation = conversations.find(
      (item) => item.id === conversationId
    );
    if (
      !conversation ||
      !window.confirm(`Delete "${conversation.title}"? This cannot be undone.`)
    ) {
      return;
    }

    axios
      .delete(
        `${API_URL}/api/conversations/${encodeURIComponent(conversationId)}`,
        getAuthConfig()
      )
      .then(() => {
        setConversations((currentConversations) =>
          currentConversations.filter(
            (conversation) => conversation.id !== conversationId
          )
        );

        if (activeConversationId === conversationId) {
          setActiveConversationId(null);
          setMessage('');
        }
        setIsMobileMenuOpen(false);
      })
      .catch((requestError) => {
        setError(
          getRequestErrorMessage(requestError, 'Unable to delete this chat.')
        );
      });
  };

  const importLocalConversations = async () => {
    setError('');
    setIsLoadingConversations(true);
    try {
      for (const conversation of pendingImport) {
        await axios.put(
          `${API_URL}/api/conversations/${encodeURIComponent(conversation.id)}`,
          conversation,
          getAuthConfig()
        );
      }

      setConversations(pendingImport);
      setActiveConversationId(pendingImport[0]?.id || null);
      setPendingImport([]);
      window.localStorage.removeItem(CHATS_STORAGE_KEY);
    } catch (requestError) {
      setError(
        getRequestErrorMessage(
          requestError,
          'Unable to import chats saved in this browser.'
        )
      );
    } finally {
      setIsLoadingConversations(false);
    }
  };

  const continueWithoutImporting = () => {
    setPendingImport([]);
  };

  const signOut = async () => {
    try {
      await axios.post(
        `${API_URL}/api/auth/logout`,
        {},
        getAuthConfig()
      );
      setUser(null);
      setConversations([]);
      setActiveConversationId(null);
      setPendingImport([]);
      setError('');
      setIsMobileMenuOpen(false);
    } catch (requestError) {
      setError(
        getRequestErrorMessage(requestError, 'Unable to sign out.')
      );
    }
  };

  const handleGoogleSignIn = async (response) => {
    if (!response.credential) {
      setError('Google did not return a sign-in credential.');
      return;
    }

    setError('');
    try {
      const loginResponse = await axios.post(
        `${API_URL}/api/auth/google`,
        { credential: response.credential },
        getAuthConfig()
      );
      if (!loginResponse.data?.user?.id) {
        throw new Error('The server did not return a valid user session.');
      }

      setIsLoadingConversations(true);
      setUser(loginResponse.data.user);
      setIsMobileMenuOpen(false);
    } catch (requestError) {
      setError(
        getRequestErrorMessage(requestError, 'Unable to sign in.')
      );
    }
  };

  const handleGoogleSignInError = () => {
    setError('Google sign-in failed. Please try again.');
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
    const updatedConversation = currentConversation
      ? {
          ...currentConversation,
          messages: [...currentConversation.messages, { role: 'You', text }],
          updatedAt: timestamp,
        }
      : {
          id: conversationId,
          title: getConversationTitle(text),
          messages: [{ role: 'You', text }],
          updatedAt: timestamp,
        };

    setConversations((currentConversations) =>
      [
        updatedConversation,
        ...currentConversations.filter(
          (conversation) => conversation.id !== conversationId
        ),
      ].sort((first, second) => second.updatedAt - first.updatedAt)
    );
    if (!currentConversation) {
      setActiveConversationId(conversationId);
    }

    setMessage('');
    setError('');
    setIsSending(true);

    try {
      await axios.put(
        `${API_URL}/api/conversations/${encodeURIComponent(conversationId)}`,
        updatedConversation,
        getAuthConfig()
      );

      const response = await axios.post(
        `${API_URL}/api/chat`,
        { message: text },
        { ...getAuthConfig(), timeout: 35000 }
      );

      if (typeof response.data.reply !== 'string' || !response.data.reply.trim()) {
        throw new Error('The chat service returned an empty response.');
      }

      const completedConversation = {
        ...updatedConversation,
        messages: [
          ...updatedConversation.messages,
          { role: 'AI', text: response.data.reply },
        ],
        updatedAt: Date.now(),
      };
      setConversations((currentConversations) =>
        [
          completedConversation,
          ...currentConversations.filter(
            (conversation) => conversation.id !== conversationId
          ),
        ].sort((first, second) => second.updatedAt - first.updatedAt)
      );
      await axios.put(
        `${API_URL}/api/conversations/${encodeURIComponent(conversationId)}`,
        completedConversation,
        getAuthConfig()
      );
    } catch (requestError) {
      setError(
        getRequestErrorMessage(
          requestError,
          'Unable to send your message. Please try again.'
        )
      );
    } finally {
      setIsSending(false);
    }
  };

  if (isAuthLoading || (user && isLoadingConversations)) {
    return (
      <div className="app" data-theme={theme}>
        <main className="chat chat--auth">
          <p role="status">
            {isAuthLoading
              ? 'Restoring your session...'
              : 'Loading your saved chats...'}
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="app" data-theme={theme} data-testid="app">
      {isMobileMenuOpen && (
        <button
          className="chat__menu-backdrop"
          type="button"
          aria-label="Close menu"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}
      {!user ? (
        <main className="chat chat--auth">
          <img
            className="chat__app-icon"
            src={`${process.env.PUBLIC_URL}/logo.svg`}
            alt="AI Chat App icon"
          />
          <h1>AI Chat App</h1>
          <p>Sign in with Google to access your saved conversations.</p>
          {error && (
            <p className="chat__error" role="alert">
              {error}
            </p>
          )}
          <GoogleLogin
            onSuccess={handleGoogleSignIn}
            onError={handleGoogleSignInError}
          />
        </main>
      ) : (
        <>
          <aside
            id="mobile-chat-menu"
            className={`chat-sidebar${
              isMobileMenuOpen ? ' chat-sidebar--open' : ''
            }`}
            aria-label="Chat menu"
          >
            {isMobileMenuOpen && (
              <button
                className="chat-sidebar__close"
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Close menu"
                title="Close menu"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            )}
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
                          className="chat-sidebar__delete"
                          type="button"
                          onClick={() => deleteConversation(conversation.id)}
                          disabled={isSending}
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
                <h1>AI Chat App</h1>
                <p>Ask a question to get started.</p>
              </div>
              <div className="chat__header-actions">
                {!isMobileMenuOpen && (
                  <button
                    className="chat__mobile-menu-toggle"
                    type="button"
                    onClick={() => setIsMobileMenuOpen(true)}
                    aria-label="Open menu"
                    aria-expanded="false"
                    aria-controls="mobile-chat-menu"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      width="22"
                      height="22"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="M4 6h16M4 12h16M4 18h16" />
                    </svg>
                  </button>
                )}
                <button
                  className="chat__sign-out"
                  type="button"
                  onClick={signOut}
                  disabled={isSending || isLoadingConversations}
                >
                  Sign out
                </button>
              </div>
            </header>

            {pendingImport.length > 0 && (
              <div className="chat__import-notice">
                <p>
                  Found {pendingImport.length} chat
                  {pendingImport.length === 1 ? '' : 's'} saved in this browser.
                  Import them into this Google account?
                </p>
                <button
                  type="button"
                  onClick={importLocalConversations}
                  disabled={isLoadingConversations}
                >
                  Import chats
                </button>
                <button type="button" onClick={continueWithoutImporting}>
                  Keep them on this device
                </button>
              </div>
            )}

            <section
              className="chat__messages"
              aria-label="Conversation"
              aria-live="polite"
            >
              {isLoadingConversations ? (
                <p className="chat__empty">Loading your saved chats...</p>
              ) : messages.length === 0 ? (
                <p className="chat__empty">
                  Your conversation will appear here.
                </p>
              ) : null}
              {messages.map((item, index) => {
                const messageKey = `${activeConversationId}-${index}-${item.role}`;
                const isCopied = copiedMessageKey === messageKey;

                return (
                  <article
                    className={`chat__message chat__message--${item.role.toLowerCase()}`}
                    key={`${index}-${item.role}`}
                  >
                    <div className="chat__message-header">
                      <strong>{item.role}</strong>
                      <button
                        className="chat__message-copy"
                        type="button"
                        aria-label={`${isCopied ? 'Copied' : 'Copy'} ${item.role} message`}
                        title={isCopied ? 'Copied' : 'Copy message'}
                        onClick={() => copyMessage(item.text, messageKey)}
                      >
                        {isCopied ? (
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
                            <path d="m5 12 4 4L19 6" />
                          </svg>
                        ) : (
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
                            <rect x="8" y="8" width="13" height="13" rx="2" />
                            <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
                          </svg>
                        )}
                      </button>
                    </div>
                    <div className="chat__message-content">
                      {item.role.toLowerCase() === 'ai' ? (
                        <Markdown options={MARKDOWN_OPTIONS}>
                          {item.text}
                        </Markdown>
                      ) : (
                        <p>{item.text}</p>
                      )}
                    </div>
                  </article>
                );
              })}
              {isSending && (
                <p className="chat__status">AI is thinking...</p>
              )}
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
                disabled={
                  isSending || isLoadingConversations || !!pendingImport.length
                }
              />
              <button
                type="submit"
                disabled={
                  isSending ||
                  isLoadingConversations ||
                  !!pendingImport.length ||
                  !message.trim()
                }
              >
                {isSending ? 'Sending...' : 'Send'}
              </button>
            </form>
          </main>
        </>
      )}
    </div>
  );
}

export default Chat;
