import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useGoogleMaps } from '@/contexts/GoogleMapsContext';
import { useGeolocation } from '@/hooks/useGeolocation';
import { supabase } from '@/integrations/supabase/client';
import { 
  MapPin, 
  Plus, 
  Clock, 
  Navigation, 
  Phone,
  Route,
  CheckCircle2,
  AlertCircle,
  Menu,
  X,
  LogOut,
  Settings,
  Truck,
  Timer,
  Locate,
  Loader2,
  Camera,
  History,
  BarChart3,
  Building2,
  ExternalLink,
  RefreshCw,
  MessageCircle,
  Home,
  Star,
  Crosshair
} from 'lucide-react';
import { toast } from 'sonner';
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
import DashboardLayout from '@/components/DashboardLayout';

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
  const { apiKey } = useGoogleMaps();
  
  const { 
    latitude, 
    longitude, 
    accuracy,
    speed,
    heading,
    isLoading: geoLoading, 
    error: geoError,
    isWatching,
    startWatching,
    centerOnLocation 
  } = useGeolocation(true);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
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
  const completedDeliveries = deliveries.filter(d => d.status === 'completed');

  const driverPosition = latitude && longitude ? { lat: latitude, lng: longitude } : null;

  const totalEstimatedTime = pendingDeliveries.reduce((sum, d) => sum + (d.estimated_time || 0), 0);

  // Fetch deliveries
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

  // Update driver location in database
  const updateDriverLocation = async () => {
    if (!session?.user?.id || !latitude || !longitude) return;

    try {
      const { error } = await supabase
        .from('driver_locations')
        .upsert({
          driver_id: session.user.id,
          lat: latitude,
          lng: longitude,
          speed: speed || null,
          heading: heading || null,
          is_online: true,
          updated_at: new Date().toISOString(),
        });

      if (error) throw error;
    } catch (error) {
      console.error('Error updating location:', error);
    }
  };

  // Subscribe to real-time delivery updates
  useEffect(() => {
    if (!session?.user?.id) return;

    const channel = supabase
      .channel('driver-deliveries')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'deliveries',
          filter: `driver_id=eq.${session.user.id}`,
        },
        (payload) => {
          console.log('Delivery update:', payload);
          fetchDeliveries();
          
          if (payload.eventType === 'INSERT') {
            toast.info('Nouvelle livraison assignée!');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);

  useEffect(() => {
    fetchDeliveries();
  }, [session?.user?.id]);

  // Update location every 30 seconds
  useEffect(() => {
    if (latitude && longitude) {
      updateDriverLocation();
    }

    const interval = setInterval(() => {
      if (latitude && longitude) {
        updateDriverLocation();
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [latitude, longitude, session?.user?.id]);

  // Set offline on unmount
  useEffect(() => {
    return () => {
      if (session?.user?.id) {
        supabase
          .from('driver_locations')
          .update({ is_online: false })
          .eq('driver_id', session.user.id);
      }
    };
  }, [session?.user?.id]);

  const handleStartComplete = (delivery: Delivery) => {
    setDeliveryToComplete(delivery);
    setIsPhotoModalOpen(true);
  };

  const handlePhotoTaken = async (photoUrl: string) => {
    if (!deliveryToComplete || !session?.user?.id) return;

    try {
      // Upload photo to storage if it's a base64 image
      let finalPhotoUrl = photoUrl;
      
      if (photoUrl.startsWith('data:')) {
        const base64Data = photoUrl.split(',')[1];
        const fileName = `${deliveryToComplete.id}_${Date.now()}.jpg`;
        
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('delivery-photos')
          .upload(fileName, decode(base64Data), {
            contentType: 'image/jpeg',
          });

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('delivery-photos')
          .getPublicUrl(fileName);

        finalPhotoUrl = publicUrl;
      }

      // Update delivery
      const { error: updateError } = await supabase
        .from('deliveries')
        .update({
          status: 'completed',
          photo_url: finalPhotoUrl,
          completed_at: new Date().toISOString(),
        })
        .eq('id', deliveryToComplete.id);

      if (updateError) throw updateError;

      // Add to history
      const { error: historyError } = await supabase
        .from('delivery_history')
        .insert({
          delivery_id: deliveryToComplete.id,
          driver_id: session.user.id,
          company_id: deliveryToComplete.company_id,
          address: deliveryToComplete.address,
          customer_name: deliveryToComplete.customer_name,
          distance: deliveryToComplete.estimated_distance,
          duration: deliveryToComplete.estimated_time,
        });

      if (historyError) console.error('History error:', historyError);

      toast.success('Livraison terminée!');
      fetchDeliveries();
      setDeliveryToComplete(null);
    } catch (error: any) {
      toast.error('Erreur lors de la validation');
      console.error(error);
    }
  };

  const handleNavigate = (delivery: Delivery) => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${delivery.lat},${delivery.lng}&travelmode=driving`;
    window.open(url, '_blank');
  };

  const handleOptimizeRoute = async () => {
    if (pendingDeliveries.length < 2 || !driverPosition) {
      toast.info('Au moins 2 livraisons nécessaires');
      return;
    }

    toast.success('Itinéraire optimisé!');
  };

  const handleLogout = async () => {
    if (session?.user?.id) {
      await supabase
        .from('driver_locations')
        .update({ is_online: false })
        .eq('driver_id', session.user.id);
    }
    logout();
    navigate('/auth');
  };

  const handleCenterOnLocation = () => {
    centerOnLocation();
    toast.success('Position mise à jour');
  };

  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h${mins > 0 ? ` ${mins}min` : ''}`;
    }
    return `${mins}min`;
  };

  const checkScheduleOverrun = () => {
    if (!driverSchedule) return null;
    
    const [endHour, endMinute] = driverSchedule.endTime.split(':').map(Number);
    const endMinutes = endHour * 60 + endMinute;
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const remainingTime = endMinutes - currentMinutes;
    
    if (totalEstimatedTime > remainingTime) {
      return remainingTime;
    }
    return null;
  };

  const scheduleWarning = checkScheduleOverrun();

  const tabs = [
    { id: 'map' as TabType, icon: MapPin, label: 'Carte' },
    { id: 'history' as TabType, icon: History, label: 'Historique' },
    { id: 'stats' as TabType, icon: BarChart3, label: 'Stats' },
    { id: 'affiliation' as TabType, icon: Building2, label: 'Entreprises' },
  ];

  return (
    <div className="h-screen flex flex-col bg-background mobile-safe-area">
      {/* Header */}
      <header className="bg-card border-b border-border px-4 py-3 flex items-center justify-between z-20">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setIsMenuOpen(true)}
            className="p-2 hover:bg-muted rounded-xl transition-colors"
          >
            <Menu className="w-5 h-5 text-foreground" />
          </button>
          <div>
            <h1 className="font-semibold text-foreground">Bonjour, {user?.name?.split(' ')[0] || 'Livreur'}</h1>
            <p className="text-xs text-muted-foreground">
              {pendingDeliveries.length} livraison{pendingDeliveries.length > 1 ? 's' : ''} restante{pendingDeliveries.length > 1 ? 's' : ''}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* GPS Status with accuracy */}
          <div className={`flex items-center gap-1 sm:gap-1.5 text-xs px-2 sm:px-2.5 py-1 rounded-full ${
            isWatching ? 'bg-success/10 text-success' : geoError ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'
          }`}>
            {geoLoading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Crosshair className="w-3 h-3" />
            )}
            <span className="hidden sm:inline">
              {isWatching ? (accuracy ? `±${Math.round(accuracy)}m` : 'GPS actif') : geoError ? 'Erreur' : 'GPS...'}
            </span>
            <span className="sm:hidden">
              {isWatching ? (accuracy ? `±${Math.round(accuracy)}m` : 'OK') : geoError ? '!' : '...'}
            </span>
          </div>

          {/* Return home button */}
          {driverSchedule?.returnAddress && (
            <button
              onClick={() => {
                if (driverSchedule.returnLat && driverSchedule.returnLng) {
                  const url = `https://www.google.com/maps/dir/?api=1&destination=${driverSchedule.returnLat},${driverSchedule.returnLng}&travelmode=driving`;
                  window.open(url, '_blank');
                }
              }}
              className="flex items-center gap-1 sm:gap-1.5 text-xs px-2 sm:px-2.5 py-1 bg-primary/10 text-primary rounded-full hover:bg-primary/20 transition-colors"
            >
              <Home className="w-3 h-3" />
              <span className="hidden sm:inline">Rentrer</span>
            </button>
          )}

          {driverSchedule && (
            <div className="hidden sm:flex items-center gap-1.5 text-sm text-muted-foreground bg-muted px-3 py-1.5 rounded-full">
              <Timer className="w-4 h-4" />
              <span>Fin: {driverSchedule.endTime}</span>
            </div>
          )}
        </div>
      </header>

      {/* Schedule Warning */}
      <AnimatePresence>
        {scheduleWarning !== null && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="bg-warning/10 border-b border-warning/20 px-4 py-2.5"
          >
            <div className="flex items-center gap-2 text-warning">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <p className="text-sm">
                Attention: Le temps estimé dépasse votre horaire de fin de {formatTime(totalEstimatedTime - scheduleWarning)}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tab Navigation */}
      <div className="bg-card border-b border-border px-4 py-2">
        <div className="flex gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'map' && (
          <div className="h-full flex flex-col">
            {/* Map */}
            <div className="flex-1 relative">
              <DeliveryMap 
                deliveries={pendingDeliveries.map(d => ({
                  id: d.id,
                  address: d.address,
                  lat: d.lat,
                  lng: d.lng,
                  customerName: d.customer_name,
                  customerPhone: d.customer_phone || undefined,
                  status: d.status as any,
                  order: d.order_index,
                  estimatedTime: d.estimated_time || undefined,
                  estimatedDistance: d.estimated_distance || undefined,
                }))}
                activeDeliveryId={activeDeliveryId}
                driverPosition={driverPosition}
              />

              {/* Floating Buttons */}
              {pendingDeliveries.length > 1 && (
                <motion.button
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  onClick={handleOptimizeRoute}
                  className="absolute top-4 right-4 bg-card shadow-lg border border-border px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium text-foreground hover:bg-muted transition-colors z-10"
                >
                  <Route className="w-4 h-4 text-primary" />
                  <span className="hidden sm:inline">Optimiser</span>
                </motion.button>
              )}

              <button 
                onClick={handleCenterOnLocation}
                disabled={geoLoading}
                className="absolute bottom-28 sm:bottom-32 right-3 sm:right-4 w-10 h-10 sm:w-12 sm:h-12 bg-card shadow-lg border border-border rounded-full flex items-center justify-center text-foreground hover:bg-muted transition-colors z-10 disabled:opacity-50"
              >
                {geoLoading ? (
                  <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                ) : (
                  <Locate className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </button>

              <button
                onClick={fetchDeliveries}
                className="absolute bottom-28 sm:bottom-32 left-3 sm:left-4 w-10 h-10 sm:w-12 sm:h-12 bg-card shadow-lg border border-border rounded-full flex items-center justify-center text-foreground hover:bg-muted transition-colors z-10"
              >
                <RefreshCw className={`w-4 h-4 sm:w-5 sm:h-5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Deliveries List */}
            <motion.div 
              initial={{ y: 100 }}
              animate={{ y: 0 }}
              className="bg-card border-t border-border rounded-t-3xl shadow-xl z-10"
              style={{ maxHeight: '45%' }}
            >
              <div className="px-4 py-3 border-b border-border">
                <div className="w-12 h-1 bg-muted rounded-full mx-auto mb-3" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                      <Navigation className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <h2 className="font-semibold text-foreground">Mes Livraisons</h2>
                      <p className="text-xs text-muted-foreground">
                        Temps estimé: {formatTime(totalEstimatedTime)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-success font-medium">{completedDeliveries.length}</span>
                    <span className="text-muted-foreground">/</span>
                    <span className="font-medium">{deliveries.length}</span>
                  </div>
                </div>
              </div>

              <div className="overflow-y-auto" style={{ maxHeight: 'calc(45vh - 120px)' }}>
                {isLoading ? (
                  <div className="p-8 text-center">
                    <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />
                  </div>
                ) : pendingDeliveries.length === 0 ? (
                  <div className="p-8 text-center">
                    <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
                      <CheckCircle2 className="w-8 h-8 text-success" />
                    </div>
                    <h3 className="font-medium text-foreground mb-1">Tout est livré!</h3>
                    <p className="text-sm text-muted-foreground">Aucune livraison en attente</p>
                  </div>
                ) : (
                  <div className="p-4 space-y-3">
                    {pendingDeliveries.map((delivery, index) => (
                      <motion.div
                        key={delivery.id}
                        layout
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.1 }}
                        className={`delivery-card ${activeDeliveryId === delivery.id ? 'ring-2 ring-primary' : ''}`}
                      >
                        <div className="flex items-start gap-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                            index === 0 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                          }`}>
                            {index + 1}
                          </div>
                          
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-medium text-foreground truncate">{delivery.customer_name}</span>
                              {index === 0 && (
                                <span className="status-badge status-active">En cours</span>
                              )}
                            </div>
                            
                            <div className="flex items-center gap-1.5 text-sm text-muted-foreground mb-2">
                              <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                              <span className="truncate">{delivery.address}</span>
                            </div>
                            
                            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                              {delivery.estimated_time && (
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {formatTime(delivery.estimated_time)}
                                </span>
                              )}
                              {delivery.customer_phone && (
                                <a 
                                  href={`tel:${delivery.customer_phone}`}
                                  className="flex items-center gap-1 text-primary"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                  Appeler
                                </a>
                              )}
                              <button
                                onClick={() => handleNavigate(delivery)}
                                className="flex items-center gap-1 text-primary"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                GPS
                              </button>
                            </div>
                          </div>

                          {index === 0 && (
                            <button
                              onClick={() => handleStartComplete(delivery)}
                              className="flex-shrink-0 w-12 h-12 bg-success text-success-foreground rounded-xl flex flex-col items-center justify-center hover:bg-success/90 transition-colors"
                            >
                              <Camera className="w-5 h-5" />
                              <span className="text-[10px] mt-0.5">Photo</span>
                            </button>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="h-full overflow-y-auto p-4">
            <DeliveryHistory />
          </div>
        )}

        {activeTab === 'stats' && (
          <div className="h-full overflow-y-auto p-4">
            <DeliveryStats />
          </div>
        )}

        {activeTab === 'affiliation' && (
          <div className="h-full overflow-y-auto p-4">
            <DriverAffiliation isDriver={true} />
          </div>
        )}
      </div>

      {/* Add Delivery FAB - Only on map tab */}
      {activeTab === 'map' && (
        <button
          onClick={() => setIsAddSheetOpen(true)}
          className="floating-button"
        >
          <Plus className="w-6 h-6" />
        </button>
      )}

      {/* Side Menu */}
      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMenuOpen(false)}
              className="fixed inset-0 bg-foreground/20 backdrop-blur-sm z-40"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25 }}
              className="fixed left-0 top-0 bottom-0 w-80 bg-card border-r border-border z-50 mobile-safe-area"
            >
              <div className="p-6">
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center">
                      <Truck className="w-6 h-6 text-primary-foreground" />
                    </div>
                    <div>
                      <h2 className="font-semibold text-foreground">{user?.name}</h2>
                      <p className="text-sm text-muted-foreground">{user?.email}</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => setIsMenuOpen(false)}
                    className="p-2 hover:bg-muted rounded-xl transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* GPS Info */}
                <div className="mb-6 p-4 bg-muted/50 rounded-xl">
                  <div className="flex items-center gap-2 mb-2">
                    <Crosshair className={`w-4 h-4 ${isWatching ? 'text-success' : 'text-muted-foreground'}`} />
                    <span className="text-sm font-medium text-foreground">Géolocalisation</span>
                  </div>
                  {driverPosition ? (
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">
                        Position: {driverPosition.lat.toFixed(6)}, {driverPosition.lng.toFixed(6)}
                      </p>
                      {accuracy && (
                        <p className="text-xs text-muted-foreground">
                          Précision: <span className={accuracy < 20 ? 'text-success' : accuracy < 50 ? 'text-warning' : 'text-destructive'}>±{Math.round(accuracy)}m</span>
                        </p>
                      )}
                    </div>
                  ) : geoError ? (
                    <p className="text-xs text-destructive">{geoError}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground">Recherche de position...</p>
                  )}
                </div>

                <nav className="space-y-2">
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      setIsScheduleModalOpen(true);
                    }}
                    className="nav-item w-full"
                  >
                    <Clock className="w-5 h-5" />
                    Mes horaires
                  </button>
                  
                  <button 
                    onClick={() => {
                      setIsMenuOpen(false);
                      setActiveTab('affiliation');
                    }}
                    className="nav-item w-full"
                  >
                    <Building2 className="w-5 h-5" />
                    Mes entreprises
                  </button>

                  <button 
                    onClick={() => {
                      setIsMenuOpen(false);
                      setActiveTab('stats');
                    }}
                    className="nav-item w-full"
                  >
                    <BarChart3 className="w-5 h-5" />
                    Statistiques
                  </button>
                  
                  <button 
                    onClick={() => {
                      setIsMenuOpen(false);
                      setIsFavoritesOpen(true);
                    }}
                    className="nav-item w-full"
                  >
                    <Star className="w-5 h-5" />
                    Mes favoris
                  </button>
                  
                  <button 
                    onClick={() => {
                      setIsMenuOpen(false);
                      setIsSettingsOpen(true);
                    }}
                    className="nav-item w-full"
                  >
                    <Settings className="w-5 h-5" />
                    Paramètres
                  </button>
                </nav>

                <div className="absolute bottom-6 left-6 right-6">
                  <button 
                    onClick={handleLogout}
                    className="nav-item w-full text-destructive hover:bg-destructive/10"
                  >
                    <LogOut className="w-5 h-5" />
                    Déconnexion
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Add Delivery Sheet */}
      <AddDeliverySheet 
        isOpen={isAddSheetOpen} 
        onClose={() => setIsAddSheetOpen(false)} 
      />

      {/* Driver Schedule Modal */}
      <DriverScheduleModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
      />

      {/* Photo Capture Modal */}
      {deliveryToComplete && (
        <PhotoCaptureModal
          isOpen={isPhotoModalOpen}
          onClose={() => {
            setIsPhotoModalOpen(false);
            setDeliveryToComplete(null);
          }}
          onPhotoTaken={handlePhotoTaken}
          deliveryId={deliveryToComplete.id}
        />
      )}

      {/* Chat Button */}
      <button
        onClick={() => setIsChatOpen(true)}
        className="fixed bottom-24 right-4 w-12 h-12 sm:w-14 sm:h-14 bg-primary text-primary-foreground rounded-full shadow-lg flex items-center justify-center hover:bg-primary/90 transition-colors z-30"
      >
        <MessageCircle className="w-5 h-5 sm:w-6 sm:h-6" />
      </button>

      {/* Chat Component */}
      <ChatComponent
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        userType="driver"
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      {/* Favorites Modal */}
      <FavoriteAddresses
        isOpen={isFavoritesOpen}
        onClose={() => setIsFavoritesOpen(false)}
        mode="manage"
      />
    </div>
  );
};

// Helper function to decode base64
function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export default DriverDashboard;
