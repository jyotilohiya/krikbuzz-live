import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLiveMatch } from '../context/LiveMatchContext';

export default function ChatPage() {
  const { isAuthenticated, user } = useAuth();
  const { subscribeToChat } = useLiveMatch();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [newMsgNotice, setNewMsgNotice] = useState(false);

  const listRef = useRef(null);

  useEffect(() => {
    api
      .getChatMessages('demo')
      .then((res) => setMessages(res.messages || []))
      .catch((err) => setError(err.message || 'Failed to load chat history.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToChat((incoming) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [...prev, incoming];
      });
      setNewMsgNotice(true);
      setTimeout(() => setNewMsgNotice(false), 2500);
    });
    return unsubscribe;
  }, [subscribeToChat]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  async function handleSend(e) {
    e.preventDefault();
    if (!text.trim() || sending) return;

    setSending(true);
    setError('');
    try {
      const res = await api.postChatMessage('demo', text.trim());
      setText('');
      if (res.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
      }
    } catch (err) {
      setError(err.message || 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-white sm:text-3xl">
            <MessageSquare className="h-7 w-7 text-emerald-400" />
            Live Fan Chat
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Moderated by Gemini AI • Max 5 messages per 10 seconds.
          </p>
        </div>

        {newMsgNotice && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
            <Bell className="h-3.5 w-3.5" />
            New message received
          </div>
        )}
      </div>

      <div className="flex h-[520px] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0F172A] shadow-xl">
        {/* Message Feed */}
        <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-5">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-400">Loading fan chat...</p>
          ) : messages.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              No messages yet. Start cheering for your team!
            </p>
          ) : (
            messages.map((m) => {
              const isSelf = user && m.userId === user.id;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                      isSelf
                        ? 'bg-emerald-500/20 text-emerald-50 ring-1 ring-emerald-500/30'
                        : 'bg-[#0B1120] text-slate-200 ring-1 ring-slate-800'
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-400">
                      <span className="font-bold text-emerald-400">{m.username}</span>
                      <span>•</span>
                      <span>
                        {new Date(m.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="break-words">{m.text}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 border-t border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-300"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Composer */}
        <div className="border-t border-slate-800 bg-[#0B1120] p-4">
          {isAuthenticated ? (
            <form onSubmit={handleSend} className="flex gap-2.5">
              <label htmlFor="chat-input" className="sr-only">
                Chat message
              </label>
              <input
                id="chat-input"
                type="text"
                maxLength={400}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Share your reaction to the match..."
                className="flex-1 rounded-xl border border-slate-700 bg-[#0F172A] px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                aria-label="Send chat message"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-between text-sm text-slate-400">
              <span>Sign in to join the live fan chat.</span>
              <Link
                to="/login"
                className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-bold text-slate-950"
              >
                Login
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
