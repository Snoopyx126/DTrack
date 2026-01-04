import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { 
  MessageCircle, 
  Send, 
  X, 
  Loader2,
  Check,
  CheckCheck,
  User
} from 'lucide-react';
import { toast } from 'sonner';

interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  delivery_id: string | null;
  is_read: boolean;
  created_at: string;
}

interface Contact {
  id: string;
  name: string;
  email: string;
  unread_count: number;
  last_message?: string;
  last_message_time?: string;
}

interface ChatComponentProps {
  isOpen: boolean;
  onClose: () => void;
  userType: 'driver' | 'company';
  companyId?: string;
}

const ChatComponent: React.FC<ChatComponentProps> = ({ 
  isOpen, 
  onClose, 
  userType,
  companyId 
}) => {
  const { session } = useAuth();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Fetch contacts (affiliated companies for drivers, or affiliated drivers for companies)
  const fetchContacts = async () => {
    if (!session?.user?.id) return;

    setIsLoading(true);
    try {
      if (userType === 'driver') {
        // Get affiliated companies for this driver
        const { data: affiliations, error } = await supabase
          .from('driver_affiliations')
          .select('company_id')
          .eq('driver_id', session.user.id)
          .eq('status', 'approved');

        if (error) throw error;

        const companyIds = (affiliations || []).map(a => a.company_id);
        
        if (companyIds.length === 0) {
          setContacts([]);
          return;
        }

        // Get company details
        const { data: companies, error: compError } = await supabase
          .from('companies')
          .select('id, name, user_id')
          .in('id', companyIds);

        if (compError) throw compError;

        // Get unread counts for each company
        const contactsWithUnread = await Promise.all(
          (companies || []).map(async (company) => {
            const { count } = await supabase
              .from('messages')
              .select('*', { count: 'exact', head: true })
              .eq('sender_id', company.user_id)
              .eq('receiver_id', session.user.id)
              .eq('is_read', false);

            // Get last message
            const { data: lastMsg } = await supabase
              .from('messages')
              .select('content, created_at')
              .or(`and(sender_id.eq.${company.user_id},receiver_id.eq.${session.user.id}),and(sender_id.eq.${session.user.id},receiver_id.eq.${company.user_id})`)
              .order('created_at', { ascending: false })
              .limit(1)
              .single();

            return {
              id: company.user_id,
              name: company.name,
              email: '',
              unread_count: count || 0,
              last_message: lastMsg?.content,
              last_message_time: lastMsg?.created_at,
            };
          })
        );

        setContacts(contactsWithUnread);
      } else {
        // Get affiliated drivers for this company
        if (!companyId) return;

        const { data: affiliations, error } = await supabase
          .from('driver_affiliations')
          .select('driver_id')
          .eq('company_id', companyId)
          .eq('status', 'approved');

        if (error) throw error;

        const driverIds = (affiliations || []).map(a => a.driver_id);
        
        if (driverIds.length === 0) {
          setContacts([]);
          return;
        }

        // Get driver profiles
        const contactsWithUnread = await Promise.all(
          driverIds.map(async (driverId) => {
            const { data: profile } = await supabase
              .from('profiles')
              .select('name, email')
              .eq('user_id', driverId)
              .single();

            const { count } = await supabase
              .from('messages')
              .select('*', { count: 'exact', head: true })
              .eq('sender_id', driverId)
              .eq('receiver_id', session.user.id)
              .eq('is_read', false);

            // Get last message
            const { data: lastMsg } = await supabase
              .from('messages')
              .select('content, created_at')
              .or(`and(sender_id.eq.${driverId},receiver_id.eq.${session.user.id}),and(sender_id.eq.${session.user.id},receiver_id.eq.${driverId})`)
              .order('created_at', { ascending: false })
              .limit(1)
              .single();

            return {
              id: driverId,
              name: profile?.name || 'Livreur',
              email: profile?.email || '',
              unread_count: count || 0,
              last_message: lastMsg?.content,
              last_message_time: lastMsg?.created_at,
            };
          })
        );

        setContacts(contactsWithUnread);
      }
    } catch (error) {
      console.error('Error fetching contacts:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch messages for selected contact
  const fetchMessages = async () => {
    if (!session?.user?.id || !selectedContact) return;

    try {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(`and(sender_id.eq.${session.user.id},receiver_id.eq.${selectedContact.id}),and(sender_id.eq.${selectedContact.id},receiver_id.eq.${session.user.id})`)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setMessages(data || []);

      // Mark messages as read
      await supabase
        .from('messages')
        .update({ is_read: true })
        .eq('sender_id', selectedContact.id)
        .eq('receiver_id', session.user.id)
        .eq('is_read', false);

      // Update contact unread count
      setContacts(prev => 
        prev.map(c => 
          c.id === selectedContact.id ? { ...c, unread_count: 0 } : c
        )
      );
    } catch (error) {
      console.error('Error fetching messages:', error);
    }
  };

  // Subscribe to real-time messages
  useEffect(() => {
    if (!session?.user?.id || !isOpen) return;

    const channel = supabase
      .channel('chat-messages')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `receiver_id=eq.${session.user.id}`,
        },
        (payload) => {
          const newMsg = payload.new as Message;
          
          // If message is from selected contact, add to messages
          if (selectedContact && newMsg.sender_id === selectedContact.id) {
            setMessages(prev => [...prev, newMsg]);
            // Mark as read
            supabase
              .from('messages')
              .update({ is_read: true })
              .eq('id', newMsg.id);
          } else {
            // Update unread count for contact
            setContacts(prev => 
              prev.map(c => 
                c.id === newMsg.sender_id 
                  ? { 
                      ...c, 
                      unread_count: c.unread_count + 1,
                      last_message: newMsg.content,
                      last_message_time: newMsg.created_at,
                    } 
                  : c
              )
            );
            toast.info('Nouveau message reçu!');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id, isOpen, selectedContact]);

  useEffect(() => {
    if (isOpen) {
      fetchContacts();
    }
  }, [isOpen, session?.user?.id, companyId]);

  useEffect(() => {
    if (selectedContact) {
      fetchMessages();
    }
  }, [selectedContact]);

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedContact || !session?.user?.id) return;

    setIsSending(true);
    try {
      const { data, error } = await supabase
        .from('messages')
        .insert({
          sender_id: session.user.id,
          receiver_id: selectedContact.id,
          content: newMessage.trim(),
        })
        .select()
        .single();

      if (error) throw error;

      setMessages(prev => [...prev, data]);
      setNewMessage('');

      // Update contact's last message
      setContacts(prev =>
        prev.map(c =>
          c.id === selectedContact.id
            ? { ...c, last_message: newMessage.trim(), last_message_time: new Date().toISOString() }
            : c
        )
      );
    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Erreur lors de l\'envoi');
    } finally {
      setIsSending(false);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    
    if (diff < 60000) return 'À l\'instant';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}min`;
    if (diff < 86400000) return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  };

  const totalUnread = contacts.reduce((sum, c) => sum + c.unread_count, 0);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-2xl h-[600px] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                <MessageCircle className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="font-semibold text-foreground">Messages</h2>
                <p className="text-xs text-muted-foreground">
                  {totalUnread > 0 ? `${totalUnread} non lu${totalUnread > 1 ? 's' : ''}` : 'Aucun nouveau message'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-muted rounded-xl transition-colors"
            >
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          <div className="flex flex-1 overflow-hidden">
            {/* Contacts List */}
            <div className="w-1/3 border-r border-border overflow-y-auto">
              {isLoading ? (
                <div className="p-8 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
                </div>
              ) : contacts.length === 0 ? (
                <div className="p-6 text-center">
                  <User className="w-10 h-10 text-muted-foreground mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">
                    {userType === 'driver' ? 'Aucune entreprise affiliée' : 'Aucun livreur affilié'}
                  </p>
                </div>
              ) : (
                contacts.map((contact) => (
                  <button
                    key={contact.id}
                    onClick={() => setSelectedContact(contact)}
                    className={`w-full p-3 flex items-start gap-3 hover:bg-muted transition-colors text-left ${
                      selectedContact?.id === contact.id ? 'bg-muted' : ''
                    }`}
                  >
                    <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                      <span className="text-sm font-medium text-primary">
                        {contact.name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-foreground truncate text-sm">
                          {contact.name}
                        </p>
                        {contact.unread_count > 0 && (
                          <span className="bg-primary text-primary-foreground text-xs px-1.5 py-0.5 rounded-full">
                            {contact.unread_count}
                          </span>
                        )}
                      </div>
                      {contact.last_message && (
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {contact.last_message}
                        </p>
                      )}
                      {contact.last_message_time && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {formatTime(contact.last_message_time)}
                        </p>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Messages Area */}
            <div className="flex-1 flex flex-col">
              {selectedContact ? (
                <>
                  {/* Contact Header */}
                  <div className="p-3 border-b border-border flex items-center gap-3">
                    <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                      <span className="text-sm font-medium text-primary">
                        {selectedContact.name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium text-foreground text-sm">{selectedContact.name}</p>
                      {selectedContact.email && (
                        <p className="text-xs text-muted-foreground">{selectedContact.email}</p>
                      )}
                    </div>
                  </div>

                  {/* Messages */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {messages.map((message) => {
                      const isOwn = message.sender_id === session?.user?.id;
                      return (
                        <motion.div
                          key={message.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[75%] px-4 py-2 rounded-2xl ${
                              isOwn
                                ? 'bg-primary text-primary-foreground rounded-br-md'
                                : 'bg-muted text-foreground rounded-bl-md'
                            }`}
                          >
                            <p className="text-sm">{message.content}</p>
                            <div className={`flex items-center gap-1 mt-1 ${isOwn ? 'justify-end' : ''}`}>
                              <span className={`text-xs ${isOwn ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                                {formatTime(message.created_at)}
                              </span>
                              {isOwn && (
                                message.is_read 
                                  ? <CheckCheck className="w-3 h-3 text-primary-foreground/70" />
                                  : <Check className="w-3 h-3 text-primary-foreground/70" />
                              )}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Input */}
                  <div className="p-3 border-t border-border">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                        placeholder="Tapez votre message..."
                        className="flex-1 bg-muted border-none rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      <button
                        onClick={sendMessage}
                        disabled={!newMessage.trim() || isSending}
                        className="p-2.5 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isSending ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : (
                          <Send className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center">
                    <MessageCircle className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground">
                      Sélectionnez une conversation
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default ChatComponent;
