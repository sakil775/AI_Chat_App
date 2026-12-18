import './App.css';
import { GoogleOAuthProvider } from '@react-oauth/google';
import Chat from './components/Chat';

function App() {
  const googleClientId = process.env.REACT_APP_GOOGLE_CLIENT_ID;

  if (!googleClientId) {
    return (
      <div className="app">
        <main className="chat chat--auth">
          <h1>AI Chat</h1>
          <p role="alert">
            Google sign-in is not configured. Set REACT_APP_GOOGLE_CLIENT_ID
            and restart the frontend.
          </p>
        </main>
      </div>
    );
  }

  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <Chat />
    </GoogleOAuthProvider>
  );
}

export default App;
