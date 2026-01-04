import React, { useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, X, Check, RotateCcw, Upload, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

interface PhotoCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPhotoTaken: (photoUrl: string) => void;
  deliveryId: string;
}

const PhotoCaptureModal: React.FC<PhotoCaptureModalProps> = ({
  isOpen,
  onClose,
  onPhotoTaken,
  deliveryId,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const startCamera = useCallback(async () => {
    try {
      setCameraError(null);
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play();
      }
      setStream(mediaStream);
      setIsCapturing(true);
    } catch (error: any) {
      console.error('Camera error:', error);
      setCameraError('Impossible d\'accéder à la caméra. Utilisez l\'upload de fichier.');
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setIsCapturing(false);
  }, [stream]);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0);
      const imageData = canvas.toDataURL('image/jpeg', 0.8);
      setCapturedImage(imageData);
      stopCamera();
    }
  }, [stopCamera]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCapturedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const retakePhoto = () => {
    setCapturedImage(null);
    startCamera();
  };

  const confirmPhoto = async () => {
    if (!capturedImage) return;

    setIsUploading(true);
    try {
      // For now, we'll use the base64 image directly
      // In production, this should be uploaded to storage
      onPhotoTaken(capturedImage);
      toast.success('Photo enregistrée!');
      handleClose();
    } catch (error) {
      toast.error('Erreur lors de l\'enregistrement de la photo');
    } finally {
      setIsUploading(false);
    }
  };

  const handleClose = () => {
    stopCamera();
    setCapturedImage(null);
    setCameraError(null);
    onClose();
  };

  React.useEffect(() => {
    if (isOpen && !capturedImage) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-foreground/90 flex flex-col"
        >
          {/* Header */}
          <div className="p-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Photo de livraison</h2>
            <button
              onClick={handleClose}
              className="p-2 hover:bg-white/10 rounded-full transition-colors"
            >
              <X className="w-6 h-6 text-white" />
            </button>
          </div>

          {/* Camera/Preview Area */}
          <div className="flex-1 relative">
            {capturedImage ? (
              <img
                src={capturedImage}
                alt="Preview"
                className="w-full h-full object-contain"
              />
            ) : cameraError ? (
              <div className="flex flex-col items-center justify-center h-full text-white text-center px-4">
                <Camera className="w-16 h-16 mb-4 opacity-50" />
                <p className="mb-4">{cameraError}</p>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 bg-white text-foreground px-4 py-2 rounded-xl font-medium"
                >
                  <Upload className="w-5 h-5" />
                  Choisir un fichier
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {!isCapturing && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="w-12 h-12 text-white animate-spin" />
                  </div>
                )}
              </>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* Controls */}
          <div className="p-6 bg-foreground/50 backdrop-blur-lg">
            {capturedImage ? (
              <div className="flex items-center justify-center gap-6">
                <button
                  onClick={retakePhoto}
                  className="flex flex-col items-center gap-2 text-white"
                >
                  <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center">
                    <RotateCcw className="w-6 h-6" />
                  </div>
                  <span className="text-sm">Reprendre</span>
                </button>
                <button
                  onClick={confirmPhoto}
                  disabled={isUploading}
                  className="flex flex-col items-center gap-2 text-white"
                >
                  <div className="w-16 h-16 bg-success rounded-full flex items-center justify-center">
                    {isUploading ? (
                      <Loader2 className="w-7 h-7 animate-spin" />
                    ) : (
                      <Check className="w-7 h-7" />
                    )}
                  </div>
                  <span className="text-sm">Confirmer</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-6">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center gap-2 text-white"
                >
                  <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center">
                    <Upload className="w-6 h-6" />
                  </div>
                  <span className="text-sm">Upload</span>
                </button>
                <button
                  onClick={capturePhoto}
                  disabled={!isCapturing}
                  className="w-20 h-20 bg-white rounded-full flex items-center justify-center disabled:opacity-50"
                >
                  <div className="w-16 h-16 border-4 border-foreground rounded-full" />
                </button>
                <div className="w-14 h-14" /> {/* Spacer */}
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileUpload}
            className="hidden"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default PhotoCaptureModal;
