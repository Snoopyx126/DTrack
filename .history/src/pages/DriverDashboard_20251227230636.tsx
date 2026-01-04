import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useGoogleMaps } from '@/contexts/GoogleMapsContext';
import { useGeolocation } from '@/hooks/useGeolocation';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

// UI & Layout
import DashboardLayout from '@/components/DashboardLayout';
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

// Icons
import { 
  MapPin, Plus, Clock, Phone, Route, CheckCircle2, AlertCircle, 
  Settings, Truck, Timer, Locate, Loader2, Camera, History, 
  BarChart3, Building2, ExternalLink, RefreshCw, MessageCircle, 
  Home, Star, Crosshair, Navigation
} from 'lucide-react';

// Components
import DeliveryMap from '@/components/DeliveryMap';
import AddDeliverySheet from '@/components/AddDeliverySheet';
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
}

type TabType = 'map' | 'history' | 'stats' | 'affiliation';

const DriverDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout, driverSchedule, session } = useAuth();
  
  // --- Hooks & State ---
  const { 
    latitude, longitude, accuracy, speed, heading,
    isLoading: geoLoading, error: geoError, isWatching, centerOnLocation 
  } = useGeolocation(true);

  // Modals State
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);

  // Data State
  const [activeDeliveryId, setActiveDeliveryId] = useState<string | null>(null);
  const [deliveryToComplete, setDeliveryToComplete] = useState<Delivery | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('map');

  // Derived Data
  const pendingDeliveries = deliveries.filter(d => d.status === 'pending' || d.status === 'in_progress');
  const completedDeliveries = deliveries.filter(d => d.status === 'completed');
  const driverPosition = latitude && longitude ? { lat: latitude, lng: longitude } : null;
  const totalEstimatedTime = pendingDeliveries.reduce((sum, d) => sum + (d.estimated_time || 0), 0);

  // --- API & Realtime Logic ---

  const fetchDeliveries = async () => {
    if (!session?.user?.id) return;
    try {
      const { data, error } = await supabase
        .from('deliveries')
        .select('*')
        .eq('driver_id', session.user.id)
        .in('status', ['pending', 'in_progress'])
        .order('order_index');

      if (error) throw error;
      setDeliveries(data || []);
    } catch (error) {
      console.error('Error fetching deliveries:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const updateDriverLocation = async () => {
    if (!session?.user?.id || !latitude || !longitude) return;
    try {
      await supabase.from('driver_locations').upsert({
        driver_id: session.user.id,
        lat: latitude,
        lng: longitude,
        speed: speed || null,
        heading: heading || null,
        is_online: true,
        updated_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error updating location:', error);
    }
  };

  useEffect(() => {
    fetchDeliveries();
    if (!session?.user?.id) return;

    const channel = supabase
      .channel('driver-deliveries')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries', filter: `driver_id=eq.${session.user.id}` }, 
      (payload) => {
        fetchDeliveries();
        if (payload.eventType === 'INSERT') toast.info('Nouvelle livraison assignée!');
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [session?.user?.id]);

  useEffect(() => {
    if (latitude && longitude) updateDriverLocation();
    const interval = setInterval(() => {
      if (latitude && longitude) updateDriverLocation();
    }, 30000);
    return () => clearInterval(interval);
  }, [latitude, longitude, session?.user?.id]);

  useEffect(() => {
    return () => {
      if (session?.user?.id) {
        supabase.from('driver_locations').update({ is_online: false }).eq('driver_id', session.user.id);
      }
    };
  }, [session?.user?.id]);

  // --- Handlers ---

  const handleStartComplete = (delivery: Delivery) => {
    setDeliveryToComplete(delivery);
    setIsPhotoModalOpen(true);
  };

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

      await supabase.from('deliveries').update({
        status: 'completed',
        photo_url: finalPhotoUrl,
        completed_at: new Date().toISOString(),
      }).eq('id', deliveryToComplete.id);

      await supabase.from('delivery_history').insert({
        delivery_id: deliveryToComplete.id,
        driver_id: session.user.id,
        company_id: deliveryToComplete.company_id,
        address: deliveryToComplete.address,
        customer_name: deliveryToComplete.customer_name,
        distance: deliveryToComplete.estimated_distance,
        duration: deliveryToComplete.estimated_time,
      });

      toast.success('Livraison terminée!');
      fetchDeliveries();
      setDeliveryToComplete(null);
    } catch (error) {
      toast.error('Erreur lors de la validation');
      console.error(error);
    }
  };

  const handleLogout = async () => {
    if (session?.user?.id) {
      await supabase.from('driver_locations').update({ is_online: false }).eq('driver_id', session.user.id);
    }
    logout();
    navigate('/auth');
  };

  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}h${mins > 0 ? ` ${mins}min` : ''}` : `${mins}min`;
  };

  // --- Layout Configuration ---

  const SidebarContent = (
    <div className="space-y-6">
      {/* Navigation principale */}
      <div className="space-y-1">
        <p className="px-2 text-xs font-semibold text-muted-foreground uppercase mb-2">Navigation</p>
        <Button
          variant={activeTab === 'map' ? "secondary" : "ghost"}
          className="w-full justify-start gap-3"
          onClick={() => setActiveTab('map')}
        >
          <MapPin className="w-4 h-4" /> Carte
        </Button>
        <Button
          variant={activeTab === 'history' ? "secondary" : "ghost"}
          className="w-full justify-start gap-3"
          onClick={() => setActiveTab('history')}
        >
          <History className="w-4 h-4" /> Historique
        </Button>
        <Button
          variant={activeTab === 'stats' ? "secondary" : "ghost"}
          className="w-full justify-start gap-3"
          onClick={() => setActiveTab('stats')}
        >
          <BarChart3 className="w-4 h-4" /> Statistiques
        </Button>
        <Button
          variant={activeTab === 'affiliation' ? "secondary" : "ghost"}
          className="w-full justify-start gap-3"
          onClick={() => setActiveTab('affiliation')}
        >
          <Building2 className="w-4 h-4" /> Entreprises
        </Button>
      </div>

      <Separator />

      {/* Outils & Options */}
      <div className="space-y-1">
        <p className="px-2 text-xs font-semibold text-muted-foreground uppercase mb-2">Outils</p>
        <Button variant="ghost" className="w-full justify-start gap-3" onClick={() => setIsScheduleModalOpen(true)}>
          <Clock className="w-4 h-4" /> Mes horaires
        </Button>
        <Button variant="ghost" className="w-full justify-start gap-3" onClick={() => setIsFavoritesOpen(true)}>
          <Star className="w-4 h-4" /> Favoris
        </Button>
        <Button variant="ghost" className="w-full justify-start gap-3" onClick={() => setIsSettingsOpen(true)}>
          <Settings className="w-4 h-4" /> Paramètres
        </Button>
      </div>

      {/* État GPS & Retour */}
      <div className="bg-muted/50 p-3 rounded-lg space-y-3">
        <div className="flex items-center gap-2 text-sm">
            {geoLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crosshair className={`w-4 h-4 ${isWatching ? 'text-success' : 'text-destructive'}`} />}
            <span className="font-medium">{isWatching ? 'GPS Actif' : 'GPS Inactif'}</span>
        </div>
        {driverSchedule?.returnAddress && driverSchedule.returnLat && (
           <Button 
             variant="outline" 
             size="sm" 
             className="w-full gap-2 text-xs h-8"
             onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=$${driverSchedule.returnLat},${driverSchedule.returnLng}&travelmode=driving`, '_blank')}
           >
             <Home className="w-3 h-3" /> Rentrer à la base
           </Button>
        )}
      </div>
    </div>
  );

  return (
    <DashboardLayout
      user={user}
      onLogout={handleLogout}
      title="Espace Chauffeur"
      sidebarContent={SidebarContent}
    >
      <div className="h-full flex flex-col relative overflow-hidden">
        
        {/* --- Main Content Switch --- */}
        {activeTab === 'map' && (
          <div className="h-full w-full relative flex flex-col">
            
            {/* Map Area */}
            <div className="flex-1 relative">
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

              {/* Map Controls (Floating) */}
              <div className="absolute right-4 top-4 flex flex-col gap-2 z-10">
                {pendingDeliveries.length > 1 && (
                   <Button size="sm" onClick={() => toast.success('Itinéraire optimisé!')} className="shadow-lg bg-card text-foreground hover:bg-muted border">
                     <Route className="w-4 h-4 mr-2 text-primary" /> Optimiser
                   </Button>
                )}
              </div>

              <div className="absolute right-4 bottom-24 flex flex-col gap-3 z-10">
                 <Button size="icon" className="h-12 w-12 rounded-full shadow-lg" variant="secondary" onClick={centerOnLocation} disabled={geoLoading}>
                    {geoLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Locate className="w-5 h-5" />}
                 </Button>
                 <Button size="icon" className="h-12 w-12 rounded-full shadow-lg" variant="secondary" onClick={fetchDeliveries}>
                    <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
                 </Button>
              </div>

              {/* Add Delivery FAB */}
              <Button 
                onClick={() => setIsAddSheetOpen(true)}
                className="absolute left-4 bottom-24 h-14 w-14 rounded-full shadow-xl z-20"
              >
                <Plus className="w-7 h-7" />
              </Button>
            </div>

            {/* Bottom Sheet (Deliveries List) */}
            <motion.div 
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="bg-card border-t rounded-t-3xl shadow-[0_-5px_20px_rgba(0,0,0,0.1)] z-10 flex flex-col"
              style={{ height: '40%' }} // Hauteur fixe pour la liste
            >
              {/* List Header */}
              <div className="px-6 py-4 border-b flex items-center justify-between bg-muted/20 rounded-t-3xl">
                <div>
                   <h2 className="font-semibold text-lg flex items-center gap-2">
                     <Navigation className="w-5 h-5 text-primary" />
                     En cours
                   </h2>
                   <p className="text-xs text-muted-foreground mt-0.5">
                     {pendingDeliveries.length} livraisons • Est: {formatTime(totalEstimatedTime)}
                   </p>
                </div>
                <div className="text-sm font-medium bg-background px-3 py-1 rounded-full border">
                   {completedDeliveries.length} / {deliveries.length}
                </div>
              </div>

              {/* Scrollable List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {pendingDeliveries.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground">
                    <CheckCircle2 className="w-12 h-12 text-success mb-2" />
                    <p>Tout est livré !</p>
                  </div>
                ) : (
                  pendingDeliveries.map((delivery, index) => (
                    <div key={delivery.id} className={`p-4 rounded-xl border bg-card ${index === 0 ? 'border-primary/50 shadow-sm' : 'border-border'}`}>
                       <div className="flex gap-4">
                          <div className={`flex flex-col items-center justify-center w-10 h-10 rounded-full font-bold text-sm ${index === 0 ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                             {index + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                             <div className="flex justify-between items-start">
                                <h3 className="font-medium truncate">{delivery.customer_name}</h3>
                                {index === 0 && <span className="text-[10px] px-2 py-0.5 bg-primary/10 text-primary rounded-full font-medium">Actuel</span>}
                             </div>
                             <p className="text-sm text-muted-foreground truncate mb-2">{delivery.address}</p>
                             
                             <div className="flex gap-3 mt-1">
                                {delivery.customer_phone && (
                                   <a href={`tel:${delivery.customer_phone}`} className="p-2 bg-muted rounded-full text-primary hover:bg-primary/10"><Phone className="w-4 h-4"/></a>
                                )}
                                <button 
                                  onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=$${delivery.lat},${delivery.lng}&travelmode=driving`, '_blank')} 
                                  className="p-2 bg-muted rounded-full text-primary hover:bg-primary/10"
                                >
                                  <ExternalLink className="w-4 h-4"/>
                                </button>
                                {index === 0 && (
                                   <Button size="sm" className="ml-auto bg-success hover:bg-success/90 text-white gap-2" onClick={() => handleStartComplete(delivery)}>
                                      <Camera className="w-4 h-4" /> Photo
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

        {/* --- Other Views --- */}
        {activeTab === 'history' && <div className="p-4 h-full overflow-y-auto"><DeliveryHistory /></div>}
        {activeTab === 'stats' && <div className="p-4 h-full overflow-y-auto"><DeliveryStats /></div>}
        {activeTab === 'affiliation' && <div className="p-4 h-full overflow-y-auto"><DriverAffiliation isDriver={true} /></div>}

      </div>

      {/* --- Global Floating Elements & Modals --- */}
      
      {/* Chat Button (Always visible) */}
      <Button
        className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-2xl z-50 bg-primary hover:bg-primary/90"
        onClick={() => setIsChatOpen(true)}
      >
        <MessageCircle className="w-7 h-7" />
      </Button>

      {/* Modals */}
      <AddDeliverySheet isOpen={isAddSheetOpen} onClose={() => setIsAddSheetOpen(false)} />
      <DriverScheduleModal isOpen={isScheduleModalOpen} onClose={() => setIsScheduleModalOpen(false)} />
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      <FavoriteAddresses isOpen={isFavoritesOpen} onClose={() => setIsFavoritesOpen(false)} mode="manage" />
      <ChatComponent isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} userType="driver" />
      
      {deliveryToComplete && (
        <PhotoCaptureModal
          isOpen={isPhotoModalOpen}
          onClose={() => { setIsPhotoModalOpen(false); setDeliveryToComplete(null); }}
          onPhotoTaken={handlePhotoTaken}
          deliveryId={deliveryToComplete.id}
        />
      )}
    </DashboardLayout>
  );
};

// Helper
function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export default DriverDashboard;