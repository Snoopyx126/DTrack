import React, { useState } from 'react';
import { Menu, X, LogOut, User } from 'lucide-react';
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";

// Remplacez par le chemin de votre logo (dans le dossier public)
const LOGO_URL = "/logo.png"; 

interface DashboardLayoutProps {
  children: React.ReactNode;
  sidebarContent: React.ReactNode; // Les boutons du menu (navigation)
  user?: { name: string; email: string; avatar_url?: string } | null;
  onLogout: () => void;
  title?: string; // Titre affiché en haut sur mobile
}

const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  sidebarContent,
  user,
  onLogout,
  title
}) => {
  const [isOpen, setIsOpen] = useState(false);

  // Contenu commun du menu (Logo + Navigation + Profil bas)
  const SidebarInner = () => (
    <div className="flex flex-col h-full">
      {/* --- LOGO --- */}
      <div className="p-6 flex items-center gap-3">
        <img 
          src={LOGO_URL} 
          alt="Logo" 
          className="h-10 w-auto object-contain"
          onError={(e) => {
            // Fallback si pas d'image : on cache l'img et on affiche du texte
            (e.target as HTMLImageElement).style.display = 'none';
          }} 
        />
        <span className="font-bold text-xl tracking-tight">Delivery Track</span>
      </div>

      <Separator />

      {/* --- NAVIGATION (Injectée depuis le parent) --- */}
      <div className="flex-1 overflow-y-auto py-4 px-3 space-y-2">
        {/* On intercepte les clics pour fermer le menu mobile si besoin */}
        <div onClick={() => setIsOpen(false)}>
          {sidebarContent}
        </div>
      </div>

      {/* --- USER / LOGOUT --- */}
      <div className="p-4 border-t bg-muted/20">
        <div className="flex items-center gap-3 mb-4">
          <Avatar>
            <AvatarImage src={user?.avatar_url} />
            <AvatarFallback><User className="w-4 h-4" /></AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{user?.name || 'Utilisateur'}</p>
            <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
          </div>
        </div>
        <Button 
          variant="destructive" 
          className="w-full justify-start gap-2" 
          onClick={onLogout}
        >
          <LogOut className="w-4 h-4" />
          Déconnexion
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      
      {/* --- SIDEBAR DESKTOP (Cachée sur mobile) --- */}
      <aside className="hidden md:flex w-64 flex-col border-r bg-card">
        <SidebarInner />
      </aside>

      {/* --- CONTENU PRINCIPAL --- */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        
        {/* HEADER MOBILE (Visible uniquement sur mobile) */}
        <header className="md:hidden flex items-center justify-between p-4 border-b bg-card z-20">
          <div className="flex items-center gap-2">
             {/* Petit logo en haut à gauche sur mobile aussi si voulu */}
             <img src={LOGO_URL} alt="Logo" className="h-8 w-8 object-contain" />
             <h1 className="font-semibold text-lg">{title || 'Dashboard'}</h1>
          </div>

          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="h-6 w-6" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-80">
              <SidebarInner />
            </SheetContent>
          </Sheet>
        </header>

        {/* ZONE DE CONTENU (La carte, les stats, etc.) */}
        <main className="flex-1 overflow-hidden relative">
          {children}
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;