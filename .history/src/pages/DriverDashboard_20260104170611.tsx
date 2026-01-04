import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useGeolocation } from '@/hooks/useGeolocation';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
// Import du plugin pour les notifications système
import { LocalNotifications } from '@capacitor/local-notifications';

// Layout & UI
import DashboardLayout from '@/components/DashboardLayout';
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";

// Icons
import { 
  MapPin, Clock, Phone, Route, CheckCircle2, 
  Settings, Locate, Loader2, Camera, History, 
  BarChart3, Building2, ExternalLink, RefreshCw, MessageCircle, 
  Home, Star, Crosshair, Navigation, AlertTriangle,
  Edit2, ArrowUp, ArrowDown, Minus, Play
} from 'lucide-react';

// Components
import DeliveryMap from '@/components/DeliveryMap';
import DriverScheduleModal from '@/components/DriverScheduleModal';
import PhotoCaptureModal from '@/components/PhotoCaptureModal';
import DeliveryHistory from '@/components/DeliveryHistory';
import DeliveryStats from '@/components/DeliveryStats';
import DriverAffiliation from '@/components/DriverAffiliation';
import ChatComponent from '@/components/ChatComponent';
import SettingsModal from '@/components/SettingsModal';
import FavoriteAddresses from '@/components/FavoriteAddresses';

// Interfaces
interface Delivery {
  id: string;
  address: string;
  lat: number;
  lng: number;
  customer_name: string;
  customer_phone: string | null;
  notes: string | null;
  status: string;
  order_index: number;
  estimated_time: number | null;
  estimated_distance: number | null;
  photo_url: string | null;
  company_id: string;
  delivery_deadline?: string; 
  priority?: 'low' | 'medium' | 'high'; 
}

type TabType = 'map' | 'history' | 'stats' | 'affiliation';

const DriverDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout, driverSchedule, session } = useAuth();
  
  const { 
    latitude, longitude, accuracy, speed, heading,
    isLoading: geoLoading, error: geoError, isWatching, centerOnLocation 
  } = useGeolocation(true);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);

  const [activeDeliveryId, setActiveDeliveryId] = useState<string | null>(null);
  const [deliveryToComplete, setDeliveryToComplete] = useState<Delivery | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('map');

  // --- LOGIQUE DE TRI PRIORITÉ ---
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  
  const pendingDeliveries = deliveries
    .filter(d => d.status === 'pending' || d.status === 'in_progress')
    .sort((a, b) => {
      const pA = priorityOrder[a.priority || 'medium'];
      const pB = priorityOrder[b.priority || 'medium'];
      if (pA !== pB) return pA - pB;
      return a.order_index - b.order_index;
    });

  const getPriorityBadge = (priority?: string) => {
    switch (priority) {
      case 'high': return <Badge className="bg-red-500 hover:bg-red-600 gap-1 text-[10px] h-5"><ArrowUp className="w-3 h-3"/> Haute</Badge>;
      case 'medium': return <Badge className="bg-orange-500 hover:bg-orange-600 gap-1 text-[10px] h-5"><Minus className="w-3 h-3"/> Moyenne</Badge>;
      default: return <Badge className="bg-blue-500 hover:bg-blue-600 gap-1 text-[10px] h-5"><ArrowDown className="w-3 h-3"/> Basse</Badge>;
    }
  };

  const driverPosition = latitude && longitude ? { lat: latitude, lng: longitude } : null;
  const totalEstimatedTime = pendingDeliveries.reduce((sum, d) => sum + (d.estimated_time || 0), 0);

  // --- API Functions ---

  const fetchDeliveries = async () => {
    if (!session?.user?.id) return;
    try {
      const { data, error } = await supabase.from('deliveries').select('*').eq('driver_id', session.user.id).in('status', ['pending', 'in_progress']);
      if (error) throw error;
      setDeliveries((data as unknown as Delivery[]) || []);
    } catch (error) { console.error(error); } finally { setIsLoading(false); }
  };

  const updateDriverLocation = async () => {
    if (!session?.user?.id || !latitude || !longitude) return;
    await supabase.from('driver_locations').upsert({
      driver_id: session.user.id, lat: latitude, lng: longitude, speed, heading, is_online: true, updated_at: new Date().toISOString()
    });
  };

  const handleStartDelivery = async (deliveryId: string) => {
    try {
      const { error } = await supabase
        .from('deliveries')
        .update({ status: 'in_progress' })
        .eq('id', deliveryId);

      if (error) throw error;
      toast.success("Course démarrée !");
      fetchDeliveries();
    } catch (error) {
      toast.error("Erreur lors du démarrage");
    }
  };

  // --- Effects ---

  useEffect(() => {
    // Demande de permission pour les notifications locales au montage
    LocalNotifications.requestPermissions();

    fetchDeliveries();
    if (!session?.user?.id) return;

    const channel = supabase.channel('driver-updates')
      .on(
        'postgres_changes', 
        { 
          event: 'INSERT', 
          schema: 'public', 
          table: 'deliveries', 
          filter: `driver_id=eq.${session.user.id}` 
        }, 
        async (payload) => {
          fetchDeliveries();
          
          // Déclenchement de la notification système Android
          await LocalNotifications.schedule({
            notifications: [
              {
                title: "📦 Nouvelle course reçue !",
                body: `Client: ${payload.new.customer_name}\nAdresse: ${payload.new.address}`,
                id: Date.now(),
                schedule: { at: new Date(Date.now() + 100) },
                sound: 'beep.wav',
                actionTypeId: "",
                extra: null
              }
            ]
          });

          // Notification visuelle In-App
          toast.success("📦 Nouvelle course reçue !", {
            description: "Une nouvelle livraison vous a été assignée.",
            duration: 5000,
          });

          // Alerte sonore In-App
          const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3');
          audio.play().catch(e => console.log("Erreur audio:", e));

          // Vibration
          if (navigator.vibrate) {
            navigator.vibrate([200, 100, 200]);
          }
        }
      )
      .on(
        'postgres_changes',
        { 
          event: 'UPDATE', 
          schema: 'public', 
          table: 'deliveries', 
          filter: `driver_id=eq.${session.user.id}` 
        },
        () => fetchDeliveries()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);

  useEffect(() => {
    if (latitude && longitude) updateDriverLocation();
    const interval = setInterval(() => { if (latitude && longitude) updateDriverLocation(); }, 30000);
    return () => clearInterval(interval);
  }, [latitude, longitude, session?.user?.id]);

  const handleStartComplete = (delivery: Delivery) => { setDeliveryToComplete(delivery); setIsPhotoModalOpen(true); };
  
  const handlePhotoTaken = async (photoUrl: string) => {
    if (!deliveryToComplete || !session?.user?.id) return;
    try {
      let finalPhotoUrl = photoUrl;
      if (photoUrl.startsWith('data:')) {
        const base64Data = photoUrl.split(',')[1];
        const fileName = `${deliveryToComplete.id}_${Date.now()}.jpg`;
        await supabase.storage.from('delivery-photos').upload(fileName, decode(base64Data), { contentType: 'image/jpeg' });
        const { data } = supabase.storage.from('delivery-photos').getPublicUrl(fileName);
        finalPhotoUrl = data.publicUrl;
      }
      await supabase.from('deliveries').update({ status: 'completed', photo_url: finalPhotoUrl, completed_at: new Date().toISOString() }).eq('id', deliveryToComplete.id);
      toast.success('Terminé !'); fetchDeliveries(); setDeliveryToComplete(null);
    } catch { toast.error('Erreur'); }
  };

  const handleLogout = async () => {
    if (session?.user?.id) await supabase.from('driver_locations').update({ is_online: false }).eq('driver_id', session.user.id);
    logout(); navigate('/auth');
  };

  const formatTime = (min: number) => { const h = Math.floor(min / 60); const m = min % 60; return h > 0 ? `${h}h${m > 0 ? ` ${m}` : ''}` : `${m}min`; };

  const SidebarContent = (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="px-2 text-xs font-semibold text-muted-foreground uppercase mb-2">Navigation</p>
        <Button variant={activeTab === 'map' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('map')}><MapPin className="w-4 h-4" /> Carte</Button>
        <Button variant={activeTab === 'history' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('history')}><History className="w-4 h-4" /> Historique</Button>
        <Button variant={activeTab === 'affiliation' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('affiliation')}><Building2 className="w-4 h-4" /> Entreprises</Button>
      </div>
      <Separator />
      <div className="space-y-1">
        <p className="px-2 text-xs font-semibold text-muted-foreground uppercase mb-2">Outils</p>
        <Button variant="ghost" className="w-full justify-start gap-3" onClick={() => setIsScheduleModalOpen(true)}><Clock className="w-4 h-4" /> Horaires</Button>
        <Button variant="ghost" className="w-full justify-start gap-3" onClick={() => setIsSettingsOpen(true)}><Settings className="w-4 h-4" /> Paramètres</Button>
      </div>
    </div>
  );

  return (
    <DashboardLayout user={user} onLogout={handleLogout} title="Livreur" sidebarContent={SidebarContent}>
      <div className="h-full flex flex-col relative overflow-hidden bg-background">
        
        {activeTab === 'map' && (
          <div className="h-full w-full relative flex flex-col">
            <div className="flex-1 relative min-h-0">
              <DeliveryMap 
                deliveries={pendingDeliveries.map(d => ({
                  id: d.id, address: d.address, lat: d.lat, lng: d.lng,
                  customerName: d.customer_name, customerPhone: d.customer_phone || undefined,
                  status: d.status as any, order: d.order_index,
                  estimatedTime: d.estimated_time || undefined, estimatedDistance: d.estimated_distance || undefined,
                }))}
                activeDeliveryId={activeDeliveryId}
                driverPosition={driverPosition}
              />
              
              <div className="absolute right-4 bottom-4 flex flex-col gap-3 z-10">
                 <Button size="icon" className="h-12 w-12 rounded-full shadow-2xl" variant="secondary" onClick={centerOnLocation}>
                    {geoLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Locate className="w-6 h-6" />}
                 </Button>
                 <Button size="icon" className="h-12 w-12 rounded-full shadow-2xl" variant="secondary" onClick={fetchDeliveries}>
                    <RefreshCw className={`w-6 h-6 ${isLoading ? 'animate-spin' : ''}`} />
                 </Button>
              </div>
            </div>

            <motion.div 
              initial={{ y: 100 }} animate={{ y: 0 }}
              className="bg-card border-t shadow-2xl z-10 flex flex-col relative rounded-t-3xl"
              style={{ height: '45%' }} 
            >
              <div className="px-5 py-4 border-b flex items-center justify-between">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <Navigation className="w-5 h-5 text-primary" /> À livrer ({pendingDeliveries.length})
                </h2>
                <div className="text-[11px] font-bold bg-muted px-3 py-1 rounded-full uppercase tracking-tighter">
                   Charge: {formatTime(totalEstimatedTime)}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-24">
                {pendingDeliveries.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-muted-foreground italic">
                    <CheckCircle2 className="w-12 h-12 text-success/20 mb-2" />
                    <p>Aucune course assignée</p>
                  </div>
                ) : (
                  pendingDeliveries.map((delivery, index) => (
                    <div key={delivery.id} className={`p-4 rounded-2xl border-2 shadow-sm ${index === 0 ? 'border-primary/40 bg-primary/5' : 'border-border bg-card'}`}>
                       <div className="flex gap-4">
                          <div className={`flex items-center justify-center min-w-[36px] h-9 rounded-full font-black text-sm ${index === 0 ? 'bg-primary text-white shadow-lg' : 'bg-muted text-muted-foreground'}`}>{index + 1}</div>
                          <div className="flex-1 min-w-0">
                             <div className="flex justify-between items-start gap-2 mb-1">
                                <div className="min-w-0">
                                  <h3 className="font-bold text-base truncate">{delivery.customer_name}</h3>
                                  <div className="mt-1">{getPriorityBadge(delivery.priority)}</div>
                                </div>
                                
                                {delivery.delivery_deadline && (
                                  <div className="flex items-center gap-1.5 px-2 py-1 bg-red-600 text-white rounded-lg shrink-0 shadow-md">
                                    <Clock className="w-3 h-3" />
                                    <span className="text-[9px] font-black uppercase tracking-widest">{delivery.delivery_deadline}</span>
                                  </div>
                                )}
                             </div>
                             
                             <p className="text-sm text-muted-foreground truncate mb-3 mt-1">{delivery.address}</p>
                             
                             <div className="flex gap-2">
                                <Button size="sm" variant="secondary" className="rounded-full h-10 w-10 p-0" onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${delivery.lat},${delivery.lng}`, '_blank')}>
                                  <ExternalLink className="w-5 h-5"/>
                                </Button>
                                {delivery.customer_phone && (
                                  <Button size="sm" variant="secondary" className="rounded-full h-10 w-10 p-0" onClick={() => window.location.href = `tel:${delivery.customer_phone}`}>
                                    <Phone className="w-5 h-5"/>
                                  </Button>
                                )}
                                
                                {index === 0 && (
                                  <div className="ml-auto flex gap-2">
                                    {delivery.status === 'pending' ? (
                                      <Button 
                                        size="sm" 
                                        className="bg-blue-600 hover:bg-blue-700 text-white h-10 px-4 rounded-xl text-xs font-bold gap-2"
                                        onClick={() => handleStartDelivery(delivery.id)}
                                      >
                                        <Play className="w-4 h-4" /> DÉMARRER
                                      </Button>
                                    ) : (
                                      <Button 
                                        size="sm" 
                                        className="bg-success hover:bg-success/90 text-white h-10 px-4 rounded-xl text-xs font-bold gap-2" 
                                        onClick={() => handleStartComplete(delivery)}
                                      >
                                        <Camera className="w-4 h-4" /> VALIDER
                                      </Button>
                                    )}
                                  </div>
                                )}
                             </div>
                          </div>
                       </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}

        {activeTab === 'history' && <div className="p-4 h-full overflow-y-auto pb-24"><DeliveryHistory /></div>}
        {activeTab === 'affiliation' && <div className="p-4 h-full overflow-y-auto pb-24"><DriverAffiliation isDriver={true} /></div>}
      </div>

      <Button className="fixed bottom-8 right-8 h-14 w-14 rounded-full shadow-2xl z-50 bg-primary" onClick={() => setIsChatOpen(true)}>
        <MessageCircle className="w-7 h-7" />
      </Button>

      <DriverScheduleModal isOpen={isScheduleModalOpen} onClose={() => setIsScheduleModalOpen(false)} />
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      <FavoriteAddresses isOpen={isFavoritesOpen} onClose={() => setIsFavoritesOpen(false)} mode="manage" />
      <ChatComponent isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} userType="driver" />
      {deliveryToComplete && <PhotoCaptureModal isOpen={isPhotoModalOpen} onClose={() => { setIsPhotoModalOpen(false); setDeliveryToComplete(null); }} onPhotoTaken={handlePhotoTaken} deliveryId={deliveryToComplete.id} />}
    </DashboardLayout>
  );
};

function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) { bytes[i] = binaryString.charCodeAt(i); }
  return bytes;
}

export default DriverDashboard;