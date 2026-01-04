import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { format, startOfMonth, endOfMonth, startOfDay, endOfDay, subMonths } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Calendar, Package, Clock, MapPin, ChevronLeft, ChevronRight, TrendingUp, Route } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface HistoryEntry {
  id: string;
  address: string;
  customer_name: string;
  distance: number | null;
  duration: number | null;
  completed_at: string;
}

interface DayStats {
  date: string;
  count: number;
  totalDistance: number;
  totalDuration: number;
  deliveries: HistoryEntry[];
}

const DeliveryHistory: React.FC = () => {
  const { user, companyId } = useAuth();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [monthlyStats, setMonthlyStats] = useState<DayStats[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<DayStats | null>(null);

  const fetchHistory = async () => {
    if (!user) return;

    setIsLoading(true);
    try {
      const start = startOfMonth(currentMonth);
      const end = endOfMonth(currentMonth);

      let query = supabase
        .from('delivery_history')
        .select('*')
        .gte('completed_at', start.toISOString())
        .lte('completed_at', end.toISOString())
        .order('completed_at', { ascending: false });

      if (user.role === 'driver') {
        query = query.eq('driver_id', user.id);
      } else if (companyId) {
        query = query.eq('company_id', companyId);
      }

      const { data, error } = await query;

      if (error) throw error;

      // Group by day
      const grouped: { [key: string]: DayStats } = {};
      
      (data || []).forEach((entry: HistoryEntry) => {
        const dayKey = format(new Date(entry.completed_at), 'yyyy-MM-dd');
        
        if (!grouped[dayKey]) {
          grouped[dayKey] = {
            date: dayKey,
            count: 0,
            totalDistance: 0,
            totalDuration: 0,
            deliveries: [],
          };
        }
        
        grouped[dayKey].count += 1;
        grouped[dayKey].totalDistance += entry.distance || 0;
        grouped[dayKey].totalDuration += entry.duration || 0;
        grouped[dayKey].deliveries.push(entry);
      });

      setMonthlyStats(Object.values(grouped).sort((a, b) => 
        new Date(b.date).getTime() - new Date(a.date).getTime()
      ));
    } catch (error) {
      console.error('Error fetching history:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [user, companyId, currentMonth]);

  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    if (hours > 0) {
      return `${hours}h${mins > 0 ? ` ${mins}min` : ''}`;
    }
    return `${mins}min`;
  };

  const formatDistance = (km: number) => {
    if (km >= 1) {
      return `${km.toFixed(1)} km`;
    }
    return `${Math.round(km * 1000)} m`;
  };

  const totalMonthStats = monthlyStats.reduce(
    (acc, day) => ({
      count: acc.count + day.count,
      distance: acc.distance + day.totalDistance,
      duration: acc.duration + day.totalDuration,
    }),
    { count: 0, distance: 0, duration: 0 }
  );

  const prevMonth = () => setCurrentMonth(subMonths(currentMonth, 1));
  const nextMonth = () => {
    const next = new Date(currentMonth);
    next.setMonth(next.getMonth() + 1);
    if (next <= new Date()) {
      setCurrentMonth(next);
    }
  };

  return (
    <div className="space-y-6">
      {/* Month Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={prevMonth}
          className="p-2 hover:bg-muted rounded-xl transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h3 className="text-lg font-semibold capitalize">
          {format(currentMonth, 'MMMM yyyy', { locale: fr })}
        </h3>
        <button
          onClick={nextMonth}
          disabled={currentMonth >= new Date()}
          className="p-2 hover:bg-muted rounded-xl transition-colors disabled:opacity-50"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Monthly Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-primary/10 rounded-xl p-4 text-center">
          <Package className="w-6 h-6 text-primary mx-auto mb-2" />
          <p className="text-2xl font-bold text-primary">{totalMonthStats.count}</p>
          <p className="text-xs text-muted-foreground">Livraisons</p>
        </div>
        <div className="bg-success/10 rounded-xl p-4 text-center">
          <Route className="w-6 h-6 text-success mx-auto mb-2" />
          <p className="text-2xl font-bold text-success">{formatDistance(totalMonthStats.distance)}</p>
          <p className="text-xs text-muted-foreground">Distance</p>
        </div>
        <div className="bg-warning/10 rounded-xl p-4 text-center">
          <Clock className="w-6 h-6 text-warning mx-auto mb-2" />
          <p className="text-2xl font-bold text-warning">{formatTime(totalMonthStats.duration)}</p>
          <p className="text-xs text-muted-foreground">Temps total</p>
        </div>
      </div>

      {/* Daily List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            Chargement...
          </div>
        ) : monthlyStats.length === 0 ? (
          <div className="text-center py-8">
            <Calendar className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">Aucune livraison ce mois-ci</p>
          </div>
        ) : (
          monthlyStats.map((day, index) => (
            <motion.div
              key={day.date}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="bg-card border border-border rounded-xl overflow-hidden"
            >
              <button
                onClick={() => setSelectedDay(selectedDay?.date === day.date ? null : day)}
                className="w-full p-4 flex items-center justify-between hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-muted rounded-xl flex items-center justify-center">
                    <span className="text-sm font-bold">
                      {format(new Date(day.date), 'd')}
                    </span>
                  </div>
                  <div className="text-left">
                    <p className="font-medium capitalize">
                      {format(new Date(day.date), 'EEEE', { locale: fr })}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {day.count} livraison{day.count > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  <span>{formatDistance(day.totalDistance)}</span>
                  <span>{formatTime(day.totalDuration)}</span>
                  <ChevronRight className={`w-4 h-4 transition-transform ${selectedDay?.date === day.date ? 'rotate-90' : ''}`} />
                </div>
              </button>

              {selectedDay?.date === day.date && (
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: 'auto' }}
                  exit={{ height: 0 }}
                  className="border-t border-border"
                >
                  <div className="p-4 space-y-3">
                    {day.deliveries.map((delivery) => (
                      <div
                        key={delivery.id}
                        className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg"
                      >
                        <MapPin className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{delivery.customer_name}</p>
                          <p className="text-xs text-muted-foreground truncate">{delivery.address}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {format(new Date(delivery.completed_at), 'HH:mm')}
                            {delivery.duration && ` • ${formatTime(delivery.duration)}`}
                            {delivery.distance && ` • ${formatDistance(delivery.distance)}`}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
};

export default DeliveryHistory;
