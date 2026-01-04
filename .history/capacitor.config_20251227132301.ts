import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lovable.08844a37ac0c458a98a80087569f4465',
  appName: 'DeliveryTracker',
  webDir: 'dist',
  server: {
    url: 'https://08844a37-ac0c-458a-98a8-0087569f4465.lovableproject.com?forceHideBadge=true',
    cleartext: true
  },
  plugins: {
    Geolocation: {
      permissions: ['location']
    }
  }
};

export default config;
