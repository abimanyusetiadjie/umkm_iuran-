import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Drawer } from 'vaul';
import {
  getAssistantReply,
  INITIAL_QUICK_REPLIES,
  type AssistantActionLink,
} from '../../lib/assistantEngine';
import { KELURAHAN_PROFILE } from '../../lib/kelurahan';
import { supabase } from '../../lib/supabase';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import type { Business, Category } from '../../types/database';
import { BrandLogo } from '../ui/BrandLogo';
import { MaterialIcon } from '../ui/MaterialIcon';
import { WhatsAppIcon } from '../ui/WhatsAppIcon';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  businesses?: Business[];
  actionLink?: AssistantActionLink;
  quickReplies?: string[];
}

export interface WargaAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
}

function createWelcomeMessage(): ChatMessage {
  return {
    id: 'welcome-msg',
    sender: 'bot',
    text: `Halo warga ${KELURAHAN_PROFILE.name}! Mau cari UMKM buka, tarif ojek RW, bayar QRIS, atau buka/tutup toko? Pilih tombol di bawah atau ketik langsung.`,
    quickReplies: INITIAL_QUICK_REPLIES,
  };
}

/**
 * Asisten Chat Warga menggunakan `vaul` Swipeable Drawer + Google Material Symbols Rounded.
 */
export function WargaAssistantDrawer({
  isOpen,
  onClose,
  categories,
}: WargaAssistantDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [createWelcomeMessage()]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages, isThinking]);

  const handleOpenWhatsApp = useCallback((business: Business) => {
    const waUrl = buildWhatsAppUrl(
      business.whatsapp_number,
      business.name,
      KELURAHAN_PROFILE.name
    );

    void supabase.rpc('increment_wa_clicks', { target_id: business.id }).then(
      () => undefined,
      () => undefined
    );

    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }, []);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isThinking) return;

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        sender: 'user',
        text: trimmed,
      };

      setMessages((prev) => [...prev, userMessage]);
      setInput('');
      setIsThinking(true);

      try {
        const reply = await getAssistantReply(trimmed, categories);
        const botMessage: ChatMessage = {
          id: `bot-${Date.now()}`,
          sender: 'bot',
          text: reply.text,
          businesses: reply.businesses,
          actionLink: reply.actionLink,
          quickReplies: reply.quickReplies,
        };
        setMessages((prev) => [...prev, botMessage]);
      } finally {
        setIsThinking(false);
      }
    },
    [categories, isThinking]
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleResetChat = () => {
    setMessages([createWelcomeMessage()]);
    setInput('');
  };

  return (
    <Drawer.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      repositionInputs={false}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-slate-900/50 transition-opacity" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[85dvh] max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border-t border-border-subtle bg-canvas shadow-2xl focus:outline-none">
          {/* Header Chat Emerald yang bisa ditarik ke bawah untuk tutup */}
          <div className="bg-brand-600 px-4 pt-2.5 pb-3.5 text-white">
            <div className="mb-2 flex justify-center">
              <Drawer.Handle className="h-1.5 w-12 rounded-full bg-white/35" />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <BrandLogo size="sm" variant="light" />
                <div className="min-w-0">
                  <Drawer.Title className="truncate text-base font-extrabold leading-tight text-white">
                    Asisten {KELURAHAN_PROFILE.appName}
                  </Drawer.Title>
                  <Drawer.Description className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-emerald-100">
                    <span className="h-2 w-2 rounded-full bg-emerald-300" aria-hidden="true" />
                    <span>Online · {KELURAHAN_PROFILE.name}</span>
                  </Drawer.Description>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleResetChat}
                  aria-label="Ulangi percakapan"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-emerald-100 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  <MaterialIcon name="restart_alt" size={21} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup asisten warga"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-emerald-100 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
                >
                  <MaterialIcon name="close" size={22} />
                </button>
              </div>
            </div>
          </div>

          {/* Daftar Pesan */}
          <div
            data-vaul-no-drag=""
            className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4"
          >
            {messages.map((msg, index) => {
              const isLatest = index === messages.length - 1;

              return (
                <div
                  key={msg.id}
                  className={[
                    'flex flex-col gap-2',
                    msg.sender === 'user' ? 'items-end' : 'items-start',
                  ].join(' ')}
                >
                  <div
                    className={[
                      'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed whitespace-pre-line break-words shadow-xs',
                      msg.sender === 'user'
                        ? 'rounded-br-md bg-brand-600 text-white font-medium'
                        : 'rounded-bl-md border border-border-subtle bg-surface text-ink-primary',
                    ].join(' ')}
                  >
                    {msg.text}
                  </div>

                  {/* Kartu Hasil UMKM Langsung di Dalam Chat */}
                  {msg.businesses && msg.businesses.length > 0 && (
                    <div className="w-full space-y-2">
                      {msg.businesses.map((business) => (
                        <div
                          key={business.id}
                          className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-surface p-2.5 shadow-xs"
                        >
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                            {business.image_url ? (
                              <img
                                src={business.image_url}
                                alt={business.name}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-slate-400">
                                <MaterialIcon name="storefront" size={24} />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-extrabold text-ink-primary">
                              {business.name}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-emerald-800">
                              <MaterialIcon
                                name="location_on"
                                filled
                                size={14}
                                className="text-brand-600"
                              />
                              <span>
                                RT {business.rt}/RW {business.rw}
                              </span>
                              {business.price_range && (
                                <span className="truncate text-ink-secondary">
                                  · {business.price_range}
                                </span>
                              )}
                            </p>
                            <div className="mt-2 flex items-center gap-2">
                              <Link
                                to={`/usaha/${business.slug}`}
                                state={{ fromCatalog: true }}
                                onClick={onClose}
                                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-slate-300 bg-surface px-2.5 text-xs font-extrabold text-ink-primary hover:bg-slate-50"
                              >
                                Pesan
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleOpenWhatsApp(business)}
                                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-full bg-wa-500 px-2.5 text-xs font-extrabold text-white hover:bg-wa-600 cursor-pointer"
                              >
                                <WhatsAppIcon className="h-4 w-4 shrink-0" />
                                <span>WA</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tautan Aksi Cepat */}
                  {msg.actionLink && (
                    <Link
                      to={msg.actionLink.to}
                      onClick={onClose}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 text-sm font-extrabold text-white transition-colors hover:bg-brand-700"
                    >
                      <span>{msg.actionLink.label}</span>
                      <MaterialIcon name="chevron_right" size={18} />
                    </Link>
                  )}

                  {/* Tombol Saran Cepat hanya pada pesan terbaru */}
                  {isLatest && msg.quickReplies && msg.quickReplies.length > 0 && !isThinking && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {msg.quickReplies.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => void sendMessage(suggestion)}
                          className="inline-flex min-h-11 items-center rounded-full border border-emerald-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-brand-100 active:scale-95 cursor-pointer"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {isThinking && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-border-subtle bg-surface px-4 py-3 text-xs font-medium text-ink-secondary shadow-xs">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-brand-600 [animation-delay:-0.2s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-brand-600 [animation-delay:-0.1s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-brand-600" />
                  <span className="ml-1">Mencari...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Chat Bawah (text-base >= 16px cegah auto-zoom iOS) */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-border-subtle bg-surface px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <input
              type="text"
              value={input}
              disabled={isThinking}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Tanya kuliner, tarif ojek, QRIS..."
              aria-label="Ketik pertanyaan untuk Asisten UMKM Warga"
              className="h-12 min-w-0 flex-1 rounded-full border border-slate-300 bg-canvas px-4 text-base text-ink-primary placeholder:text-slate-500 transition-colors focus:border-brand-600 focus:bg-surface focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isThinking || !input.trim()}
              aria-label="Kirim pesan"
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-all hover:bg-brand-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <MaterialIcon name="send" filled size={21} />
            </button>
          </form>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
