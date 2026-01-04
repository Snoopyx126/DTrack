import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useGeolocation } from '@/hooks/useGeolocation';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

// Layout & UI
import DashboardLayout from '@/components/DashboardLayout';
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

// Icons
import { 
  MapPin, Clock, Phone, Route, CheckCircle2, 
  Settings, Locate, Loader2, Camera, History, 
  BarChart3, Building2, ExternalLink, RefreshCw, MessageCircle, 
  Home, Star, Crosshair, Navigation, AlertTriangle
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

  const pendingDeliveries = deliveries.filter(d => d.status === 'pending' || d.status === 'in_progress');
  const driverPosition = latitude && longitude ? { lat: latitude, lng: longitude } : null;
  const totalEstimatedTime = pendingDeliveries.reduce((sum, d) => sum + (d.estimated_time || 0), 0);

  // --- Fonctions de Tri et Calcul ---

  const calculateDistance = (lat1: number, lng1: number, lat2: number, lng2: number) => {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const checkTimeFeasibility = async (sortedDeliveries: Delivery[]) => {
    if (!latitude || !longitude || !window.google) return;
    const service = new google.maps.DistanceMatrixService();
    const urgentOnes = sortedDeliveries.filter(d => d.delivery_deadline);
    if (urgentOnes.length === 0) return;

    service.getDistanceMatrix({
      origins: [{ lat: latitude, lng: longitude }],
      destinations: urgentOnes.map(d => ({ lat: d.lat, lng: d.lng })),
      travelMode: google.maps.TravelMode.DRIVING,
      drivingOptions: { departureTime: new Date(), trafficModel: google.maps.TrafficModel.PESSIMISTIC }
    }, (response, status) => {
      if (status === 'OK' && response) {
        response.rows[0].elements.forEach((element, idx) => {
          const delivery = urgentOnes[idx];
          const travelTime = element.duration.value; 
          const arrivalTime = new Date(Date.now() + travelTime * 1000);
          const [h, m] = delivery.delivery_deadline!.split(':').map(Number);
          const deadline = new Date(); deadline.setHours(h, m, 0);

          if (arrivalTime > deadline) {
            toast.error(`Attention: Retard prévu pour ${delivery.customer_name}`, {
              description: `Arrivée estimée vers ${arrivalTime.getHours()}:${arrivalTime.getMinutes().toString().padStart(2, '0')}`,
              duration: 10000
            });
            new Audio('https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3').play().catch(() => {});
          }
        });
      }
    });
  };

  // --- API Functions ---

  const fetchDeliveries = async () => {
    if (!session?.user?.id) return;
    try {
      const { data, error } = await supabase.from('deliveries').select('*').eq('driver_id', session.user.id).in('status', ['pending', 'in_progress']);
      if (error) throw error;

      // Correction ici avec "as unknown as Delivery[]" pour supprimer l'erreur TS
      let sorted = (data as unknown as Delivery[]) || [];
      
      // LOGIQUE DE TRI
      const withDeadline = sorted.filter(d => d.delivery_deadline).sort((a, b) => a.delivery_deadline!.localeCompare(b.delivery_deadline!));
      const noDeadline = sorted.filter(d => !d.delivery_deadline);

      if (driverSchedule?.returnLat && driverSchedule?.returnLng) {
        // Trier les normaux pour finir par le plus proche du retour
        noDeadline.sort((a, b) => {
          const distA = calculateDistance(a.lat, a.lng, driverSchedule.returnLat!, driverSchedule.returnLng!);
          const distB = calculateDistance(b.lat, b.lng, driverSchedule.returnLat!, driverSchedule.returnLng!);
          return distB - distA; 
        });
      } else {
        noDeadline.sort((a, b) => a.order_index - b.order_index);
      }

      const finalData = [...withDeadline, ...noDeadline];
      setDeliveries(finalData);
      if (window.google) checkTimeFeasibility(finalData);

    } catch (error) { console.error(error); } finally { setIsLoading(false); }
  };

  const updateDriverLocation = async () => {
    if (!session?.user?.id || !latitude || !longitude) return;
    await supabase.from('driver_locations').upsert({
      driver_id: session.user.id, lat: latitude, lng: longitude, speed, heading, is_online: true, updated_at: new Date().toISOString()
    });
  };

  // --- Effects ---

  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    fetchDeliveries();
    if (!session?.user?.id) return;
    const channel = supabase.channel('driver-deliveries')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'deliveries', filter: `driver_id=eq.${session.user.id}` }, (payload) => {
        fetchDeliveries();
        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3');
        audio.play().catch(() => {});
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("📦 Nouvelle course !", {
            body: `Client: ${payload.new.customer_name}\n${payload.new.address}`,
            icon: '/favicon.ico'
          } as any);
        }
        toast.success('Nouvelle livraison assignée !');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries', filter: `driver_id=eq.${session.user.id}` }, () => fetchDeliveries())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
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
                                <h3 className="font-bold text-base truncate">{delivery.customer_name}</h3>
                                
                                {delivery.delivery_deadline && (
                                  <div className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white rounded-lg animate-pulse shrink-0 shadow-md">
                                    <Clock className="w-4 h-4" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Avant {delivery.delivery_deadline}</span>
                                  </div>
                                )}
                             </div>
                             
                             <p className="text-sm text-muted-foreground truncate mb-3">{delivery.address}</p>
                             
                             <div className="flex gap-2">
                                <Button size="sm" variant="secondary" className="rounded-full h-10 w-10 p-0" onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${delivery.lat},${delivery.lng}&travelmode=driving`, '_blank')}>
                                  <ExternalLink className="w-5 h-5"/>
                                </Button>
                                {delivery.customer_phone && (
                                  <Button size="sm" variant="secondary" className="rounded-full h-10 w-10 p-0" onClick={() => window.location.href = `tel:${delivery.customer_phone}`}>
                                    <Phone className="w-5 h-5"/>
                                  </Button>
                                )}
                                {index === 0 && (
                                  <Button size="sm" className="ml-auto bg-success hover:bg-success/90 text-white h-10 px-4 rounded-xl text-xs font-bold gap-2" onClick={() => handleStartComplete(delivery)}>
                                    <Camera className="w-4 h-4" /> VALIDER
                                  </Button>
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