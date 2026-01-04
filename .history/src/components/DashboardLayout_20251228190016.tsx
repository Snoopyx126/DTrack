import React, { useState } from 'react';
import { Menu, User, LogOut } from 'lucide-react';
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";

interface DashboardLayoutProps {
  children: React.ReactNode;
  sidebarContent: React.ReactNode;
  user?: { name: string; email: string; avatar_url?: string } | null;
  onLogout: () => void;
  title?: string;
}

const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  sidebarContent,
  user,
  onLogout,
  title
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const SidebarInner = () => (
    <div className="flex flex-col h-full bg-card">
      {/* --- EN-TÊTE SIDEBAR --- */}
      <div className="p-6 flex items-center gap-3 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
        <span className="font-bold text-xl tracking-tight text-primary">DeliveryTrack</span>
      </div>

      <Separator />

      {/* --- NAVIGATION --- */}
      <div className="flex-1 overflow-y-auto py-4 px-3">
        <div onClick={() => setIsOpen(false)} className="space-y-1">
          {sidebarContent}
        </div>
      </div>

      {/* --- PROFIL --- */}
      <div className="p-4 border-t bg-muted/20 mt-auto pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div className="flex items-center gap-3 mb-4">
          <Avatar className="h-9 w-9">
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
          className="w-full justify-start gap-2 h-9" 
          onClick={onLogout}
        >
          <LogOut className="w-4 h-4" />
          Déconnexion
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] bg-background overflow-hidden w-full">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex w-64 flex-col border-r bg-card">
        <SidebarInner />
      </aside>

      {/* Contenu Principal */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative w-full">
        {/* Header Mobile - CORRECTION SAFE AREA ICI */}
        <header className="md:hidden flex items-center justify-between px-4 border-b bg-card z-20 shrink-0 h-[calc(64px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2">
             <h1 className="font-semibold text-lg">{title || 'Dashboard'}</h1>
          </div>

          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="h-6 w-6" />
                <span className="sr-only">Menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-[85%] max-w-[300px] border-none">
              <SidebarInner />
            </SheetContent>
          </Sheet>
        </header>

        <main className="flex-1 overflow-hidden relative w-full">
          {children}
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;