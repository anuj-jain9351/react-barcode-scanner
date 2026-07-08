import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, DecodeHintType, BarcodeFormat } from '@zxing/library';

const ScannerPage = () => {
  const videoRef = useRef(null);
  const codeReaderRef = useRef(null);
  const streamRef = useRef(null);
  
  const [serialNumber, setSerialNumber] = useState('');
  const [scanning, setScanning] = useState(true);
  const [statusMessage, setStatusMessage] = useState('🔍 Camera initialize ho raha hai...');
  const [copied, setCopied] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);

  if (!codeReaderRef.current) {
    const hints = new Map();
    const formats = [
      BarcodeFormat.CODE_39,
      BarcodeFormat.CODE_128,
      BarcodeFormat.ITF,
      BarcodeFormat.QR_CODE
    ];
    hints.set(DecodeHintType.POSSIBLE_FORMATS, formats);
    codeReaderRef.current = new BrowserMultiFormatReader(hints);
    codeReaderRef.current.timeBetweenDecodingAttempts = 150; 
  }

  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(800, audioCtx.currentTime);
      gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.1);
    } catch (e) {
      console.error("Audio error:", e);
    }
  };

  useEffect(() => {
    const codeReader = codeReaderRef.current;
    if (!scanning || !videoRef.current) return;

    let isComponentMounted = true;

    const startScanning = async () => {
      try {
        setStatusMessage('🔄 Camera access...');
        const videoInputDevices = await codeReader.listVideoInputDevices();
        if (videoInputDevices.length === 0) {
          setStatusMessage('❌ Camera nahi mila.');
          return;
        }

        const backCamera = videoInputDevices.find(device => 
          device.label.toLowerCase().includes('back') || 
          device.label.toLowerCase().includes('environment')
        );
        const selectedDeviceId = backCamera ? backCamera.deviceId : videoInputDevices[0].deviceId;

        setStatusMessage('🔴 Live Scanner Ready...');

        await codeReader.decodeFromVideoDevice(selectedDeviceId, videoRef.current, (result, err) => {
          if (!isComponentMounted) return;

          if (videoRef.current && videoRef.current.srcObject && !streamRef.current) {
            const stream = videoRef.current.srcObject;
            streamRef.current = stream;
            const track = stream.getVideoTracks()[0];
            const capabilities = track.getCapabilities ? track.getCapabilities() : {};
            if (capabilities.torch) {
              setHasTorch(true);
            }
          }

          if (result) {
            const scannedText = result.getText().trim();
            if (navigator.vibrate) navigator.vibrate(100); 
            playBeep();
            setSerialNumber(scannedText);
            setScanning(false);
            setTorchOn(false);
            codeReader.reset();
            streamRef.current = null;
          }
        });

      } catch (error) {
        console.error("Camera Error: ", error);
        setStatusMessage('❌ Permission check karein.');
      }
    };

    const timeoutId = setTimeout(startScanning, 100);

    return () => {
      isComponentMounted = false;
      clearTimeout(timeoutId);
      try {
        codeReader.reset();
        streamRef.current = null;
      } catch(e) {}
    };
  }, [scanning]);

  const toggleTorch = async () => {
    if (!streamRef.current) return;
    try {
      const track = streamRef.current.getVideoTracks()[0];
      const nextTorchState = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: nextTorchState }] });
      setTorchOn(nextTorchState);
    } catch (err) {
      console.error("Torch error:", err);
    }
  };

  const handlePhotoUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setStatusMessage('⌛ Processing photo...');
    setSerialNumber('');
    setCopied(false);

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const maxDim = 1000;
        let width = img.width;
        let height = img.height;
        
        if (width > height && width > maxDim) {
          height *= maxDim / width;
          width = maxDim;
        } else if (height > maxDim) {
          width *= maxDim / height;
          height = maxDim;
        }
        
        canvas.width = width;
        canvas.height = height;
        
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const enhancedImageUrl = canvas.toDataURL('image/jpeg', 0.90);
          const codeReader = codeReaderRef.current;
          codeReader.reset();

          codeReader.decodeFromImageUrl(enhancedImageUrl)
            .then((result) => {
              if (navigator.vibrate) navigator.vibrate(100);
              playBeep();
              setSerialNumber(result.getText().trim());
              setScanning(false);
            })
            .catch((err) => {
              console.error("Image Processing Error: ", err);
              setStatusMessage('❌ Code read nahi ho paaya.');
            });
        }
      };
    };
    reader.readAsDataURL(file);
  };

  const handleRescan = () => {
    setSerialNumber('');
    setScanning(true);
    setCopied(false);
    setTorchOn(false);
    setStatusMessage('🔴 Camera is Live...');
  };

  const handleCopy = async () => {
    if (!serialNumber) return;
    try {
      await navigator.clipboard.writeText(serialNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy: ', err);
    }
  };

  const getStatusColor = () => {
    if (statusMessage.includes('❌')) return '#ef4444';
    if (statusMessage.includes('🔴')) return '#38bdf8';
    return '#f59e0b';
  };

  return (
    <div style={{ 
      padding: '12px', // 🛠️ Fixed: Padding kam ki taaki small heights par space bache
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', 
      textAlign: 'center', 
      backgroundColor: '#0f172a', 
      color: '#f8fafc',
      height: '100vh', // 🛠️ Fixed: Exact Screen Height stretch limit
      maxHeight: '100vh',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      overflow: 'hidden' // 🛠️ Fixed: No vertical scrolling anymore
    }}>
      
      {/* Header (Choti screen par titles squeeze ho jayenge) */}
      <div style={{ marginBottom: '12px', maxWidth: '440px' }}>
        <h2 style={{ 
          fontSize: 'clamp(20px, 4vh, 24px)', // 🛠️ Dynamically scale text based on viewport height
          fontWeight: '800', 
          margin: '0 0 4px 0',
          background: 'linear-gradient(to right, #38bdf8, #818cf8)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent'
        }}>
          Smart Scanner Pro 🚀
        </h2>
      </div>

      {/* Main Card */}
      <div style={{
        width: '100%',
        maxWidth: '440px',
        background: '#1e293b',
        borderRadius: '20px',
        padding: '16px',
        boxShadow: '0 20px 40px -12px rgba(0, 0, 0, 0.5)',
        border: '1px solid #334155',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px' // Elements ke beech me compact dynamic spacing
      }}>
        
        {/* Status Badge */}
        <div>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '4px 12px',
            borderRadius: '100px',
            fontSize: '12px',
            fontWeight: '600',
            backgroundColor: '#0f172a',
            color: getStatusColor(),
            border: `1px solid ${getStatusColor()}40`
          }}>
            {statusMessage}
          </div>
        </div>

        {/* Video Preview Box (Iska aspect ratio lock kiya hai taaki height break na ho) */}
        <div style={{ position: 'relative', width: '100%' }}>
          {scanning ? (
            <div style={{ 
              position: 'relative', 
              width: '100%', 
              aspectRatio: '16/10', // 🛠️ Fixed: Standard box width/height ratio change kiya shorter screens ke liye
              overflow: 'hidden', 
              borderRadius: '12px', 
              border: '2px solid #475569',
              backgroundColor: '#000'
            }}>
              <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              
              {/* Target Overlays */}
              <div style={{ position: 'absolute', top: '12px', left: '12px', width: '14px', height: '14px', borderLeft: '3px solid #38bdf8', borderTop: '3px solid #38bdf8' }} />
              <div style={{ position: 'absolute', top: '12px', right: '12px', width: '14px', height: '14px', borderRight: '3px solid #38bdf8', borderTop: '3px solid #38bdf8' }} />
              <div style={{ position: 'absolute', bottom: '12px', left: '12px', width: '14px', height: '14px', borderLeft: '3px solid #38bdf8', borderBottom: '3px solid #38bdf8' }} />
              <div style={{ position: 'absolute', bottom: '12px', right: '12px', width: '14px', height: '14px', borderRight: '3px solid #38bdf8', borderBottom: '3px solid #38bdf8' }} />

              {/* Laser Animation */}
              <div style={{
                position: 'absolute', left: '5%', right: '5%', height: '2px',
                background: 'linear-gradient(90deg, transparent, #ef4444, transparent)', 
                boxShadow: '0 0 8px 1px #ef4444',
                animation: 'scanAnimation 2.5s infinite ease-in-out'
              }} />

              {/* Torch button */}
              {hasTorch && (
                <button 
                  onClick={toggleTorch}
                  style={{
                    position: 'absolute', bottom: '10px', right: '10px',
                    backgroundColor: torchOn ? '#eab308' : 'rgba(15, 23, 42, 0.7)',
                    color: torchOn ? '#0f172a' : '#f8fafc',
                    border: 'none', borderRadius: '50%', width: '36px', height: '36px',
                    cursor: 'pointer', fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    backdropFilter: 'blur(4px)'
                  }}
                >
                  {torchOn ? '🔦' : '💡'}
                </button>
              )}
            </div>
          ) : (
            <div style={{ 
              width: '100%', padding: '20px 12px', 
              background: 'linear-gradient(135deg, #064e3b 0%, #022c22 100%)', 
              borderRadius: '12px', border: '1px solid #059669'
            }}>
              <p style={{ color: '#34d399', fontWeight: '700', fontSize: '15px', margin: '0 0 10px 0' }}>🎉 Scanned Successfully!</p>
              <button onClick={handleRescan} style={{ padding: '8px 20px', backgroundColor: '#f8fafc', color: '#0f172a', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '700', fontSize: '13px' }}>
                🔄 Dubara Scan
              </button>
            </div>
          )}
        </div>

        {/* Upload Action */}
        <div>
          <label style={{
            padding: '10px 16px', backgroundColor: '#334155', color: '#e2e8f0', borderRadius: '10px', 
            cursor: 'pointer', fontWeight: '600', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', border: '1px solid #475569'
          }}>
            📁 Gallery Photo Select
            <input type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} />
          </label>
        </div>

        {/* Output Area */}
        <div style={{ textAlign: 'left' }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: '6px' }}>
            <label style={{ fontWeight: '600', color: '#94a3b8', fontSize: '12px', letterSpacing: '0.5px', flexGrow: 1 }}>
              FINAL SCANNED DATA
            </label>
            {serialNumber && (
              <button onClick={handleCopy} style={{ background: copied ? '#059669' : '#38bdf8', color: copied ? '#ffffff' : '#0f172a', border: 'none', padding: '3px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}>
                {copied ? 'Copied!' : '📋 Copy'}
              </button>
            )}
          </div>
          <textarea rows={2} value={serialNumber} readOnly placeholder="Result yahan aayega..." style={{ width: '100%', padding: '10px', fontSize: '13px', fontFamily: 'monospace', borderRadius: '10px', border: '1px solid #475569', color: serialNumber ? '#38bdf8' : '#64748b', backgroundColor: '#0f172a', resize: 'none', outline: 'none' }} />
        </div>

      </div>

      <style>{`
        @keyframes scanAnimation {
          0% { top: 15%; }
          50% { top: 85%; }
          100% { top: 15%; }
        }
      `}</style>
    </div>
  );
};

export default ScannerPage;