import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

// Layout & UI
import DashboardLayout from '@/components/DashboardLayout';
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";

// Icons
import {
  LayoutDashboard, Truck, Package, Users, Settings, Plus, 
  Clock, CheckCircle2, Search, Filter, Trash2, RefreshCw, 
  Navigation, History, BarChart3, UserPlus, Image, X, MessageCircle,
  Star, Loader2, Edit2, ArrowUp, ArrowDown, Minus
} from 'lucide-react';

// Components
import DeliveryMap from '@/components/DeliveryMap';
import AddDeliverySheet from '@/components/AddDeliverySheet';
import RealTimeTracking from '@/components/RealTimeTracking';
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
  driver_id: string | null;
  created_at: string;
  priority?: 'low' | 'medium' | 'high';
}

interface Driver {
  id: string;
  name: string;
  email: string;
  is_online: boolean;
  deliveries_count: number;
}

type TabType = 'overview' | 'deliveries' | 'tracking' | 'drivers' | 'history' | 'stats';

const CompanyDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout, companyId, session } = useAuth();

  // --- State ---
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  
  // Modals State
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);
  const [editingDelivery, setEditingDelivery] = useState<Delivery | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [assigningDelivery, setAssigningDelivery] = useState<string | null>(null);

  const [newDriverEmail, setNewDriverEmail] = useState('');
  const [isAddingDriver, setIsAddingDriver] = useState(false);

  // --- Logic & API ---
  const fetchDeliveries = async () => {
    if (!companyId) return;
    try {
      const { data, error } = await supabase.from('deliveries').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
      if (error) throw error;
      setDeliveries(data || []);
    } catch (error) { console.error(error); } finally { setIsLoading(false); }
  };

  const fetchDrivers = async () => {
    if (!companyId) return;
    try {
      const { data: affiliations } = await supabase.from('driver_affiliations').select('driver_id').eq('company_id', companyId).eq('status', 'approved');
      const driverIds = (affiliations || []).map(a => a.driver_id);
      if (driverIds.length === 0) { setDrivers([]); return; }

      const driversWithInfo = await Promise.all(
        driverIds.map(async (driverId) => {
          const { data: profile } = await supabase.from('profiles').select('name, email').eq('user_id', driverId).single();
          const { data: location } = await supabase.from('driver_locations').select('is_online').eq('driver_id', driverId).maybeSingle();
          const { count } = await supabase.from('deliveries').select('*', { count: 'exact', head: true }).eq('driver_id', driverId).in('status', ['pending', 'in_progress']);
          return { id: driverId, name: profile?.name || 'Livreur', email: profile?.email || '', is_online: location?.is_online || false, deliveries_count: count || 0 };
        })
      );
      setDrivers(driversWithInfo);
    } catch (error) { console.error(error); }
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDriverEmail.trim() || !companyId) return;
    setIsAddingDriver(true);

    try {
      const { data: profile, error: searchError } = await supabase
        .from('profiles')
        .select('user_id, name')
        .eq('email', newDriverEmail.trim().toLowerCase())
        .maybeSingle();

      if (searchError || !profile) {
        throw new Error("Livreur introuvable. Il doit d'abord créer son compte.");
      }

      const { error: linkError } = await supabase
        .from('driver_affiliations')
        .insert({
          company_id: companyId,
          driver_id: profile.user_id,
          status: 'approved'
        });

      if (linkError) {
        if (linkError.code === '23505') throw new Error("Déjà dans votre équipe.");
        throw linkError;
      }

      toast.success(`${profile.name} ajouté à l'équipe !`);
      setNewDriverEmail('');
      fetchDrivers();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsAddingDriver(false);
    }
  };

  useEffect(() => {
    if (!companyId) return;
    const channel = supabase.channel('company-deliveries').on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries', filter: `company_id=eq.${companyId}` }, () => fetchDeliveries()).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [companyId]);

  useEffect(() => { fetchDeliveries(); fetchDrivers(); }, [companyId]);

  const handleLogout = () => { logout(); navigate('/auth'); };
  const handleDeleteDelivery = async (id: string) => { try { await supabase.from('deliveries').delete().eq('id', id); toast.success('Supprimé'); fetchDeliveries(); } catch { toast.error('Erreur'); } };
  const handleAssignDriver = async (deliveryId: string, driverId: string) => { try { await supabase.from('deliveries').update({ driver_id: driverId, status: 'pending' }).eq('id', deliveryId); toast.success('Assigné'); setAssigningDelivery(null); fetchDeliveries(); } catch { toast.error("Erreur"); } };

  // --- Tri Priorité ---
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  const sortedDeliveries = [...deliveries].sort((a, b) => {
    return (priorityOrder[a.priority || 'medium'] || 1) - (priorityOrder[b.priority || 'medium'] || 1);
  });

  const getPriorityBadge = (priority?: string) => {
    switch (priority) {
      case 'high': return <Badge className="bg-red-500 hover:bg-red-600 gap-1"><ArrowUp className="w-3 h-3"/> Haute</Badge>;
      case 'medium': return <Badge className="bg-orange-500 hover:bg-orange-600 gap-1"><Minus className="w-3 h-3"/> Moyenne</Badge>;
      default: return <Badge className="bg-blue-500 hover:bg-blue-600 gap-1"><ArrowDown className="w-3 h-3"/> Basse</Badge>;
    }
  };

  const pendingDeliveries = deliveries.filter(d => d.status === 'pending');
  const inProgressDeliveries = deliveries.filter(d => d.status === 'in_progress');
  const completedDeliveries = deliveries.filter(d => d.status === 'completed');

  const filteredDeliveries = sortedDeliveries.filter(d =>
    d.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.customer_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const stats = [
    { label: 'En attente', value: pendingDeliveries.length, icon: Clock, color: 'text-warning', bgColor: 'bg-warning/10' },
    { label: 'En cours', value: inProgressDeliveries.length, icon: Truck, color: 'text-primary', bgColor: 'bg-primary/10' },
    { label: 'Terminées', value: completedDeliveries.length, icon: CheckCircle2, color: 'text-success', bgColor: 'bg-success/10' },
    { label: 'Livreurs actifs', value: drivers.filter(d => d.is_online).length, icon: Users, color: 'text-foreground', bgColor: 'bg-muted' },
  ];

  const SidebarContent = (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="px-2 text-xs font-semibold text-muted-foreground uppercase mb-2">Gestion</p>
        <Button variant={activeTab === 'overview' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('overview')}>
          <LayoutDashboard className="w-4 h-4" /> Vue d'ensemble
        </Button>
        <Button variant={activeTab === 'deliveries' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('deliveries')}>
          <Package className="w-4 h-4" /> Livraisons
        </Button>
        <Button variant={activeTab === 'tracking' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('tracking')}>
          <Navigation className="w-4 h-4" /> Suivi temps réel
        </Button>
        <Button variant={activeTab === 'drivers' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('drivers')}>
          <Users className="w-4 h-4" /> Livreurs
        </Button>
      </div>
      <Separator />
      <div className="space-y-1">
        <p className="px-2 text-xs font-semibold text-muted-foreground uppercase mb-2">Analyse</p>
        <Button variant={activeTab === 'history' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('history')}>
          <History className="w-4 h-4" /> Historique
        </Button>
        <Button variant={activeTab === 'stats' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('stats')}>
          <BarChart3 className="w-4 h-4" /> Statistiques
        </Button>
      </div>
      <Separator />
      <div className="space-y-1">
        <p className="px-2 text-xs font-semibold text-muted-foreground uppercase mb-2">Configuration</p>
        <Button variant="ghost" className="w-full justify-start gap-3" onClick={() => setIsFavoritesOpen(true)}>
          <Star className="w-4 h-4" /> Favoris
        </Button>
        <Button variant="ghost" className="w-full justify-start gap-3" onClick={() => setIsSettingsOpen(true)}>
          <Settings className="w-4 h-4" /> Paramètres
        </Button>
      </div>
    </div>
  );

  return (
    <DashboardLayout
      user={user}
      onLogout={handleLogout}
      title="Administration"
      sidebarContent={SidebarContent}
    >
      <div className="flex flex-col h-full bg-background">
        <header className="bg-card border-b border-border px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between shrink-0">
          <div className="hidden md:block">
            <h2 className="text-xl font-semibold text-foreground">
              {activeTab === 'overview' ? "Vue d'ensemble" : 
               activeTab === 'deliveries' ? "Livraisons" :
               activeTab === 'tracking' ? "Suivi temps réel" :
               activeTab === 'drivers' ? "Gestion Livreurs" :
               activeTab === 'history' ? "Historique" : "Statistiques"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Button variant="outline" size="sm" onClick={() => { fetchDeliveries(); fetchDrivers(); }} className="gap-2 h-9">
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualiser</span>
            </Button>
            <Button size="sm" onClick={() => { setEditingDelivery(null); setIsAddSheetOpen(true); }} className="gap-2 h-9 bg-primary text-primary-foreground">
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouvelle livraison</span>
            </Button>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-3 sm:p-6 pb-24 sm:pb-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {stats.map((stat, index) => (
                  <motion.div
                    key={stat.label}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between"
                  >
                    <div className="flex justify-between items-start mb-2">
                       <div className={`p-2 rounded-lg ${stat.bgColor}`}>
                          <stat.icon className={`w-4 h-4 ${stat.color}`} />
                       </div>
                       <span className="text-2xl font-bold">{stat.value}</span>
                    </div>
                    <p className="text-xs text-muted-foreground font-medium">{stat.label}</p>
                  </motion.div>
                ))}
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <div className="xl:col-span-1 space-y-4">
                  <h3 className="font-bold text-base flex items-center gap-2">Courses en attente ({pendingDeliveries.length})</h3>
                  <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
                    {sortedDeliveries.filter(d => d.status !== 'completed').map((delivery) => (
                      <div key={delivery.id} className="p-4 bg-card border rounded-xl shadow-sm hover:shadow-md transition-all group relative">
                        <div className="flex justify-between items-start">
                          <div className="min-w-0 pr-8">
                            <h4 className="font-bold text-sm truncate">{delivery.customer_name}</h4>
                            <p className="text-xs text-muted-foreground truncate">{delivery.address}</p>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            {getPriorityBadge(delivery.priority)}
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity absolute top-2 right-2"
                              onClick={() => {
                                setEditingDelivery(delivery);
                                setIsAddSheetOpen(true);
                              }}
                            >
                              <Edit2 className="w-4 h-4 text-primary" />
                            </Button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between mt-3">
                           <Badge variant="secondary" className="text-[10px] uppercase tracking-tighter">
                             {delivery.status.replace('_', ' ')}
                           </Badge>
                           {!delivery.driver_id && (
                              <Button size="sm" variant="link" className="h-auto p-0 text-[10px]" onClick={() => setAssigningDelivery(delivery.id)}>
                                + Assigner
                              </Button>
                           )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="xl:col-span-2 bg-card border border-border rounded-2xl overflow-hidden h-64 sm:h-[500px]">
                  <DeliveryMap deliveries={[...pendingDeliveries, ...inProgressDeliveries].map(d => ({ id: d.id, address: d.address, lat: d.lat, lng: d.lng, customerName: d.customer_name, customerPhone: d.customer_phone || undefined, status: d.status as any, order: d.order_index, estimatedTime: d.estimated_time || undefined, estimatedDistance: d.estimated_distance || undefined }))} showAllMarkers />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'deliveries' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Rechercher..." className="w-full pl-9 pr-4 py-2 text-sm bg-background border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" />
                </div>
                <Button variant="outline" size="icon"><Filter className="w-4 h-4" /></Button>
              </div>
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 border-b">
                       <tr><th className="px-4 py-3 text-left">Client</th><th className="px-4 py-3 text-left">Livreur</th><th className="px-4 py-3 text-left">Statut</th><th className="px-4 py-3 text-right">Action</th></tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredDeliveries.map((delivery) => (
                        <tr key={delivery.id}>
                          <td className="px-4 py-3">
                            <div className="font-medium">{delivery.customer_name}</div>
                            <div className="text-xs text-muted-foreground truncate max-w-[150px]">{delivery.address}</div>
                          </td>
                          <td className="px-4 py-3">
                            {delivery.driver_id ? (
                                <span className="text-sm font-medium">{drivers.find(d => d.id === delivery.driver_id)?.name || 'Assigné'}</span>
                            ) : (
                                <Button size="sm" variant="link" className="p-0 h-auto gap-1" onClick={() => setAssigningDelivery(delivery.id)}>
                                    <UserPlus className="w-3 h-3" /> Assigner
                                </Button>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${delivery.status === 'completed' ? 'bg-success/10 text-success' : 'bg-yellow-100 text-yellow-800'}`}>
                              {delivery.status === 'completed' ? 'Terminé' : 'En cours'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right flex justify-end gap-1">
                             <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => { setEditingDelivery(delivery); setIsAddSheetOpen(true); }}><Edit2 className="w-4 h-4" /></Button>
                             <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleDeleteDelivery(delivery.id)}><Trash2 className="w-4 h-4" /></Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tracking' && <RealTimeTracking />}
          {activeTab === 'drivers' && (
            <div className="space-y-6">
               <div className="bg-card border border-dashed border-border p-4 rounded-xl max-w-xl mx-auto">
                  <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
                    <UserPlus className="w-4 h-4" /> Ajouter un livreur à l'équipe
                  </h3>
                  <form onSubmit={handleAddDriver} className="flex gap-2">
                    <input 
                      type="email" 
                      placeholder="Email du livreur..." 
                      className="flex-1 bg-background border rounded-lg px-3 py-2 text-sm outline-none"
                      value={newDriverEmail}
                      onChange={(e) => setNewDriverEmail(e.target.value)}
                      required
                    />
                    <Button size="sm" type="submit" disabled={isAddingDriver}>
                      {isAddingDriver ? <Loader2 className="w-4 h-4 animate-spin" /> : "Ajouter"}
                    </Button>
                  </form>
               </div>

               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {drivers.map(d => (
                    <div key={d.id} className="bg-card border p-4 rounded-xl flex items-center justify-between shadow-sm">
                        <div className="flex items-center gap-3">
                           <div className="w-10 h-10 bg-primary/10 text-primary rounded-full flex items-center justify-center font-bold relative">
                              {d.name.charAt(0)}
                              <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-card ${d.is_online ? 'bg-success' : 'bg-muted-foreground'}`} />
                           </div>
                           <div>
                              <p className="font-bold text-sm">{d.name}</p>
                              <p className="text-[10px] text-muted-foreground">{d.email}</p>
                           </div>
                        </div>
                        <div className="text-right text-[10px] font-bold bg-muted px-2 py-1 rounded-full">
                           {d.deliveries_count} courses
                        </div>
                    </div>
                  ))}
               </div>
               <Separator />
               <DriverAffiliation isDriver={false} />
            </div>
          )}

          {activeTab === 'history' && <DeliveryHistory />}
          {activeTab === 'stats' && <DeliveryStats />}
        </div>
      </div>

      <AddDeliverySheet 
        isOpen={isAddSheetOpen} 
        onClose={() => { setIsAddSheetOpen(false); setEditingDelivery(null); fetchDeliveries(); }} 
        companyId={companyId || undefined}
        drivers={drivers.map(d => ({ id: d.id, name: d.name }))}
        editData={editingDelivery}
      />
      
      <FavoriteAddresses isOpen={isFavoritesOpen} onClose={() => setIsFavoritesOpen(false)} mode="manage" />
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />

      <AnimatePresence>{selectedPhoto && (<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedPhoto(null)} className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"><img src={selectedPhoto} className="max-w-full max-h-full rounded" /></motion.div>)}</AnimatePresence>
      <AnimatePresence>{assigningDelivery && (<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => setAssigningDelivery(null)} className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"><div onClick={e => e.stopPropagation()} className="bg-card p-6 rounded-xl w-full max-w-sm"><h3 className="font-bold mb-4">Choisir un livreur</h3>
        {drivers.length === 0 ? <p className="text-center text-muted-foreground py-4">Aucun livreur disponible</p> : (
            <div className="space-y-2">{drivers.map(d => (<button key={d.id} onClick={() => handleAssignDriver(assigningDelivery, d.id)} className="w-full p-3 bg-muted rounded-lg flex items-center justify-between"><span>{d.name}</span>{d.is_online && <span className="w-2 h-2 bg-success rounded-full"/>}</button>))}</div>
        )}
      <Button variant="outline" className="w-full mt-4" onClick={() => setAssigningDelivery(null)}>Annuler</Button></div></motion.div>)}</AnimatePresence>
      <Button className="fixed bottom-6 right-6 h-12 w-12 rounded-full shadow-lg z-50" onClick={() => setIsChatOpen(true)}><MessageCircle className="w-6 h-6" /></Button>
      <ChatComponent isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} userType="company" companyId={companyId || undefined} />
    </DashboardLayout>
  );
};

export default CompanyDashboard;