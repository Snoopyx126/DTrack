import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import {
  LayoutDashboard,
  Truck,
  Package,
  Users,
  Settings,
  LogOut,
  Plus,
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  Search,
  Filter,
  ChevronRight,
  MoreVertical,
  Eye,
  Trash2,
  RefreshCw,
  TrendingUp,
  Route,
  Navigation,
  History,
  BarChart3,
  UserPlus,
  Image,
  X,
  MessageCircle
} from 'lucide-react';
import { toast } from 'sonner';
import DeliveryMap from '@/components/DeliveryMap';
import AddDeliverySheet from '@/components/AddDeliverySheet';
import RealTimeTracking from '@/components/RealTimeTracking';
import DeliveryHistory from '@/components/DeliveryHistory';
import DeliveryStats from '@/components/DeliveryStats';
import DriverAffiliation from '@/components/DriverAffiliation';
import ChatComponent from '@/components/ChatComponent';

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
  driver_id: string | null;
  created_at: string;
}

interface Driver {
  id: string;
  name: string;
  email: string;
  is_online: boolean;
  deliveries_count: number;
}

type TabType = 'overview' | 'deliveries' | 'tracking' | 'drivers' | 'history' | 'stats' | 'settings';

const CompanyDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout, companyId, session } = useAuth();

  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [assigningDelivery, setAssigningDelivery] = useState<string | null>(null);

  const pendingDeliveries = deliveries.filter(d => d.status === 'pending');
  const inProgressDeliveries = deliveries.filter(d => d.status === 'in_progress');
  const completedDeliveries = deliveries.filter(d => d.status === 'completed');

  const totalEstimatedTime = [...pendingDeliveries, ...inProgressDeliveries]
    .reduce((sum, d) => sum + (d.estimated_time || 0), 0);

  const fetchDeliveries = async () => {
    if (!companyId) return;

    try {
      const { data, error } = await supabase
        .from('deliveries')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setDeliveries(data || []);
    } catch (error) {
      console.error('Error fetching deliveries:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchDrivers = async () => {
    if (!companyId) return;

    try {
      // Get affiliated drivers
      const { data: affiliations, error: affError } = await supabase
        .from('driver_affiliations')
        .select('driver_id')
        .eq('company_id', companyId)
        .eq('status', 'approved');

      if (affError) throw affError;

      const driverIds = (affiliations || []).map(a => a.driver_id);

      if (driverIds.length === 0) {
        setDrivers([]);
        return;
      }

      // Get driver profiles and locations
      const driversWithInfo = await Promise.all(
        driverIds.map(async (driverId) => {
          const { data: profile } = await supabase
            .from('profiles')
            .select('name, email')
            .eq('user_id', driverId)
            .single();

          const { data: location } = await supabase
            .from('driver_locations')
            .select('is_online')
            .eq('driver_id', driverId)
            .single();

          const { count } = await supabase
            .from('deliveries')
            .select('*', { count: 'exact', head: true })
            .eq('driver_id', driverId)
            .in('status', ['pending', 'in_progress']);

          return {
            id: driverId,
            name: profile?.name || 'Livreur',
            email: profile?.email || '',
            is_online: location?.is_online || false,
            deliveries_count: count || 0,
          };
        })
      );

      setDrivers(driversWithInfo);
    } catch (error) {
      console.error('Error fetching drivers:', error);
    }
  };

  // Subscribe to real-time updates
  useEffect(() => {
    if (!companyId) return;

    const channel = supabase
      .channel('company-deliveries')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'deliveries',
          filter: `company_id=eq.${companyId}`,
        },
        (payload) => {
          console.log('Delivery update:', payload);
          fetchDeliveries();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [companyId]);

  useEffect(() => {
    fetchDeliveries();
    fetchDrivers();
  }, [companyId]);

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  const handleDeleteDelivery = async (id: string) => {
    try {
      const { error } = await supabase
        .from('deliveries')
        .delete()
        .eq('id', id);

      if (error) throw error;

      toast.success('Livraison supprimée');
      fetchDeliveries();
    } catch (error) {
      toast.error('Erreur lors de la suppression');
    }
  };

  const handleAssignDriver = async (deliveryId: string, driverId: string) => {
    try {
      const { error } = await supabase
        .from('deliveries')
        .update({ driver_id: driverId, status: 'pending' })
        .eq('id', deliveryId);

      if (error) throw error;

      toast.success('Livreur assigné!');
      setAssigningDelivery(null);
      fetchDeliveries();
    } catch (error) {
      toast.error('Erreur lors de l\'assignation');
    }
  };

  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h${mins > 0 ? ` ${mins}min` : ''}`;
    }
    return `${mins}min`;
  };

  const filteredDeliveries = deliveries.filter(d =>
    d.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.customer_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const stats = [
    { 
      label: 'En attente', 
      value: pendingDeliveries.length, 
      icon: Clock, 
      color: 'text-warning',
      bgColor: 'bg-warning/10'
    },
    { 
      label: 'En cours', 
      value: inProgressDeliveries.length, 
      icon: Truck, 
      color: 'text-primary',
      bgColor: 'bg-primary/10'
    },
    { 
      label: 'Terminées', 
      value: completedDeliveries.length, 
      icon: CheckCircle2, 
      color: 'text-success',
      bgColor: 'bg-success/10'
    },
    { 
      label: 'Livreurs actifs', 
      value: drivers.filter(d => d.is_online).length, 
      icon: Users, 
      color: 'text-foreground',
      bgColor: 'bg-muted'
    },
  ];

  const navItems = [
    { id: 'overview' as TabType, label: 'Vue d\'ensemble', icon: LayoutDashboard },
    { id: 'deliveries' as TabType, label: 'Livraisons', icon: Package },
    { id: 'tracking' as TabType, label: 'Suivi temps réel', icon: Navigation },
    { id: 'drivers' as TabType, label: 'Livreurs', icon: Users },
    { id: 'history' as TabType, label: 'Historique', icon: History },
    { id: 'stats' as TabType, label: 'Statistiques', icon: BarChart3 },
    { id: 'settings' as TabType, label: 'Paramètres', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex w-64 bg-card border-r border-border flex-col">
        <div className="p-6">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center">
              <Truck className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-bold text-foreground">DeliveryTracker</h1>
              <p className="text-xs text-muted-foreground">Entreprise</p>
            </div>
          </div>

          <nav className="space-y-1">
            {navItems.map(item => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`nav-item w-full ${activeTab === item.id ? 'nav-item-active' : ''}`}
              >
                <item.icon className="w-5 h-5" />
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-auto p-6 border-t border-border">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-muted rounded-full flex items-center justify-center">
              <span className="text-sm font-medium text-foreground">
                {user?.name?.charAt(0).toUpperCase()}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{user?.name}</p>
              <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
            </div>
          </div>
          <button 
            onClick={handleLogout}
            className="nav-item w-full text-destructive hover:bg-destructive/10"
          >
            <LogOut className="w-5 h-5" />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-h-screen">
        {/* Header */}
        <header className="bg-card border-b border-border px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              {navItems.find(n => n.id === activeTab)?.label}
            </h2>
            <p className="text-sm text-muted-foreground">
              {new Date().toLocaleDateString('fr-FR', { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button 
              onClick={() => {
                fetchDeliveries();
                fetchDrivers();
              }}
              className="btn-secondary flex items-center gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
            <button 
              onClick={() => setIsAddSheetOpen(true)}
              className="btn-primary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Nouvelle livraison
            </button>
          </div>
        </header>

        {/* Content */}
        <div className="flex-1 p-6 overflow-auto">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Stats Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {stats.map((stat, index) => (
                  <motion.div
                    key={stat.label}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="bg-card border border-border rounded-2xl p-5"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className={`w-10 h-10 ${stat.bgColor} rounded-xl flex items-center justify-center`}>
                        <stat.icon className={`w-5 h-5 ${stat.color}`} />
                      </div>
                    </div>
                    <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                    <p className="text-sm text-muted-foreground">{stat.label}</p>
                  </motion.div>
                ))}
              </div>

              {/* Map and Recent Deliveries */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Map */}
                <div className="bg-card border border-border rounded-2xl overflow-hidden h-96">
                  <DeliveryMap 
                    deliveries={[...pendingDeliveries, ...inProgressDeliveries].map(d => ({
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
                    showAllMarkers
                  />
                </div>

                {/* Recent Deliveries */}
                <div className="bg-card border border-border rounded-2xl">
                  <div className="p-4 border-b border-border flex items-center justify-between">
                    <h3 className="font-semibold text-foreground">Livraisons récentes</h3>
                    <button 
                      onClick={() => setActiveTab('deliveries')}
                      className="text-sm text-primary hover:underline"
                    >
                      Voir tout
                    </button>
                  </div>
                  <div className="divide-y divide-border max-h-80 overflow-y-auto">
                    {deliveries.slice(0, 5).map((delivery, index) => (
                      <motion.div
                        key={delivery.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: index * 0.05 }}
                        className="p-4 hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-start gap-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                            delivery.status === 'completed' 
                              ? 'bg-success/10 text-success' 
                              : delivery.status === 'in_progress'
                              ? 'bg-primary/10 text-primary'
                              : 'bg-warning/10 text-warning'
                          }`}>
                            {delivery.status === 'completed' ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <span className="text-xs font-medium">{delivery.order_index}</span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-foreground truncate">{delivery.customer_name}</p>
                            <p className="text-sm text-muted-foreground truncate">{delivery.address}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            {delivery.photo_url && (
                              <button
                                onClick={() => setSelectedPhoto(delivery.photo_url)}
                                className="p-1.5 hover:bg-muted rounded-lg transition-colors"
                              >
                                <Image className="w-4 h-4 text-muted-foreground" />
                              </button>
                            )}
                            <span className={`status-badge ${
                              delivery.status === 'completed' 
                                ? 'status-completed' 
                                : delivery.status === 'in_progress'
                                ? 'status-active'
                                : 'status-pending'
                            }`}>
                              {delivery.status === 'completed' ? 'Terminé' : 
                               delivery.status === 'in_progress' ? 'En cours' : 'En attente'}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                    {deliveries.length === 0 && (
                      <div className="p-8 text-center">
                        <Package className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                        <p className="text-muted-foreground">Aucune livraison pour le moment</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Active Drivers */}
              <div className="bg-card border border-border rounded-2xl">
                <div className="p-4 border-b border-border flex items-center justify-between">
                  <h3 className="font-semibold text-foreground">Livreurs</h3>
                  <button 
                    onClick={() => setActiveTab('drivers')}
                    className="text-sm text-primary hover:underline"
                  >
                    Gérer
                  </button>
                </div>
                <div className="p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {drivers.map(driver => (
                      <div 
                        key={driver.id}
                        className="flex items-center gap-3 p-3 bg-muted/50 rounded-xl"
                      >
                        <div className="relative">
                          <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                            <span className="text-sm font-medium text-primary">
                              {driver.name.charAt(0)}
                            </span>
                          </div>
                          {driver.is_online && (
                            <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-success rounded-full border-2 border-card" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-foreground truncate">{driver.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {driver.deliveries_count} livraisons • {driver.is_online ? 'En ligne' : 'Hors ligne'}
                          </p>
                        </div>
                      </div>
                    ))}
                    {drivers.length === 0 && (
                      <div className="col-span-full text-center py-8">
                        <Users className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                        <p className="text-muted-foreground">Aucun livreur affilié</p>
                        <button
                          onClick={() => setActiveTab('drivers')}
                          className="text-sm text-primary hover:underline mt-2"
                        >
                          Gérer les affiliations
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'deliveries' && (
            <div className="space-y-4">
              {/* Search and Filter */}
              <div className="flex items-center gap-4">
                <div className="flex-1 relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher une livraison..."
                    className="input-field pl-12"
                  />
                </div>
                <button className="btn-secondary flex items-center gap-2">
                  <Filter className="w-4 h-4" />
                  Filtrer
                </button>
              </div>

              {/* Deliveries List */}
              <div className="bg-card border border-border rounded-2xl overflow-hidden">
                <table className="w-full">
                  <thead className="bg-muted/50 border-b border-border">
                    <tr>
                      <th className="text-left text-sm font-medium text-muted-foreground px-4 py-3">#</th>
                      <th className="text-left text-sm font-medium text-muted-foreground px-4 py-3">Client</th>
                      <th className="text-left text-sm font-medium text-muted-foreground px-4 py-3">Adresse</th>
                      <th className="text-left text-sm font-medium text-muted-foreground px-4 py-3">Livreur</th>
                      <th className="text-left text-sm font-medium text-muted-foreground px-4 py-3">Statut</th>
                      <th className="text-right text-sm font-medium text-muted-foreground px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredDeliveries.map((delivery) => (
                      <tr key={delivery.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3 text-sm font-medium text-foreground">{delivery.order_index}</td>
                        <td className="px-4 py-3">
                          <p className="text-sm font-medium text-foreground">{delivery.customer_name}</p>
                          {delivery.customer_phone && (
                            <p className="text-xs text-muted-foreground">{delivery.customer_phone}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-muted-foreground max-w-xs truncate">
                          {delivery.address}
                        </td>
                        <td className="px-4 py-3">
                          {delivery.driver_id ? (
                            <span className="text-sm text-foreground">
                              {drivers.find(d => d.id === delivery.driver_id)?.name || 'Assigné'}
                            </span>
                          ) : (
                            <button
                              onClick={() => setAssigningDelivery(delivery.id)}
                              className="text-sm text-primary hover:underline flex items-center gap-1"
                            >
                              <UserPlus className="w-3 h-3" />
                              Assigner
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`status-badge ${
                            delivery.status === 'completed' 
                              ? 'status-completed' 
                              : delivery.status === 'in_progress'
                              ? 'status-active'
                              : 'status-pending'
                          }`}>
                            {delivery.status === 'completed' ? 'Terminé' : 
                             delivery.status === 'in_progress' ? 'En cours' : 'En attente'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {delivery.photo_url && (
                              <button 
                                onClick={() => setSelectedPhoto(delivery.photo_url)}
                                className="p-2 hover:bg-muted rounded-lg transition-colors"
                              >
                                <Image className="w-4 h-4 text-muted-foreground" />
                              </button>
                            )}
                            <button 
                              onClick={() => handleDeleteDelivery(delivery.id)}
                              className="p-2 hover:bg-destructive/10 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4 text-destructive" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredDeliveries.length === 0 && (
                  <div className="p-8 text-center">
                    <Package className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground">Aucune livraison trouvée</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'tracking' && (
            <RealTimeTracking />
          )}

          {activeTab === 'drivers' && (
            <DriverAffiliation isDriver={false} />
          )}

          {activeTab === 'history' && (
            <DeliveryHistory />
          )}

          {activeTab === 'stats' && (
            <DeliveryStats />
          )}

          {activeTab === 'settings' && (
            <div className="max-w-2xl">
              <div className="bg-card border border-border rounded-2xl p-6">
                <h3 className="font-semibold text-foreground mb-4">Paramètres de l'entreprise</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Nom de l'entreprise
                    </label>
                    <input
                      type="text"
                      defaultValue={user?.name}
                      className="input-field"
                      readOnly
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Email
                    </label>
                    <input
                      type="email"
                      defaultValue={user?.email}
                      className="input-field"
                      readOnly
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Mobile Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border px-4 py-2 flex justify-around mobile-safe-area">
        {navItems.slice(0, 5).map(item => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center gap-1 p-2 ${
              activeTab === item.id ? 'text-primary' : 'text-muted-foreground'
            }`}
          >
            <item.icon className="w-5 h-5" />
            <span className="text-[10px]">{item.label.split(' ')[0]}</span>
          </button>
        ))}
      </nav>

      {/* Add Delivery Sheet */}
      <AddDeliverySheet 
        isOpen={isAddSheetOpen} 
        onClose={() => {
          setIsAddSheetOpen(false);
          fetchDeliveries();
        }}
        companyId={companyId || undefined}
      />

      {/* Photo Preview Modal */}
      <AnimatePresence>
        {selectedPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedPhoto(null)}
            className="fixed inset-0 z-50 bg-foreground/90 flex items-center justify-center p-4"
          >
            <button
              onClick={() => setSelectedPhoto(null)}
              className="absolute top-4 right-4 p-2 text-white hover:bg-white/10 rounded-full"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={selectedPhoto}
              alt="Photo de livraison"
              className="max-w-full max-h-full rounded-xl"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Driver Assignment Modal */}
      <AnimatePresence>
        {assigningDelivery && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAssigningDelivery(null)}
            className="fixed inset-0 z-50 bg-foreground/50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-card rounded-2xl p-6 w-full max-w-md"
            >
              <h3 className="font-semibold text-foreground mb-4">Assigner un livreur</h3>
              
              {drivers.length === 0 ? (
                <div className="text-center py-8">
                  <Users className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                  <p className="text-muted-foreground">Aucun livreur disponible</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {drivers.map((driver) => (
                    <button
                      key={driver.id}
                      onClick={() => handleAssignDriver(assigningDelivery, driver.id)}
                      className="w-full flex items-center gap-3 p-3 bg-muted/50 rounded-xl hover:bg-muted transition-colors text-left"
                    >
                      <div className="relative">
                        <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                          <span className="text-sm font-medium text-primary">
                            {driver.name.charAt(0)}
                          </span>
                        </div>
                        {driver.is_online && (
                          <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-success rounded-full border-2 border-card" />
                        )}
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-foreground">{driver.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {driver.deliveries_count} livraisons • {driver.is_online ? 'En ligne' : 'Hors ligne'}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <button
                onClick={() => setAssigningDelivery(null)}
                className="btn-secondary w-full mt-4"
              >
                Annuler
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chat Button */}
      <button
        onClick={() => setIsChatOpen(true)}
        className="fixed bottom-8 right-8 w-14 h-14 bg-primary text-primary-foreground rounded-full shadow-lg flex items-center justify-center hover:bg-primary/90 transition-colors z-30"
      >
        <MessageCircle className="w-6 h-6" />
      </button>

      {/* Chat Component */}
      <ChatComponent
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        userType="company"
        companyId={companyId || undefined}
      />
    </div>
  );
};

export default CompanyDashboard;
