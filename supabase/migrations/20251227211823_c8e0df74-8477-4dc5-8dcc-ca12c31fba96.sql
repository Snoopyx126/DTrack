-- Create favorite_addresses table for storing frequently used delivery addresses
CREATE TABLE public.favorite_addresses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  customer_name TEXT,
  customer_phone TEXT,
  notes TEXT,
  label TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.favorite_addresses ENABLE ROW LEVEL SECURITY;

-- Users can manage their own favorite addresses
CREATE POLICY "Users can manage their own favorites"
ON public.favorite_addresses
FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);